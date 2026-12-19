import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ConexaoService } from '../../../core/conexao.service';
import {
  ApiService,
  FormaPagamento,
  RecebidoPorReferencia,
  ResumoDoMes,
  TotalDoMes,
} from '../../../core/http/api.service';
import { MENSAGEM_SEM_CONEXAO, paraErroApi } from '../../../core/http/erro-api';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { competenciaAtual, formatarCompetencia, formatarData, somarMeses } from '../../../shared/util/data';
import { formatarDinheiro } from '../../../shared/util/dinheiro';
import { SalvarArquivo } from '../../../shared/util/documento';

export const PLANILHA_SEM_CONEXAO = 'Sem conexão. Para baixar a planilha é preciso internet.';

const FORMAS: Record<FormaPagamento, string> = {
  PIX: 'Pix',
  DINHEIRO: 'Dinheiro',
  BOLETO: 'Boleto',
  OUTRO: 'Outro',
};

/** "cobranca-2026-12.csv", o mesmo nome que o servidor dá (C-8). */
export function nomeDaPlanilha(competencia: string): string {
  return `cobranca-${competencia}.csv`;
}

/**
 * T-A15 (F2-S7): resumo do mês da Diretoria (US-50) e planilha para o contador (US-51). Sem gráfico e sem contabilidade
 * (DF-13). Nada fica no aparelho: sem rede a tela mostra o aviso padrão (US-37) e não guarda cópia (C-12).
 */
@Component({
  selector: 'app-resumo-do-mes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeStatus, Botao, EstadoVazio, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <a routerLink="/diretoria/cobranca" class="voltar">Voltar para cobranças</a>
      <h1>Resumo do mês</h1>
      <div class="campo">
        <label for="resumo-mes">Mês</label>
        <select id="resumo-mes" class="controle" [value]="competencia()" (change)="escolherMes($any($event.target).value)">
          @for (m of meses; track m) {
            <option [value]="m" [selected]="m === competencia()">{{ rotuloMes(m) }}</option>
          }
        </select>
      </div>
      <p class="apoio">
        Recebido: o dinheiro que entrou em {{ rotuloMes(competencia()) }}, pela data do pagamento, de qualquer mês de
        serviço. Em aberto e cancelados: o que vence em {{ rotuloMes(competencia()) }}.
      </p>

      @if (carregando()) {
        <p class="apoio" role="status">Carregando...</p>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" class="auto" (click)="carregar()">Tentar de novo</button>
      }

      @if (resumo(); as r) {
        @if (r.previsto.quantidade === 0 && r.cancelado.quantidade === 0) {
          <app-estado-vazio texto="Nenhum lançamento neste mês." />
        } @else {
          <section aria-labelledby="sec-totais" class="bloco">
            <h2 id="sec-totais">Totais de {{ rotuloMes(r.competencia) }}</h2>
            <dl class="totais">
              <div>
                <dt>Previsto</dt>
                <dd>{{ dinheiro(r.previsto.total) }} <span class="qtd">{{ quantidade(r.previsto) }}</span></dd>
              </div>
              <div>
                <dt>Recebido</dt>
                <dd>{{ dinheiro(r.recebido.total) }} <span class="qtd">{{ quantidade(r.recebido) }}</span></dd>
              </div>
              <div>
                <dt>Em aberto</dt>
                <dd>{{ dinheiro(r.emAberto.total) }} <span class="qtd">{{ quantidade(r.emAberto) }}</span></dd>
              </div>
              <div>
                <dt>Dos quais vencido</dt>
                <dd>{{ dinheiro(r.vencido.total) }} <span class="qtd">{{ quantidade(r.vencido) }}</span></dd>
              </div>
              <div>
                <dt>Cancelados</dt>
                <dd>{{ dinheiro(r.cancelado.total) }} <span class="qtd">{{ quantidade(r.cancelado) }}</span></dd>
              </div>
            </dl>
          </section>
          @if (r.recebidoPorReferencia.length > 0) {
            <section aria-labelledby="sec-referencia" class="bloco">
              <h2 id="sec-referencia">Recebido por mês de referência</h2>
              <dl class="totais">
                @for (p of r.recebidoPorReferencia; track p.referencia) {
                  <div>
                    <dt>{{ rotuloReferencia(p) }}</dt>
                    <dd>{{ dinheiro(p.total) }} <span class="qtd">{{ quantidade(p) }}</span></dd>
                  </div>
                }
              </dl>
            </section>
          }
          <section aria-labelledby="sec-formas" class="bloco">
            <h2 id="sec-formas">Recebido por forma de pagamento</h2>
            <dl class="totais">
              @for (f of r.recebidoPorForma; track f.forma) {
                <div>
                  <dt>{{ nomeDaForma(f.forma) }}</dt>
                  <dd>{{ dinheiro(f.total) }} <span class="qtd">{{ quantidade(f) }}</span></dd>
                </div>
              }
            </dl>
          </section>
        }

        <section aria-labelledby="sec-atencao" class="bloco">
          <h2 id="sec-atencao">Inadimplentes e suspensos (hoje)</h2>
          @if (r.inadimplentesESuspensos.length === 0) {
            <p>Ninguém inadimplente ou suspenso hoje.</p>
          } @else {
            <ul class="lista">
              @for (a of r.inadimplentesESuspensos; track a.id) {
                <li>
                  <a class="nome" [routerLink]="['/diretoria/associados', a.id]">{{ a.nome }}</a>
                  <app-badge-status [status]="a.status" />
                  <span>Em aberto: {{ dinheiro(a.emAberto) }}</span>
                  @if (a.status === 'inadimplente' && a.inadimplenteDesde) {
                    <span class="apoio">Inadimplente desde {{ data(a.inadimplenteDesde) }}</span>
                  }
                </li>
              }
            </ul>
          }
        </section>

        <section aria-labelledby="sec-planilha" class="bloco">
          <h2 id="sec-planilha">Planilha para o contador</h2>
          <p class="apoio">
            Abre no Excel ou no Google Planilhas. Uma linha por pagamento que entrou no mês, com o mês a que se refere, e
            uma por lançamento que vence no mês e não foi pago.
          </p>
          <app-faixa-aviso variante="info">
            A planilha tem nomes e valores dos associados. Guarde e envie só para quem precisa, como o contador.
          </app-faixa-aviso>
          <button
            appBotao
            variante="principal"
            type="button"
            class="auto"
            [carregando]="baixando()"
            textoCarregando="Baixando..."
            (click)="baixar()"
          >
            Baixar planilha <span class="oculto">de {{ rotuloMes(r.competencia) }}</span>
          </button>
          @if (erroPlanilha(); as mensagem) {
            <p class="erro" role="alert">{{ mensagem }}</p>
          }
        </section>
      }
    </main>
  `,
  styles: `
    .campo {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
      max-width: 320px;
    }
    label {
      font-weight: 600;
    }
    .auto {
      width: auto;
    }
    .bloco {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      justify-items: start;
    }
    .bloco > * {
      max-width: 100%;
    }
    .totais {
      display: grid;
      gap: var(--feira-espaco-2);
      width: 100%;
      margin: 0;
    }
    .totais div {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      justify-content: space-between;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .qtd {
      font-weight: 400;
      font-size: var(--feira-fonte-apoio);
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      width: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      align-items: center;
    }
    .nome {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .erro {
      color: var(--feira-erro);
      font-weight: 600;
    }
  `,
})
export class ResumoDoMesTela implements OnInit {
  private readonly api = inject(ApiService);
  private readonly conexao = inject(ConexaoService);
  private readonly salvarArquivo = inject(SalvarArquivo);

  /** Os mesmos 14 meses de "Gerar mensalidades", do mais novo para o mais antigo (C-10). */
  protected readonly meses = Array.from({ length: 14 }, (_, i) => somarMeses(competenciaAtual(), i - 12)).reverse();
  protected readonly rotuloMes = formatarCompetencia;
  protected readonly dinheiro = formatarDinheiro;
  protected readonly data = formatarData;

  protected readonly competencia = signal(competenciaAtual());
  protected readonly resumo = signal<ResumoDoMes | null>(null);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly baixando = signal(false);
  protected readonly erroPlanilha = signal<string | null>(null);

  ngOnInit(): void {
    void this.carregar();
  }

  protected quantidade(t: TotalDoMes): string {
    return t.quantidade === 1 ? '(1 lançamento)' : `(${t.quantidade} lançamentos)`;
  }

  /** "Referente a 12/2026" na mensalidade; "Taxas" quando não há mês de serviço. */
  protected rotuloReferencia(p: RecebidoPorReferencia): string {
    return p.referencia ? `Referente a ${formatarCompetencia(p.referencia)}` : 'Taxas';
  }

  protected nomeDaForma(forma: FormaPagamento): string {
    return FORMAS[forma] ?? forma;
  }

  protected escolherMes(valor: string): void {
    this.competencia.set(valor);
    void this.carregar();
  }

  async carregar(): Promise<void> {
    const mes = this.competencia();
    this.erro.set(null);
    this.erroPlanilha.set(null);
    this.resumo.set(null);
    if (!this.conexao.online()) {
      this.erro.set(MENSAGEM_SEM_CONEXAO);
      return;
    }
    this.carregando.set(true);
    try {
      const r = await firstValueFrom(this.api.resumoDoMes(mes));
      if (this.competencia() === mes) {
        this.resumo.set(r);
      }
    } catch (e) {
      if (this.competencia() === mes) {
        this.erro.set(paraErroApi(e).mensagem);
      }
    } finally {
      if (this.competencia() === mes) {
        this.carregando.set(false);
      }
    }
  }

  protected async baixar(): Promise<void> {
    if (this.baixando()) {
      return;
    }
    this.erroPlanilha.set(null);
    if (!this.conexao.online()) {
      this.erroPlanilha.set(PLANILHA_SEM_CONEXAO);
      return;
    }
    const mes = this.competencia();
    this.baixando.set(true);
    try {
      const arquivo = await firstValueFrom(this.api.planilhaDoMes(mes));
      this.salvarArquivo.salvar(arquivo, nomeDaPlanilha(mes));
    } catch (e) {
      const erro = paraErroApi(e);
      this.erroPlanilha.set(erro.semConexao ? PLANILHA_SEM_CONEXAO : erro.mensagem);
    } finally {
      this.baixando.set(false);
    }
  }
}
