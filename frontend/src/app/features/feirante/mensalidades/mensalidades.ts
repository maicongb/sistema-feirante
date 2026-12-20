import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LancamentoDoFeirante } from '../../../core/http/api.service';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { ItensDaConta } from '../../../shared/ui/itens-da-conta';
import { SeloComprovante } from '../../../shared/ui/selo-comprovante';
import { SeloFila } from '../../../shared/ui/selo-fila';
import { SeloInformado } from '../../../shared/ui/selo-informado';
import { SeloLancamento } from '../../../shared/ui/selo-lancamento';
import { formatarData, formatarDataHora } from '../../../shared/util/data';
import { formatarDinheiro } from '../../../shared/util/dinheiro';
import { apenasDigitos } from '../../../shared/util/telefone';
import { CobrancaFeirante } from './cobranca-feirante';
import { ComprovanteDoLancamento } from './comprovante-do-lancamento';

/**
 * T-F9: o feirante vê o que está em aberto, vencido, pago e cancelado, copia a chave Pix e avisa que pagou
 * (US-17 a US-19). Avisar não dá baixa: o lançamento segue em aberto até a Diretoria conferir (RN-MEN-07).
 * Sem rede, a tela vem do aparelho e o aviso entra na fila. Desde a F2-S4, cada cobrança em aberto aceita um print
 * do pagamento, opcional, que só sobe com conexão.
 */
@Component({
  selector: 'app-mensalidades',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AtualizadoEm,
    BadgeStatus,
    Botao,
    Cartao,
    ComprovanteDoLancamento,
    EstadoVazio,
    FaixaAviso,
    Icone,
    ItensDaConta,
    SeloComprovante,
    SeloFila,
    SeloInformado,
    SeloLancamento,
  ],
  template: `
    <main class="tela">
      <h1>Mensalidades</h1>
      @if (cobranca.guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      @if (cobranca.situacao(); as s) {
        <app-cartao>
          <div class="resumo">
            <app-badge-status [status]="s.status" />
            <p>Em aberto: <strong>{{ dinheiro(s.totalEmAberto) }}</strong></p>
            <p>Vencido: <strong>{{ dinheiro(s.totalVencido) }}</strong></p>
          </div>
        </app-cartao>

        <section class="pix" aria-labelledby="pix-titulo">
          <h2 id="pix-titulo">Pagar por Pix</h2>
          @if (cobranca.pagamento()?.chavePix; as chave) {
            <p class="chave" aria-label="Chave Pix">{{ chave }}</p>
            <button appBotao type="button" class="copiar" (click)="copiar(chave)">
              <app-icone nome="copiar" /> {{ temPixComValor() ? 'Copiar só a chave Pix' : 'Copiar chave Pix' }}
            </button>
          } @else {
            <app-faixa-aviso variante="info">A Diretoria ainda não cadastrou a chave Pix. Fale com ela.</app-faixa-aviso>
          }
          <p class="confirmacao" role="status">{{ confirmacao() }}</p>
          @if (copiaFalhou()) {
            <app-faixa-aviso variante="alerta">
              Não foi possível copiar. Toque e segure a chave acima para copiar.
            </app-faixa-aviso>
          }
        </section>

        <section aria-labelledby="lista-titulo">
          <h2 id="lista-titulo">Suas cobranças</h2>
          @if ((cobranca.lancamentos() ?? []).length === 0) {
            <app-estado-vazio texto="Nenhuma mensalidade ainda." />
          } @else {
            <ul class="lista">
              @for (l of cobranca.lancamentos(); track l.id) {
                <li class="lancamento">
                  <div class="topo">
                    <span class="descricao">{{ l.descricao }}</span>
                    <span class="valor">{{ dinheiro(l.valor) }}</span>
                  </div>
                  <span class="apoio">Vence em {{ data(l.vencimento) }}</span>
                  <app-itens-da-conta [itens]="l.itens" />
                  <div class="selos">
                    <app-selo-lancamento [estado]="l.estado" [vencido]="l.vencido" />
                    @if (informadoEm(l)) {
                      <app-selo-informado />
                    }
                    @if (l.comprovanteId) {
                      <app-selo-comprovante />
                    }
                    @switch (fila.seloPagamento(l.id)) {
                      @case ('pendente') {
                        <app-selo-fila estado="pendente" />
                      }
                      @case ('enviado') {
                        <app-selo-fila estado="enviado" />
                      }
                      @case ('falhou') {
                        <app-selo-fila estado="falhou" />
                      }
                    }
                  </div>
                  @if (informadoEm(l); as quando) {
                    <p class="apoio">Informado em {{ dataHora(quando) }}.</p>
                  }
                  @if (fila.motivoDaFalhaPagamento(l.id); as motivo) {
                    <app-faixa-aviso variante="erro">{{ motivo }}</app-faixa-aviso>
                    <div class="acoes">
                      <button appBotao variante="secundario" type="button" (click)="fila.tentarDeNovoPagamento(l.id)">
                        Tentar de novo
                      </button>
                      <button appBotao variante="secundario" type="button" (click)="fila.descartarPagamento(l.id)">
                        Descartar
                      </button>
                    </div>
                  }
                  @if (l.estado === 'EM_ABERTO') {
                    @if (l.pixCopiaECola; as codigo) {
                      <button appBotao type="button" (click)="copiarPix(l.id, codigo)">
                        <app-icone nome="copiar" /> Copiar Pix com valor
                      </button>
                      <p class="confirmacao" role="status">{{ pixCopiado() === l.id ? confirmacaoPix : '' }}</p>
                      @if (pixFalhou() === l.id) {
                        <app-faixa-aviso variante="alerta">
                          Não foi possível copiar. Toque e segure o código abaixo para copiar.
                        </app-faixa-aviso>
                        <p class="codigo-pix" aria-label="Pix Copia e Cola">{{ codigo }}</p>
                      }
                    }
                    @if (linkWhatsapp(l); as link) {
                      <a
                        appBotao
                        variante="secundario"
                        [href]="link"
                        target="_blank"
                        rel="noopener noreferrer"
                        (click)="informar(l)"
                      >
                        {{ informadoEm(l) ? 'Enviar no WhatsApp de novo' : 'Informar pagamento no WhatsApp' }}
                      </a>
                    } @else {
                      <button appBotao variante="secundario" type="button" (click)="informar(l)">Informar pagamento</button>
                      @if (cobranca.pagamento() && !cobranca.pagamento()?.whatsappAssociacao) {
                        <p class="apoio">A associação ainda não cadastrou o WhatsApp. Avisamos a Diretoria pelo sistema.</p>
                      }
                    }
                    <p class="apoio">A Diretoria vai conferir. Seu prazo continua contando até ela dar a baixa.</p>
                    <app-comprovante-do-lancamento [lancamento]="l" />
                  }
                </li>
              }
            </ul>
          }
        </section>
      } @else if (cobranca.erro(); as mensagem) {
        <app-faixa-aviso [variante]="cobranca.semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="cobranca.carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .resumo {
      display: grid;
      gap: var(--feira-espaco-2);
      justify-items: start;
    }
    .pix {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .chave {
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      font-size: var(--feira-fonte-secao);
      font-weight: 700;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .copiar {
      position: sticky;
      bottom: calc(var(--feira-botao-principal) + var(--feira-espaco-2));
    }
    .confirmacao {
      min-height: 0;
      color: var(--feira-sucesso);
      font-weight: 700;
    }
    .confirmacao:empty {
      display: none;
    }
    .codigo-pix {
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      font-family: monospace;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lancamento {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .topo {
      display: flex;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
    .descricao {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .valor {
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .selos,
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class Mensalidades {
  protected readonly cobranca = inject(CobrancaFeirante);
  protected readonly fila = inject(FilaDeEnvio);
  protected readonly dinheiro = formatarDinheiro;
  protected readonly data = formatarData;
  protected readonly dataHora = formatarDataHora;

  /** Com o Pix com valor na tela, o botão da chave diz que copia só a chave (UX-008). */
  protected readonly temPixComValor = computed(() =>
    (this.cobranca.lancamentos() ?? []).some((l) => l.estado === 'EM_ABERTO' && !!l.pixCopiaECola),
  );
  protected readonly copiada = signal(false);
  protected readonly copiaFalhou = signal(false);
  protected readonly confirmacao = computed(() => (this.copiada() ? 'Chave copiada' : ''));
  /** F2-S8: lançamento cujo Pix com valor acabou de ser copiado, ou cuja cópia falhou. */
  protected readonly pixCopiado = signal<number | null>(null);
  protected readonly pixFalhou = signal<number | null>(null);
  protected readonly confirmacaoPix = 'Pix com valor copiado. No app do banco, escolha Pix Copia e Cola e cole.';

  constructor() {
    void this.cobranca.carregar();
  }

  /** Nunca diz "Chave copiada" sem ter copiado: sem permissão do aparelho, mostra a chave para selecionar. */
  protected async copiar(chave: string): Promise<void> {
    this.limparCopias();
    try {
      await navigator.clipboard.writeText(chave);
      this.copiada.set(true);
    } catch {
      this.copiaFalhou.set(true);
    }
  }

  /**
   * F2-S8 (US-48): copia o Pix Copia e Cola com o valor da cobrança. Copiar não informa pagamento (C-8); sem permissão
   * do aparelho, mostra o código para selecionar, como na chave.
   */
  protected async copiarPix(id: number, codigo: string): Promise<void> {
    this.limparCopias();
    try {
      await navigator.clipboard.writeText(codigo);
      this.pixCopiado.set(id);
    } catch {
      this.pixFalhou.set(id);
    }
  }

  private limparCopias(): void {
    this.copiada.set(false);
    this.copiaFalhou.set(false);
    this.pixCopiado.set(null);
    this.pixFalhou.set(null);
  }

  /** O toque já abriu o WhatsApp (é um link); aqui só registra o aviso, pela fila se estiver sem rede. */
  protected informar(l: LancamentoDoFeirante): void {
    void this.fila.informarPagamento(l.id);
  }

  /** Marca do servidor, ou a da fila se ele acabou de confirmar nesta sessão. */
  protected informadoEm(l: LancamentoDoFeirante): string | null {
    return this.fila.pagamentoConfirmado(l.id)?.informadoEm ?? l.pagamentoInformadoEm ?? null;
  }

  protected linkWhatsapp(l: LancamentoDoFeirante): string | null {
    const numero = apenasDigitos(this.cobranca.pagamento()?.whatsappAssociacao ?? '');
    return numero && l.mensagemSugerida
      ? `https://wa.me/${numero}?text=${encodeURIComponent(l.mensagemSugerida)}`
      : null;
  }
}
