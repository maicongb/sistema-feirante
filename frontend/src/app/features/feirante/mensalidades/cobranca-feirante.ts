import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import {
  ApiService,
  DadosDePagamento,
  LancamentoDoFeirante,
  SituacaoCobranca,
  SituacaoDoComprovante,
} from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_COBRANCA } from '../../../core/offline/armazenamento-local';

interface CopiaDaCobranca {
  situacao: SituacaoCobranca;
  lancamentos: LancamentoDoFeirante[];
  pagamento: DadosDePagamento;
}

/**
 * A cobrança do feirante lida do servidor (S7): situação, lançamentos e chave Pix. Sem rede, vem a última cópia
 * guardada no aparelho, com o carimbo de quando foi atualizada (Q-6). A cópia some no logout e na troca de feirante.
 * A faixa de alerta e a tela de mensalidades leem daqui.
 */
@Injectable({ providedIn: 'root' })
export class CobrancaFeirante {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);

  readonly situacao = signal<SituacaoCobranca | null>(null);
  readonly lancamentos = signal<LancamentoDoFeirante[] | null>(null);
  readonly pagamento = signal<DadosDePagamento | null>(null);
  /** Preenchido só quando o dado veio do aparelho: de quando ele é. */
  readonly guardadoEm = signal<Date | null>(null);
  readonly erro = signal<string | null>(null);
  readonly semConexao = signal(false);

  private dono: number | null = null;

  constructor() {
    // SEG-03: quando a sessão acaba, o que estava na memória sai junto com o que estava no aparelho.
    this.sessoes.aoEncerrar(() => this.limpar());
  }

  async carregar(): Promise<void> {
    const dono = this.sessoes.associadoId();
    if (dono !== this.dono) {
      this.limpar();
      this.dono = dono;
    }
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      const [situacao, lancamentos, pagamento] = await Promise.all([
        firstValueFrom(this.api.situacaoCobranca()),
        firstValueFrom(this.api.lancamentosDoFeirante()),
        firstValueFrom(this.api.dadosDePagamento()),
      ]);
      this.situacao.set(situacao);
      this.lancamentos.set(lancamentos);
      this.pagamento.set(pagamento);
      this.guardadoEm.set(null);
      if (dono !== null) {
        const valor: CopiaDaCobranca = { situacao, lancamentos, pagamento };
        await this.armazenamento.gravarDado(CHAVE_COBRANCA, { associadoId: dono, valor, gravadoEm: Date.now() });
      }
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<CopiaDaCobranca>(CHAVE_COBRANCA);
        if (guardado && guardado.associadoId === dono) {
          this.situacao.set(guardado.valor.situacao);
          this.lancamentos.set(guardado.valor.lancamentos);
          this.pagamento.set(guardado.valor.pagamento);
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

  /**
   * Depois de enviar ou remover o comprovante (F2-S4): atualiza o lançamento na tela e na cópia do aparelho, sem
   * buscar tudo de novo. Enviar também marca "pagamento informado" (C-1).
   */
  async aplicarComprovante(lancamentoId: number, resposta: SituacaoDoComprovante): Promise<void> {
    const atuais = this.lancamentos();
    if (!atuais) {
      return;
    }
    const novos = atuais.map((l) =>
      l.id === lancamentoId
        ? {
            ...l,
            comprovanteId: resposta.comprovanteId ?? null,
            pagamentoInformadoEm: resposta.informadoEm ?? l.pagamentoInformadoEm,
          }
        : l,
    );
    this.lancamentos.set(novos);
    const situacao = this.situacao();
    const pagamento = this.pagamento();
    if (this.dono !== null && situacao && pagamento && this.guardadoEm() === null) {
      const valor: CopiaDaCobranca = { situacao, lancamentos: novos, pagamento };
      await this.armazenamento.gravarDado(CHAVE_COBRANCA, { associadoId: this.dono, valor, gravadoEm: Date.now() });
    }
  }

  /** Sair do app ou trocar de feirante: nada da cobrança do anterior fica na memória. */
  limpar(): void {
    this.dono = null;
    this.situacao.set(null);
    this.lancamentos.set(null);
    this.pagamento.set(null);
    this.guardadoEm.set(null);
    this.erro.set(null);
    this.semConexao.set(false);
  }
}
