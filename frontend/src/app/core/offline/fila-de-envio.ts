import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';
import {
  AcaoDeReserva,
  ApiService,
  EstadoReserva,
  MeuProduto,
  PagamentoInformado,
  ReservaDoFeirante,
} from '../http/api.service';
import { paraErroApi } from '../http/erro-api';
import {
  AcaoDisponibilidade,
  AcaoLeitura,
  AcaoNaFila,
  AcaoPagamento,
  AcaoReserva,
  ArmazenamentoLocal,
  CHAVE_DONO_DA_FILA,
  CHAVE_PRODUTOS,
  CHAVE_RESERVAS,
} from './armazenamento-local';

export type SeloDaFila = 'pendente' | 'enviado' | 'falhou';

/** Espera crescente entre tentativas (seção 6.3). Depois da última, a ação fica "Falhou". */
export const ESPERAS_MS = [5_000, 30_000, 120_000, 300_000, 600_000];
const TEMPO_LIMITE_MS = 10_000;
const ENVIADO_VISIVEL_MS = 5_000;
const MOTIVO_SEM_CONEXAO = 'Sem conexão. Não foi possível enviar.';
const ESTADO_DA_ACAO: Record<AcaoDeReserva, EstadoReserva> = {
  confirmacao: 'CONFIRMADA',
  recusa: 'RECUSADA',
  conclusao: 'CONCLUIDA',
};

/**
 * Fila de escrita do feirante (Arquitetura 5.3). Passam por aqui "alternar disponibilidade" (S3),
 * "confirmar, recusar ou concluir reserva" (S4), "informar pagamento" (S7) e "marcar comunicado como lido" (S8).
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
  /** Reservas cujo envio o servidor acabou de confirmar (selo "Enviado" por 5 s). */
  private readonly reservasEnviadas = signal<ReadonlySet<number>>(new Set());
  /** Última versão da reserva confirmada pelo servidor nesta sessão do app (traz a mensagem sugerida). */
  private readonly reservasConfirmadas = signal<ReadonlyMap<number, ReservaDoFeirante>>(new Map());
  /** Lançamentos cujo envio o servidor acabou de confirmar (selo "Enviado" por 5 s). */
  private readonly pagamentosEnviados = signal<ReadonlySet<number>>(new Set());
  /** O que o servidor confirmou de cada "informar pagamento" nesta sessão do app (data do primeiro aviso). */
  private readonly pagamentosConfirmados = signal<ReadonlyMap<number, PagamentoInformado>>(new Map());
  /** Sessão acabou (401): a fila espera um novo login e mantém as ações. */
  readonly pausada = signal(false);
  readonly enviando = signal(false);
  readonly pendentes = computed(() => this.acoes().filter((a) => a.estado === 'pendente').length);
  readonly falhas = computed(() => this.acoes().filter((a) => a.estado === 'falhou').length);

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
      const anterior = await this.armazenamento.lerDado<number>(CHAVE_DONO_DA_FILA);
      if (anterior && anterior.valor !== associadoId) {
        await this.armazenamento.limparTudo();
      }
      await this.armazenamento.gravarDado(CHAVE_DONO_DA_FILA, { associadoId, valor: associadoId, gravadoEm: Date.now() });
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
    const doProduto = this.doProduto(produtoId);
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
    const doProduto = this.doProduto(produtoId);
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
    return this.doProduto(produtoId).find((a) => a.estado === 'falhou')?.ultimoErro ?? null;
  }

  async tentarDeNovo(produtoId: number): Promise<void> {
    for (const acao of this.doProduto(produtoId).filter((a) => a.estado === 'falhou')) {
      await this.salvar({ ...acao, estado: 'pendente', tentativas: 0, proximaTentativa: Date.now(), ultimoErro: undefined });
    }
    await this.processar(true);
  }

  async descartar(produtoId: number): Promise<void> {
    await this.descartarFalhas(this.doProduto(produtoId));
  }

  // ----- Reservas (S4) -----

  /** Um toque em "Confirmar", "Recusar" ou "Marcar como retirada": grava a ação no aparelho e tenta enviar. */
  async responderReserva(reservaId: number, acao: AcaoDeReserva): Promise<void> {
    const associadoId = this.dono ?? this.sessoes.associadoId();
    if (associadoId === null) {
      return;
    }
    const nova = await this.armazenamento.adicionarNaFila({
      tipo: 'reserva',
      metodo: 'POST',
      rota: `/api/v1/feirante/reservas/${reservaId}/${acao}`,
      reservaId,
      acaoReserva: acao,
      estado: 'pendente',
      tentativas: 0,
      proximaTentativa: Date.now(),
      associadoId,
    });
    this.tirarReservaEnviada(reservaId);
    this.acoes.update((lista) => [...lista, nova]);
    await this.processar(true);
  }

  /** Selo da reserva: falhou vence pendente, que vence enviado. */
  seloReserva(reservaId: number): SeloDaFila | null {
    const delaReserva = this.daReserva(reservaId);
    if (delaReserva.some((a) => a.estado === 'falhou')) {
      return 'falhou';
    }
    if (delaReserva.length) {
      return 'pendente';
    }
    return this.reservasEnviadas().has(reservaId) ? 'enviado' : null;
  }

  /**
   * Estado que a tela deve mostrar: o da última ação ainda na fila (provisório), senão o último confirmado
   * pelo servidor nesta sessão, senão o que veio na lista.
   */
  estadoDaReserva(reserva: { id: number; estado: EstadoReserva }): EstadoReserva {
    const ultima = this.daReserva(reserva.id).filter((a) => a.estado === 'pendente').at(-1);
    if (ultima) {
      return ESTADO_DA_ACAO[ultima.acaoReserva];
    }
    return this.reservasConfirmadas().get(reserva.id)?.estado ?? reserva.estado;
  }

  /** A última versão da reserva que o servidor confirmou nesta sessão, se houver (traz a mensagem sugerida). */
  reservaConfirmada(reservaId: number): ReservaDoFeirante | null {
    return this.reservasConfirmadas().get(reservaId) ?? null;
  }

  motivoDaFalhaReserva(reservaId: number): string | null {
    return this.daReserva(reservaId).find((a) => a.estado === 'falhou')?.ultimoErro ?? null;
  }

  async tentarDeNovoReserva(reservaId: number): Promise<void> {
    for (const acao of this.daReserva(reservaId).filter((a) => a.estado === 'falhou')) {
      await this.salvar({ ...acao, estado: 'pendente', tentativas: 0, proximaTentativa: Date.now(), ultimoErro: undefined });
    }
    await this.processar(true);
  }

  async descartarReserva(reservaId: number): Promise<void> {
    await this.descartarFalhas(this.daReserva(reservaId));
  }

  /** A lista de reservas acabou de vir do servidor: ela passa a valer mais que as confirmações guardadas. */
  esquecerReservasConfirmadas(): void {
    this.reservasConfirmadas.set(new Map());
  }

  // ----- Tela de pendências (S9, Arquitetura 5.3 regra 7) -----

  /** "Tentar de novo" numa ação que falhou: volta a pendente e envia na hora. */
  async tentarDeNovoAcao(id: number): Promise<void> {
    const acao = this.acoes().find((a) => a.id === id && a.estado === 'falhou');
    if (acao) {
      await this.salvar({ ...acao, estado: 'pendente', tentativas: 0, proximaTentativa: Date.now(), ultimoErro: undefined });
    }
    await this.processar(true);
  }

  /** "Descartar": a ação sai da fila e nada é enviado. O servidor continua como estava. */
  async descartarAcao(id: number): Promise<void> {
    await this.descartarFalhas(this.acoes().filter((a) => a.id === id));
  }

  /** "Tentar agora" numa ação pendente: ignora a espera e envia, se houver conexão. */
  async tentarAgora(): Promise<void> {
    await this.processar(true);
  }

  // ----- Marcar comunicado como lido (S8) -----

  /**
   * Abrir um comunicado: grava a marca no aparelho e tenta enviar. Marcar de novo o que já está na fila não
   * enfileira outra. Se o comunicado sumiu no servidor (retirado ou vencido), a ação é descartada em silêncio.
   */
  async marcarComunicadoLido(comunicadoId: number): Promise<void> {
    const associadoId = this.dono ?? this.sessoes.associadoId();
    if (associadoId === null || this.daLeitura(comunicadoId).length > 0) {
      return;
    }
    const nova = await this.armazenamento.adicionarNaFila({
      tipo: 'leitura',
      metodo: 'POST',
      rota: `/api/v1/feirante/comunicados/${comunicadoId}/leitura`,
      comunicadoId,
      estado: 'pendente',
      tentativas: 0,
      proximaTentativa: Date.now(),
      associadoId,
    });
    this.acoes.update((lista) => [...lista, nova]);
    await this.processar(true);
  }

  /** Comunicados com a marca de leitura ainda esperando o servidor (a tela os mostra como lidos). */
  idsDeLeituraNaFila(): number[] {
    return this.acoes()
      .filter((a): a is AcaoLeitura => a.tipo === 'leitura')
      .map((a) => a.comunicadoId);
  }

  private daLeitura(comunicadoId: number): AcaoLeitura[] {
    return this.acoes().filter((a): a is AcaoLeitura => a.tipo === 'leitura' && a.comunicadoId === comunicadoId);
  }

  // ----- Informar pagamento (S7) -----

  /** Um toque em "Informar pagamento": grava a ação no aparelho e tenta enviar. Nada de baixa: só avisa. */
  async informarPagamento(lancamentoId: number): Promise<void> {
    const associadoId = this.dono ?? this.sessoes.associadoId();
    if (associadoId === null) {
      return;
    }
    const nova = await this.armazenamento.adicionarNaFila({
      tipo: 'pagamento',
      metodo: 'POST',
      rota: `/api/v1/feirante/lancamentos/${lancamentoId}/pagamento-informado`,
      lancamentoId,
      estado: 'pendente',
      tentativas: 0,
      proximaTentativa: Date.now(),
      associadoId,
    });
    this.tirarPagamentoEnviado(lancamentoId);
    this.acoes.update((lista) => [...lista, nova]);
    await this.processar(true);
  }

  /** Selo do lançamento: falhou vence pendente, que vence enviado. */
  seloPagamento(lancamentoId: number): SeloDaFila | null {
    const dele = this.doPagamento(lancamentoId);
    if (dele.some((a) => a.estado === 'falhou')) {
      return 'falhou';
    }
    if (dele.length) {
      return 'pendente';
    }
    return this.pagamentosEnviados().has(lancamentoId) ? 'enviado' : null;
  }

  /** Quando o servidor confirmou o aviso nesta sessão do app, se confirmou. */
  pagamentoConfirmado(lancamentoId: number): PagamentoInformado | null {
    return this.pagamentosConfirmados().get(lancamentoId) ?? null;
  }

  motivoDaFalhaPagamento(lancamentoId: number): string | null {
    return this.doPagamento(lancamentoId).find((a) => a.estado === 'falhou')?.ultimoErro ?? null;
  }

  async tentarDeNovoPagamento(lancamentoId: number): Promise<void> {
    for (const acao of this.doPagamento(lancamentoId).filter((a) => a.estado === 'falhou')) {
      await this.salvar({ ...acao, estado: 'pendente', tentativas: 0, proximaTentativa: Date.now(), ultimoErro: undefined });
    }
    await this.processar(true);
  }

  async descartarPagamento(lancamentoId: number): Promise<void> {
    await this.descartarFalhas(this.doPagamento(lancamentoId));
  }

  private doPagamento(lancamentoId: number): AcaoPagamento[] {
    return this.acoes().filter((a): a is AcaoPagamento => a.tipo === 'pagamento' && a.lancamentoId === lancamentoId);
  }

  private doProduto(produtoId: number): AcaoDisponibilidade[] {
    return this.acoes().filter((a): a is AcaoDisponibilidade => a.tipo === 'disponibilidade' && a.produtoId === produtoId);
  }

  private daReserva(reservaId: number): AcaoReserva[] {
    return this.acoes().filter((a): a is AcaoReserva => a.tipo === 'reserva' && a.reservaId === reservaId);
  }

  private async descartarFalhas(acoes: AcaoNaFila[]): Promise<void> {
    const falhas = acoes.filter((a) => a.estado === 'falhou');
    for (const acao of falhas) {
      await this.armazenamento.removerDaFila(acao.id);
    }
    const ids = new Set(falhas.map((a) => a.id));
    this.acoes.update((lista) => lista.filter((a) => !ids.has(a.id)));
  }

  /** Sair do app: nada do feirante fica no aparelho (seção 6.5). */
  async limpar(): Promise<void> {
    this.pararRelogio();
    this.dono = null;
    this.acoes.set([]);
    this.enviados.set(new Set());
    this.confirmados.set(new Map());
    this.reservasEnviadas.set(new Set());
    this.reservasConfirmadas.set(new Map());
    this.pagamentosEnviados.set(new Set());
    this.pagamentosConfirmados.set(new Map());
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
        if (proxima.tipo === 'disponibilidade') {
          const confirmado = await firstValueFrom(
            this.api.alterarDisponibilidade(proxima.produtoId, proxima.corpo.disponivel).pipe(timeout(TEMPO_LIMITE_MS)),
          );
          await this.armazenamento.removerDaFila(proxima.id);
          await this.guardarConfirmado(confirmado);
          this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
          if (this.doProduto(proxima.produtoId).length === 0) {
            this.marcarEnviado(proxima.produtoId);
          }
        } else if (proxima.tipo === 'pagamento') {
          const confirmado = await firstValueFrom(
            this.api.informarPagamento(proxima.lancamentoId).pipe(timeout(TEMPO_LIMITE_MS)),
          );
          await this.armazenamento.removerDaFila(proxima.id);
          this.pagamentosConfirmados.update((m) => new Map(m).set(proxima.lancamentoId, confirmado));
          this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
          if (this.doPagamento(proxima.lancamentoId).length === 0) {
            this.marcarPagamentoEnviado(proxima.lancamentoId);
          }
        } else if (proxima.tipo === 'leitura') {
          await firstValueFrom(this.api.marcarComunicadoLido(proxima.comunicadoId).pipe(timeout(TEMPO_LIMITE_MS)));
          await this.armazenamento.removerDaFila(proxima.id);
          this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
        } else {
          const confirmada = await firstValueFrom(
            this.api.responderReserva(proxima.reservaId, proxima.acaoReserva).pipe(timeout(TEMPO_LIMITE_MS)),
          );
          await this.armazenamento.removerDaFila(proxima.id);
          await this.guardarReservaConfirmada(confirmada);
          this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
          if (this.daReserva(proxima.reservaId).length === 0) {
            this.marcarReservaEnviada(proxima.reservaId);
          }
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
        // Comunicado que sumiu (retirado ou vencido): não há o que marcar, então a ação sai da fila sem barulho.
        if (proxima.tipo === 'leitura' && erro.status === 404) {
          await this.armazenamento.removerDaFila(proxima.id);
          this.acoes.update((lista) => lista.filter((a) => a.id !== proxima.id));
          continue;
        }
        // 4xx: tentar de novo não resolve. Falha na hora, com o motivo, e segue para a próxima.
        const motivo =
          erro.status === 404
            ? proxima.tipo === 'reserva'
              ? 'Esta reserva não foi encontrada.'
              : proxima.tipo === 'pagamento'
                ? 'Esta cobrança não foi encontrada.'
                : 'Este produto foi removido.'
            : erro.mensagem;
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

  /** O servidor confirmou: a lista guardada no aparelho passa a ter a reserva nova (sem esperar recarregar). */
  private async guardarReservaConfirmada(reserva: ReservaDoFeirante): Promise<void> {
    this.reservasConfirmadas.update((m) => new Map(m).set(reserva.id, reserva));
    const guardado = await this.armazenamento.lerDado<ReservaDoFeirante[]>(CHAVE_RESERVAS);
    if (guardado) {
      await this.armazenamento.gravarDado(CHAVE_RESERVAS, {
        ...guardado,
        valor: guardado.valor.map((r) => (r.id === reserva.id ? reserva : r)),
      });
    }
  }

  private marcarPagamentoEnviado(lancamentoId: number): void {
    this.pagamentosEnviados.update((s) => new Set(s).add(lancamentoId));
    setTimeout(() => this.tirarPagamentoEnviado(lancamentoId), ENVIADO_VISIVEL_MS);
  }

  private tirarPagamentoEnviado(lancamentoId: number): void {
    if (this.pagamentosEnviados().has(lancamentoId)) {
      this.pagamentosEnviados.update((s) => {
        const novo = new Set(s);
        novo.delete(lancamentoId);
        return novo;
      });
    }
  }

  private marcarReservaEnviada(reservaId: number): void {
    this.reservasEnviadas.update((s) => new Set(s).add(reservaId));
    setTimeout(() => this.tirarReservaEnviada(reservaId), ENVIADO_VISIVEL_MS);
  }

  private tirarReservaEnviada(reservaId: number): void {
    if (this.reservasEnviadas().has(reservaId)) {
      this.reservasEnviadas.update((s) => {
        const novo = new Set(s);
        novo.delete(reservaId);
        return novo;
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
