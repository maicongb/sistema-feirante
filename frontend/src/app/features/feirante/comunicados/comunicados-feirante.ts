import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, ComunicadoDoFeirante } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_COMUNICADOS } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';

/**
 * Os comunicados do feirante lidos do servidor (S8): lista com a marca "lido" dele. Sem rede, vem a última cópia
 * guardada no aparelho, com o carimbo de quando foi atualizada. Abrir um comunicado o marca como lido na hora e
 * enfileira o envio (a marca provisória vale até o servidor confirmar). A cópia some no logout e na troca de
 * feirante. A faixa de novos, o cartão da Carteirinha e a tela de comunicados leem daqui.
 */
@Injectable({ providedIn: 'root' })
export class ComunicadosFeirante {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  private readonly fila = inject(FilaDeEnvio);

  readonly lista = signal<ComunicadoDoFeirante[] | null>(null);
  /** Preenchido só quando o dado veio do aparelho: de quando ele é. */
  readonly guardadoEm = signal<Date | null>(null);
  readonly erro = signal<string | null>(null);
  readonly semConexao = signal(false);
  /** A carteirinha já mostra a contagem e não tem espaço para a faixa (360 × 640 sem rolagem). */
  readonly semFaixa = signal(false);
  readonly novos = computed(() => (this.lista() ?? []).filter((c) => !c.lido).length);

  private dono: number | null = null;

  constructor() {
    // SEG-03: quando a sessão acaba, o que estava na memória sai junto com o que estava no aparelho.
    this.sessoes.aoEncerrar(() => this.limpar());
  }
  /**
   * A leitura que está a caminho. O layout e a tela de comunicados pedem a lista ao mesmo tempo ao abrir: o
   * segundo pedido espera o primeiro, em vez de sair outro e a resposta que chegasse por último (talvez a mais
   * velha) valer.
   */
  private emCurso: Promise<void> | null = null;

  carregar(): Promise<void> {
    const dono = this.sessoes.associadoId();
    if (dono !== this.dono) {
      this.limpar();
      this.dono = dono;
    }
    if (!this.emCurso) {
      const leitura = this.lerDoServidor(dono).finally(() => {
        if (this.emCurso === leitura) {
          this.emCurso = null;
        }
      });
      this.emCurso = leitura;
    }
    return this.emCurso;
  }

  private async lerDoServidor(dono: number | null): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      const doServidor = await firstValueFrom(this.api.comunicadosDoFeirante());
      // Uma marca que ainda espera na fila vale como lida: o servidor ainda não soube dela.
      const naFila = new Set(this.fila.idsDeLeituraNaFila());
      const lista = doServidor.map((c) => (naFila.has(c.id) ? { ...c, lido: true } : c));
      this.lista.set(lista);
      this.guardadoEm.set(null);
      await this.guardar(lista);
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<ComunicadoDoFeirante[]>(CHAVE_COMUNICADOS);
        if (guardado && guardado.associadoId === dono) {
          this.lista.set(guardado.valor);
          this.guardadoEm.set(new Date(guardado.gravadoEm));
          return;
        }
        this.semConexao.set(true);
        this.erro.set('Sem conexão. Tente novamente.');
        return;
      }
      this.erro.set(erro.mensagem);
    }
  }

  /** Abrir o comunicado: marca como lido já (também no aparelho) e deixa o envio com a fila. */
  async marcarLido(id: number): Promise<void> {
    const atual = this.lista();
    const alvo = atual?.find((c) => c.id === id);
    if (!atual || !alvo || alvo.lido) {
      return;
    }
    const nova = atual.map((c) => (c.id === id ? { ...c, lido: true } : c));
    this.lista.set(nova);
    await this.guardar(nova, true);
    await this.fila.marcarComunicadoLido(id);
  }

  /** Sair do app ou trocar de feirante: nada dos comunicados do anterior fica na memória. */
  limpar(): void {
    this.dono = null;
    this.emCurso = null;
    this.lista.set(null);
    this.guardadoEm.set(null);
    this.erro.set(null);
    this.semConexao.set(false);
  }

  /** Mantém o carimbo da cópia ao só marcar uma leitura; uma lista vinda do servidor ganha carimbo novo. */
  private async guardar(lista: ComunicadoDoFeirante[], manterCarimbo = false): Promise<void> {
    const dono = this.sessoes.associadoId();
    if (dono === null) {
      return;
    }
    const antigo = manterCarimbo ? await this.armazenamento.lerDado<ComunicadoDoFeirante[]>(CHAVE_COMUNICADOS) : null;
    await this.armazenamento.gravarDado(CHAVE_COMUNICADOS, {
      associadoId: dono,
      valor: lista,
      gravadoEm: antigo?.gravadoEm ?? Date.now(),
    });
  }
}
