import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';
import { ApiService, MeuProduto } from '../http/api.service';
import { paraErroApi } from '../http/erro-api';
import { AcaoNaFila, ArmazenamentoLocal, CHAVE_PRODUTOS } from './armazenamento-local';

export type SeloDaFila = 'pendente' | 'enviado' | 'falhou';

/** Espera crescente entre tentativas (seção 6.3). Depois da última, a ação fica "Falhou". */
export const ESPERAS_MS = [5_000, 30_000, 120_000, 300_000, 600_000];
const TEMPO_LIMITE_MS = 10_000;
const ENVIADO_VISIVEL_MS = 5_000;
const CHAVE_DONO = 'dono';
const MOTIVO_SEM_CONEXAO = 'Sem conexão. Não foi possível enviar.';

/**
 * Fila de escrita do feirante (Arquitetura 5.3). Na S3, só "alternar disponibilidade" passa por aqui.
 * FIFO, para no primeiro erro de rede, tenta de novo com espera crescente, falha na hora em 4xx,
 * pausa em 401 sem perder nada. Nunca diz "Enviado" antes de o servidor confirmar.
 */
@Injectable({ providedIn: 'root' })
export class FilaDeEnvio {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly conexao = inject(ConexaoService);
  private readonly sessoes = inject(SessaoService);

  readonly acoes = signal<AcaoNaFila[]>([]);
  /** Produtos cujo envio o servidor acabou de confirmar (selo "Enviado" por 5 s). */
  private readonly enviados = signal<ReadonlySet<number>>(new Set());
  /** Último valor confirmado pelo servidor para cada produto enviado nesta sessão do app. */
  private readonly confirmados = signal<ReadonlyMap<number, boolean>>(new Map());
  /** Sessão acabou (401): a fila espera um novo login e mantém as ações. */
  readonly pausada = signal(false);
  readonly enviando = signal(false);
  readonly pendentes = computed(() => this.acoes().filter((a) => a.estado === 'pendente').length);

  private relogio: ReturnType<typeof setTimeout> | null = null;
  private emAndamento: Promise<void> | null = null;
  private dono: number | null = null;

  constructor() {
    // Voltou a conexão: envia na hora, sem esperar a próxima tentativa.
    let antes = this.conexao.online();
    effect(() => {
      const agora = this.conexao.online();
      if (agora && !antes && this.dono !== null) {
        void this.processar(true);
      }
      antes = agora;
    });
    if (typeof document !== 'undefined') {
      const aoVoltar = () => {
        if (document.visibilityState === 'visible' && this.dono !== null) {
          void this.processar(true);
        }
      };
      document.addEventListener('visibilitychange', aoVoltar);
      inject(DestroyRef).onDestroy(() => {
        document.removeEventListener('visibilitychange', aoVoltar);
        this.pararRelogio();
      });
    }
  }

  /**
   * Abre a fila do feirante que entrou. Se o aparelho guardava dados de outro feirante, apaga tudo antes
   * (seção 6.2). Depois tenta enviar o que estiver pendente.
   */
  async iniciar(associadoId: number): Promise<void> {
    if (this.dono !== associadoId) {
      const anterior = await this.armazenamento.lerDado<number>(CHAVE_DONO);
      if (anterior && anterior.valor !== associadoId) {
        await this.armazenamento.limparTudo();
      }
      await this.armazenamento.gravarDado(CHAVE_DONO, { associadoId, valor: associadoId, gravadoEm: Date.now() });
      this.dono = associadoId;
    }
    this.pausada.set(false);
    this.acoes.set((await this.armazenamento.listarFila()).filter((a) => a.associadoId === associadoId));
    await this.processar(true);
  }

  /** Um toque no controle: grava a ação no aparelho e tenta enviar. */
  async alternar(produtoId: number, disponivel: boolean): Promise<void> {
    const associadoId = this.dono ?? this.sessoes.associadoId();
    if (associadoId === null) {
      return;
    }
    const nova = await this.armazenamento.adicionarNaFila({
      tipo: 'disponibilidade',
      metodo: 'PUT',
      rota: `/api/v1/feirante/produtos/${produtoId}/disponibilidade`,
      corpo: { disponivel },
      produtoId,
      estado: 'pendente',
      tentativas: 0,
      proximaTentativa: Date.now(),
      associadoId,
    });
    this.tirarEnviado(produtoId);
    this.acoes.update((lista) => [...lista, nova]);
    await this.processar(true);
  }

  /** Selo do produto: falhou vence pendente, que vence enviado. */
  selo(produtoId: number): SeloDaFila | null {
    const doProduto = this.acoes().filter((a) => a.produtoId === produtoId);
    if (doProduto.some((a) => a.estado === 'falhou')) {
      return 'falhou';
    }
    if (doProduto.length) {
      return 'pendente';
    }
    return this.enviados().has(produtoId) ? 'enviado' : null;
  }

  /** Valor provisório do produto: o da última ação ainda na fila, ou null se não houver. */
  valorProvisorio(produtoId: number): boolean | null {
    const doProduto = this.acoes().filter((a) => a.produtoId === produtoId);
    return doProduto.length ? doProduto[doProduto.length - 1].corpo.disponivel : null;
  }

  /**
   * Disponibilidade que a tela deve mostrar: o valor provisório da fila, senão o último confirmado pelo
   * servidor, senão o que veio na lista.
   */
  disponivel(produto: { id: number; disponivel: boolean }): boolean {
    return this.valorProvisorio(produto.id) ?? this.confirmados().get(produto.id) ?? produto.disponivel;
  }

  /** A lista acabou de vir do servidor: ela passa a valer mais que os confirmados guardados. */
  esquecerConfirmados(): void {
    this.confirmados.set(new Map());
  }

  motivoDaFalha(produtoId: number): string | null {
    return this.acoes().find((a) => a.produtoId === produtoId && a.estado === 'falhou')?.ultimoErro ?? null;
  }

  async tentarDeNovo(produtoId: number): Promise<void> {
    for (const acao of this.acoes().filter((a) => a.produtoId === produtoId && a.estado === 'falhou')) {
      await this.salvar({ ...acao, estado: 'pendente', tentativas: 0, proximaTentativa: Date.now(), ultimoErro: undefined });
    }
    await this.processar(true);
  }

  async descartar(produtoId: number): Promise<void> {
    for (const acao of this.acoes().filter((a) => a.produtoId === produtoId && a.estado === 'falhou')) {
      await this.armazenamento.removerDaFila(acao.id);
    }
    this.acoes.update((lista) => lista.filter((a) => !(a.produtoId === produtoId && a.estado === 'falhou')));
  }

  /** Sair do app: nada do feirante fica no aparelho (seção 6.5). */
  async limpar(): Promise<void> {
    this.pararRelogio();
    this.dono = null;
    this.acoes.set([]);
    this.enviados.set(new Set());
    this.confirmados.set(new Map());
    this.pausada.set(false);
    await this.armazenamento.limparTudo();
  }

  /**
   * Envia as ações pendentes em ordem. `forcar` ignora a espera da próxima tentativa (abrir o app, voltar a
   * conexão, voltar ao primeiro plano). Só uma rodada por vez.
   */
  processar(forcar = false): Promise<void> {
    if (!this.emAndamento) {
      this.emAndamento = this.rodada(forcar).finally(() => {
        this.emAndamento = null;
        this.enviando.set(false);
      });
    }
    return this.emAndamento;
  }

  private async rodada(forcar: boolean): Promise<void> {
    this.pararRelogio();
    for (;;) {
      if (this.pausada() || this.dono === null || !this.sessoes.sessao()) {
        return;
      }
      // Sabidamente sem rede: espera a conexão voltar, sem gastar tentativas.
      if (!this.conexao.online()) {
        return;
      }
      const proxima = this.acoes().find((a) => a.estado === 'pendente');
      if (!proxima) {
        return;
      }
      const espera = proxima.proximaTentativa - Date.now();
      if (espera > 0 && !forcar) {
        this.agendar(espera);
        return;
      }
      forcar = false;
      this.enviando.set(true);
      try {
        const confirmado = await firstValueFrom(
          this.api.alterarDisponibilidade(proxima.produtoId, proxima.corpo.disponivel).pipe(timeout(TEMPO_LIMITE_MS)),
        );
        await this.armazenamento.removerDaFila(proxima.id);
        await this.guardarConfirmado(confirmado);
        this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
        if (!this.acoes().some((a) => a.produtoId === proxima.produtoId)) {
          this.marcarEnviado(proxima.produtoId);
        }
      } catch (e) {
        const erro = paraErroApi(e);
        if (erro.status === 401) {
          // A sessão acabou: o login novo retoma a fila. Nada é perdido.
          this.pausada.set(true);
          return;
        }
        if (erro.semConexao || erro.status >= 500 || erro.status === 429 || erro.status < 0) {
          const tentativas = proxima.tentativas + 1;
          if (tentativas > ESPERAS_MS.length) {
            await this.salvar({ ...proxima, tentativas, estado: 'falhou', ultimoErro: MOTIVO_SEM_CONEXAO });
            continue;
          }
          const aguardar = ESPERAS_MS[tentativas - 1];
          await this.salvar({ ...proxima, tentativas, proximaTentativa: Date.now() + aguardar, ultimoErro: erro.mensagem });
          this.agendar(aguardar);
          // FIFO: para no primeiro erro de rede para não passar uma ação na frente da outra.
          return;
        }
        // 4xx: tentar de novo não resolve. Falha na hora, com o motivo, e segue para a próxima.
        const motivo = erro.status === 404 ? 'Este produto foi removido.' : erro.mensagem;
        await this.salvar({ ...proxima, tentativas: proxima.tentativas + 1, estado: 'falhou', ultimoErro: motivo });
      }
    }
  }

  /** O servidor confirmou: a lista guardada no aparelho passa a ter o valor novo (sem esperar recarregar). */
  private async guardarConfirmado(produto: MeuProduto): Promise<void> {
    this.confirmados.update((m) => new Map(m).set(produto.id, produto.disponivel));
    const guardado = await this.armazenamento.lerDado<MeuProduto[]>(CHAVE_PRODUTOS);
    if (guardado) {
      await this.armazenamento.gravarDado(CHAVE_PRODUTOS, {
        ...guardado,
        valor: guardado.valor.map((p) => (p.id === produto.id ? { ...p, disponivel: produto.disponivel } : p)),
      });
    }
  }

  private async salvar(acao: AcaoNaFila): Promise<void> {
    await this.armazenamento.atualizarNaFila(acao);
    this.acoes.update((lista) => lista.map((a) => (a.id === acao.id ? acao : a)));
  }

  private marcarEnviado(produtoId: number): void {
    this.enviados.update((s) => new Set(s).add(produtoId));
    setTimeout(() => this.tirarEnviado(produtoId), ENVIADO_VISIVEL_MS);
  }

  private tirarEnviado(produtoId: number): void {
    if (this.enviados().has(produtoId)) {
      this.enviados.update((s) => {
        const novo = new Set(s);
        novo.delete(produtoId);
        return novo;
      });
    }
  }

  private agendar(ms: number): void {
    this.pararRelogio();
    this.relogio = setTimeout(() => void this.processar(), ms);
  }

  private pararRelogio(): void {
    if (this.relogio) {
      clearTimeout(this.relogio);
      this.relogio = null;
    }
  }
}
