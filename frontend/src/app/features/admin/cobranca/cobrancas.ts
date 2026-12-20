import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  AssociadoResumo,
  FiltroLancamento,
  FormaPagamento,
  Lancamento,
  Pagina,
  PreviaMensalidades,
  ResultadoGeracao,
} from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { ItensDaConta } from '../../../shared/ui/itens-da-conta';
import { SeloComprovante } from '../../../shared/ui/selo-comprovante';
import { SeloInformado } from '../../../shared/ui/selo-informado';
import { SeloLancamento } from '../../../shared/ui/selo-lancamento';
import {
  competenciaAtual,
  formatarCompetencia,
  formatarData,
  formatarDataHora,
  hojeIso,
  nomeDoMes,
  somarMeses,
} from '../../../shared/util/data';
import { formatarDinheiro, lerDinheiro } from '../../../shared/util/dinheiro';
import { ComprovanteDaDiretoria } from './comprovante-da-diretoria';

const TAMANHO = 20;

const FILTROS: { valor: FiltroLancamento | ''; rotulo: string }[] = [
  { valor: '', rotulo: 'Todos' },
  { valor: 'EM_ABERTO', rotulo: 'Em aberto' },
  { valor: 'VENCIDO', rotulo: 'Vencidos' },
  { valor: 'PAGO', rotulo: 'Pagos' },
  { valor: 'CANCELADO', rotulo: 'Cancelados' },
];

const FORMAS: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'PIX', rotulo: 'Pix' },
  { valor: 'DINHEIRO', rotulo: 'Dinheiro' },
  { valor: 'BOLETO', rotulo: 'Boleto' },
  { valor: 'OUTRO', rotulo: 'Outro' },
];

const MOTIVOS: Record<string, string> = {
  SUSPENSO: 'suspensos',
  JA_GERADA: 'que já tinham a mensalidade',
  SEM_BOX: 'sem box',
  ISENTO: 'com box isento',
  SEM_FEIRA_NO_MES: 'sem feira no mês',
};

/** FI-S5: a regra da configuração, dita na prévia para a Diretoria saber como cada valor foi calculado. */
const REGRAS: Record<string, string> = {
  MENSAL_POR_BOX: 'Regra: mensal por box.',
  POR_DIA: 'Regra: por dia de feira. Cada associado paga as feiras dos dias da banca no mês.',
  POR_DIA_E_LOCAL: 'Regra: por dia e por lugar. Cada feira vale o valor do seu lugar.',
};

/** PP-2: o recomendado é gerar o mês que já terminou, então o diálogo abre no mês passado. */
function mesQueTerminou(): string {
  return somarMeses(competenciaAtual(), -1);
}

type Dialogo =
  | { tipo: 'gerar' }
  | { tipo: 'taxa' }
  | { tipo: 'baixa'; lancamento: Lancamento }
  | { tipo: 'estorno'; lancamento: Lancamento }
  | { tipo: 'cancelar'; lancamento: Lancamento };

/**
 * T-A9 (S6): cobranças da Diretoria. Gera as mensalidades do mês (com prévia), lança taxa avulsa e dá baixa,
 * estorna ou cancela (US-13, US-14, US-15). Sem rede a ação falha na hora; nada fica pendente (Q-9).
 */
const semAcento = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

@Component({
  selector: 'app-cobrancas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Botao,
    Campo,
    ComprovanteDaDiretoria,
    DialogoConfirmacao,
    EstadoVazio,
    FaixaAviso,
    Icone,
    ItensDaConta,
    RouterLink,
    SeloComprovante,
    SeloInformado,
    SeloLancamento,
  ],
  template: `
    <main class="tela tela--larga">
      <header class="topo">
        <h1>Cobranças</h1>
        <div class="links">
          <a appBotao variante="secundario" routerLink="/diretoria/cobranca/resumo" class="auto">Resumo do mês</a>
          <a appBotao variante="secundario" routerLink="/diretoria/cobranca/configuracao" class="auto">
            Configuração de cobrança
          </a>
        </div>
      </header>
      <div class="acoes">
        <button appBotao variante="principal" type="button" (click)="abrirGerar()">Gerar mensalidades</button>
        <button appBotao variante="secundario" type="button" (click)="abrirTaxa()">
          <app-icone nome="mais" /> Nova taxa
        </button>
      </div>

      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar(pagina())">Tentar de novo</button>
      }

      <section class="filtros" aria-label="Filtros">
        <div class="chips" role="group" aria-label="Situação">
          @for (f of filtros; track f.valor) {
            <button
              appBotao
              type="button"
              [variante]="estado() === f.valor ? 'selecionado' : 'secundario'"
              [attr.aria-pressed]="estado() === f.valor"
              class="chip"
              (click)="filtrar(f.valor)"
            >
              @if (estado() === f.valor) {<app-icone nome="confere" />}{{ f.rotulo }}
            </button>
          }
          <button
            appBotao
            type="button"
            [variante]="informados() ? 'selecionado' : 'secundario'"
            [attr.aria-pressed]="informados()"
            class="chip"
            (click)="alternarInformados()"
          >
            @if (informados()) {<app-icone nome="confere" />}Pagamento informado
          </button>
        </div>
        <div class="campo">
          <label for="filtro-mes">Mês da mensalidade</label>
          <input id="filtro-mes" class="controle" type="month" [value]="competencia()" (change)="filtrarMes($any($event.target).value)" />
        </div>
        @if (associadoId()) {
          <p class="apoio">
            Mostrando só os lançamentos de um associado.
            <button appBotao variante="secundario" type="button" (click)="verTodos()">Ver todos</button>
          </p>
        }
      </section>

      @if (dados(); as d) {
        @if (d.totalElements === 0) {
          <app-estado-vazio texto="Nenhum lançamento neste filtro" />
        } @else {
          <ul class="lista">
            @for (l of d.content; track l.id) {
              <li>
                <div class="linha">
                  <strong>{{ l.associadoNome ?? 'Associado' }}</strong>
                  <app-selo-lancamento [estado]="l.estado" [vencido]="l.vencido" />
                  @if (l.estado === 'EM_ABERTO' && l.pagamentoInformadoEm) {
                    <app-selo-informado />
                  }
                  @if (l.comprovanteId) {
                    <app-selo-comprovante texto="Com comprovante" />
                  }
                </div>
                <p>{{ l.descricao }} · {{ dinheiro(l.valor) }}</p>
                <app-itens-da-conta [itens]="l.itens" />
                <p class="apoio">
                  Vence em {{ data(l.vencimento) }}
                  @if (l.pagoEm) {
                    · Pago em {{ data(l.pagoEm) }}
                  }
                  @if (l.estado === 'EM_ABERTO' && l.pagamentoInformadoEm) {
                    · Informado em {{ dataInformado(l.pagamentoInformadoEm) }}
                  }
                </p>
                <div class="botoes">
                  @if (l.estado === 'EM_ABERTO') {
                    <button appBotao variante="principal" type="button" class="auto" (click)="abrirBaixa(l)">
                      Dar baixa <span class="oculto">em {{ l.descricao }} de {{ l.associadoNome }}</span>
                    </button>
                    <button appBotao variante="secundario" type="button" (click)="abrir({ tipo: 'cancelar', lancamento: l })">
                      Cancelar <span class="oculto">{{ l.descricao }} de {{ l.associadoNome }}</span>
                    </button>
                  }
                  @if (l.estado === 'PAGO') {
                    <button appBotao variante="secundario" type="button" (click)="abrir({ tipo: 'estorno', lancamento: l })">
                      Estornar <span class="oculto">{{ l.descricao }} de {{ l.associadoNome }}</span>
                    </button>
                  }
                  @if (l.estado !== 'EM_ABERTO' && l.comprovanteId) {
                    <button
                      appBotao
                      variante="secundario"
                      type="button"
                      (click)="alternarComprovante(l.id)"
                    >
                      {{ comprovanteAberto() === l.id ? 'Fechar comprovante' : 'Ver comprovante' }}
                      <span class="oculto">de {{ l.descricao }} de {{ l.associadoNome }}</span>
                    </button>
                  }
                </div>
                @if (comprovanteAberto() === l.id && l.comprovanteId) {
                  <app-comprovante-da-diretoria [lancamentoId]="l.id" />
                }
              </li>
            }
          </ul>
          @if (totalPaginas() > 1) {
            <nav class="paginacao" aria-label="Páginas">
              <button appBotao type="button" [desabilitado]="d.page === 0" (click)="carregar(d.page - 1)">
                Anterior
              </button>
              <span class="apoio">Página {{ d.page + 1 }} de {{ totalPaginas() }}</span>
              <button
                appBotao
                type="button"
                [desabilitado]="d.page + 1 >= totalPaginas()"
                (click)="carregar(d.page + 1)"
              >
                Próxima
              </button>
            </nav>
          }
        }
      } @else if (!erro()) {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>

    @if (dialogo(); as dlg) {
      @switch (dlg.tipo) {
        @case ('gerar') {
          <app-dialogo-confirmacao
            titulo="Gerar mensalidades"
            [texto]="textoGerar()"
            rotuloConfirmar="Gerar mensalidades"
            textoCarregando="Gerando..."
            [erro]="erroDialogo()"
            [carregando]="executando()"
            [desabilitado]="carregandoPrevia() || !previa()"
            (confirmada)="gerar()"
            (cancelar)="fechar()"
          >
            <div class="campo">
              <label for="mes-geracao">Mês das mensalidades</label>
              <select id="mes-geracao" class="controle" [value]="mesGeracao()" (change)="escolherMes($any($event.target).value)">
                @for (m of meses; track m) {
                  <option [value]="m">{{ rotuloMes(m) }}</option>
                }
              </select>
            </div>
            @if (previa(); as p) {
              <p role="status">
                <strong>Mensalidade {{ rotuloMes(p.competencia) }}, vence em {{ data(p.vencimento) }}.</strong>
                {{ p.associadosAbrangidos }} {{ p.associadosAbrangidos === 1 ? 'associado vai' : 'associados vão' }}
                receber, num total de <strong>{{ dinheiro(p.valorTotal) }}</strong>.
              </p>
              @if (p.mesAindaNaoTerminou) {
                <app-faixa-aviso variante="alerta">
                  {{ nomeMes(p.competencia) }} ainda não terminou. Feira cancelada ou dia mudado depois de gerar não
                  muda a mensalidade.
                </app-faixa-aviso>
              }
              @if (regra(p.regra); as r) {
                <p class="apoio">{{ r }}</p>
              }
              @for (i of p.ignoradasPorMotivo; track i.motivo) {
                <p class="apoio">
                  {{ i.quantidade }} {{ motivo(i.motivo) }}: não recebem agora.
                  @if (i.motivo === 'SUSPENSO') {
                    Se algum usou a feira no mês, lance uma taxa.
                  }
                </p>
              }
              @if (p.vencimentoJaPassou) {
                <app-faixa-aviso variante="alerta">
                  Esta competência já venceu. Os lançamentos nascem vencidos e podem tornar associados inadimplentes agora.
                </app-faixa-aviso>
              }
            }
          </app-dialogo-confirmacao>
        }
        @case ('taxa') {
          <app-dialogo-confirmacao
            titulo="Nova taxa"
            texto="Lance uma taxa avulsa para um associado."
            rotuloConfirmar="Lançar taxa"
            textoCarregando="Lançando..."
            [erro]="erroDialogo()"
            [carregando]="executando()"
            (confirmada)="lancarTaxa()"
            (cancelar)="fechar()"
          >
            <!-- Com muitos associados, a lista simples vira rolagem longa: o campo filtra os nomes (UX-018). -->
            @if (associados().length > LIMITE_SEM_BUSCA) {
              <app-campo rotulo="Procurar pelo nome" [(valor)]="taxaBusca" [maximo]="60" autocompletar="off" />
              <p class="apoio" role="status">
                {{ associadosFiltrados().length === 0 ? 'Nenhum nome encontrado.' : associadosFiltrados().length + ' de ' + associados().length + ' nomes' }}
              </p>
            }
            <div class="campo">
              <label for="taxa-associado">Associado</label>
              <select
                id="taxa-associado"
                class="controle"
                [value]="taxaAssociado()"
                (change)="taxaAssociado.set($any($event.target).value)"
                [attr.aria-invalid]="erroTaxa().associado ? 'true' : null"
              >
                <option value="">Escolha o associado</option>
                @for (a of associadosDaLista(); track a.id) {
                  <option [value]="a.id">{{ a.nome }}</option>
                }
              </select>
              @if (erroTaxa().associado; as m) {
                <p class="erro" role="alert">{{ m }}</p>
              }
            </div>
            <app-campo rotulo="Descrição" [(valor)]="taxaDescricao" [erro]="erroTaxa().descricao ?? null" [maximo]="120" autocompletar="off" />
            <app-campo rotulo="Valor (R$)" [(valor)]="taxaValor" [erro]="erroTaxa().valor ?? null" modoDeEntrada="decimal" [maximo]="12" autocompletar="off" />
            <div class="campo">
              <label for="taxa-vencimento">Vencimento</label>
              <input
                id="taxa-vencimento"
                class="controle"
                type="date"
                [value]="taxaVencimento()"
                (change)="taxaVencimento.set($any($event.target).value)"
                [attr.aria-invalid]="erroTaxa().vencimento ? 'true' : null"
              />
              @if (erroTaxa().vencimento; as m) {
                <p class="erro" role="alert">{{ m }}</p>
              }
            </div>
          </app-dialogo-confirmacao>
        }
        @case ('baixa') {
          <app-dialogo-confirmacao
            titulo="Dar baixa"
            [texto]="resumo(dlg.lancamento)"
            rotuloConfirmar="Confirmar baixa"
            textoCarregando="Registrando..."
            [erro]="erroDialogo()"
            [carregando]="executando()"
            (confirmada)="darBaixa(dlg.lancamento)"
            (cancelar)="fechar()"
          >
            @if (dlg.lancamento.comprovanteId) {
              <app-comprovante-da-diretoria [lancamentoId]="dlg.lancamento.id" />
            }
            <div class="campo">
              <label for="baixa-data">Data do pagamento</label>
              <input
                id="baixa-data"
                class="controle"
                type="date"
                [max]="hoje"
                [value]="baixaData()"
                (change)="baixaData.set($any($event.target).value)"
                [attr.aria-invalid]="erroBaixa().data ? 'true' : null"
              />
              @if (erroBaixa().data; as m) {
                <p class="erro" role="alert">{{ m }}</p>
              }
            </div>
            <div class="campo">
              <label for="baixa-forma">Forma de pagamento</label>
              <select id="baixa-forma" class="controle" [value]="baixaForma()" (change)="baixaForma.set($any($event.target).value)">
                @for (f of formas; track f.valor) {
                  <option [value]="f.valor">{{ f.rotulo }}</option>
                }
              </select>
            </div>
            <app-campo rotulo="Observação (opcional)" [(valor)]="baixaObservacao" [maximo]="300" autocompletar="off"
              dica="Não escreva dados pessoais de terceiros." />
          </app-dialogo-confirmacao>
        }
        @case ('estorno') {
          <app-dialogo-confirmacao
            titulo="Estornar a baixa?"
            [texto]="resumo(dlg.lancamento) + ' O lançamento volta para em aberto. Estornar pode marcar o associado como inadimplente e ocultar a banca.'"
            rotuloConfirmar="Estornar baixa"
            textoCarregando="Estornando..."
            variante="perigo"
            [erro]="erroDialogo()"
            [carregando]="executando()"
            (confirmada)="estornar(dlg.lancamento)"
            (cancelar)="fechar()"
          >
            <app-campo rotulo="Motivo (opcional)" [(valor)]="motivoTexto" [maximo]="200" autocompletar="off"
              dica="Não escreva dados pessoais de terceiros." />
          </app-dialogo-confirmacao>
        }
        @case ('cancelar') {
          <app-dialogo-confirmacao
            titulo="Cancelar o lançamento?"
            [texto]="resumo(dlg.lancamento) + ' Um lançamento cancelado não pode ser reaberto.'"
            rotuloConfirmar="Cancelar lançamento"
            rotuloCancelar="Voltar"
            textoCarregando="Cancelando..."
            variante="perigo"
            [erro]="erroDialogo()"
            [carregando]="executando()"
            (confirmada)="cancelar(dlg.lancamento)"
            (cancelar)="fechar()"
          >
            <app-campo rotulo="Motivo (opcional)" [(valor)]="motivoTexto" [maximo]="200" autocompletar="off"
              dica="Não escreva dados pessoais de terceiros." />
          </app-dialogo-confirmacao>
        }
      }
    }
  `,
  styles: `
    .topo {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-3);
      align-items: center;
      justify-content: space-between;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .acoes {
      display: grid;
      gap: var(--feira-espaco-3);
      max-width: 480px;
    }
    .auto {
      width: auto;
    }
    .filtros {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .chip {
      width: auto;
      min-height: var(--feira-alvo);
    }
    .campo {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
      max-width: 320px;
    }
    label {
      font-weight: 600;
    }
    .erro {
      color: var(--feira-erro);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      align-items: center;
      justify-content: space-between;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .paginacao {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
  `,
})
export class Cobrancas implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destruido = inject(DestroyRef);

  /** Vem da ficha do associado (`?associadoId=`): mostra só os lançamentos dele e já escolhe o associado da taxa. */
  readonly associadoIdEntrada = input<string | undefined>(undefined, { alias: 'associadoId' });
  protected readonly associadoId = signal<number | null>(null);

  protected readonly filtros = FILTROS;
  protected readonly formas = FORMAS;
  protected readonly hoje = hojeIso();
  /** Cobrança pós-paga (PP-2): de 12 meses atrás até o mês atual; o mês que vem ainda não foi usado. */
  protected readonly meses = Array.from({ length: 13 }, (_, i) => somarMeses(competenciaAtual(), i - 12)).reverse();
  protected readonly dinheiro = formatarDinheiro;
  protected readonly data = formatarData;
  protected readonly rotuloMes = formatarCompetencia;
  protected readonly nomeMes = nomeDoMes;

  protected readonly dados = signal<Pagina<Lancamento> | null>(null);
  protected readonly pagina = signal(0);
  protected readonly estado = signal<FiltroLancamento | ''>('');
  /** Só os em aberto que o feirante avisou que pagou (S7), do informe mais antigo para o mais novo. */
  protected readonly informados = signal(false);
  protected readonly competencia = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly totalPaginas = computed(() => {
    const d = this.dados();
    return d ? Math.max(1, Math.ceil(d.totalElements / d.size)) : 1;
  });

  /** Lançamento pago ou cancelado com o comprovante aberto no cartão (F2-S4); um por vez. */
  protected readonly comprovanteAberto = signal<number | null>(null);

  protected readonly dialogo = signal<Dialogo | null>(null);
  protected readonly erroDialogo = signal<string | null>(null);
  protected readonly executando = signal(false);

  protected readonly mesGeracao = signal(mesQueTerminou());
  protected readonly previa = signal<PreviaMensalidades | null>(null);
  protected readonly carregandoPrevia = signal(false);
  protected readonly associados = signal<AssociadoResumo[]>([]);
  protected readonly taxaAssociado = signal('');
  protected readonly taxaBusca = signal('');
  /** Até esse número a lista simples basta; acima dele aparece o campo de busca (UX-018). */
  protected readonly LIMITE_SEM_BUSCA = 15;
  protected readonly associadosFiltrados = computed(() => {
    const busca = semAcento(this.taxaBusca().trim());
    const todos = this.associados();
    return busca ? todos.filter((a) => semAcento(a.nome).includes(busca)) : todos;
  });
  /** O escolhido nunca some da lista, mesmo que a busca mude depois da escolha. */
  protected readonly associadosDaLista = computed(() => {
    const filtrados = this.associadosFiltrados();
    const escolhido = this.associados().find((a) => String(a.id) === this.taxaAssociado());
    return escolhido && !filtrados.includes(escolhido) ? [escolhido, ...filtrados] : filtrados;
  });
  protected readonly taxaDescricao = signal('');
  protected readonly taxaValor = signal('');
  protected readonly taxaVencimento = signal('');
  protected readonly erroTaxa = signal<Partial<Record<'associado' | 'descricao' | 'valor' | 'vencimento', string>>>({});
  protected readonly baixaData = signal(hojeIso());
  protected readonly baixaForma = signal<FormaPagamento>('PIX');
  protected readonly baixaObservacao = signal('');
  protected readonly erroBaixa = signal<{ data?: string }>({});
  protected readonly motivoTexto = signal('');

  protected readonly textoGerar = computed(
    () =>
      'Escolha o mês que a feira usou. A mensalidade vence no mês seguinte. Quem já tem a mensalidade desse mês não recebe outra.',
  );

  ngOnInit(): void {
    const id = Number(this.associadoIdEntrada());
    this.associadoId.set(Number.isInteger(id) && id > 0 ? id : null);
    this.carregar(0);
  }

  protected regra(r: string | undefined): string | null {
    return r ? (REGRAS[r] ?? null) : null;
  }

  protected motivo(m: string): string {
    return MOTIVOS[m] ?? m;
  }

  protected resumo(l: Lancamento): string {
    return `${l.associadoNome ?? 'Associado'}: ${l.descricao}, ${formatarDinheiro(l.valor)}, vence em ${formatarData(l.vencimento)}.`;
  }

  // ----- Lista -----

  protected carregar(pagina: number): void {
    this.erro.set(null);
    this.pagina.set(pagina);
    this.api
      .lancamentos(
        {
          estado: this.estado() || undefined,
          competencia: this.competencia() || undefined,
          associadoId: this.associadoId() ?? undefined,
          pagamentoInformado: this.informados() || undefined,
        },
        pagina,
        TAMANHO,
      )
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (d) => this.dados.set(d),
        error: (e: unknown) => this.erro.set(paraErroApi(e).mensagem),
      });
  }

  protected filtrar(valor: FiltroLancamento | ''): void {
    this.estado.set(valor);
    this.carregar(0);
  }

  protected alternarInformados(): void {
    this.informados.update((v) => !v);
    this.carregar(0);
  }

  protected dataInformado(instante: string): string {
    return formatarDataHora(instante);
  }

  protected filtrarMes(valor: string): void {
    this.competencia.set(valor);
    this.carregar(0);
  }

  protected verTodos(): void {
    this.associadoId.set(null);
    this.carregar(0);
  }

  // ----- Diálogos -----

  protected abrir(dialogo: Dialogo): void {
    this.aviso.set(null);
    this.erroDialogo.set(null);
    this.motivoTexto.set('');
    this.dialogo.set(dialogo);
  }

  protected fechar(): void {
    this.dialogo.set(null);
  }

  protected abrirGerar(): void {
    this.abrir({ tipo: 'gerar' });
    this.previa.set(null);
    this.mesGeracao.set(mesQueTerminou());
    void this.carregarPrevia();
  }

  protected escolherMes(mes: string): void {
    this.mesGeracao.set(mes);
    void this.carregarPrevia();
  }

  private async carregarPrevia(): Promise<void> {
    const mes = this.mesGeracao();
    this.previa.set(null);
    this.erroDialogo.set(null);
    this.carregandoPrevia.set(true);
    try {
      const previa = await firstValueFrom(this.api.previaMensalidades(mes));
      if (this.mesGeracao() === mes) {
        this.previa.set(previa);
      }
    } catch (e) {
      if (this.mesGeracao() === mes) {
        this.erroDialogo.set(paraErroApi(e).mensagem);
      }
    } finally {
      this.carregandoPrevia.set(false);
    }
  }

  protected async gerar(): Promise<void> {
    if (this.executando() || !this.previa()) {
      return;
    }
    this.executando.set(true);
    this.erroDialogo.set(null);
    const vencimento = this.previa()?.vencimento;
    try {
      const r: ResultadoGeracao = await firstValueFrom(this.api.gerarMensalidades(this.mesGeracao()));
      this.dialogo.set(null);
      this.aviso.set(
        r.criadas === 0
          ? 'Nenhuma mensalidade nova: todos já tinham a deste mês ou não entram na geração.'
          : `${r.criadas} ${r.criadas === 1 ? 'mensalidade criada' : 'mensalidades criadas'}: Mensalidade ${formatarCompetencia(this.mesGeracao())}` +
              (vencimento ? `, vence em ${formatarData(vencimento)}.` : '.'),
      );
      this.carregar(0);
    } catch (e) {
      this.erroDialogo.set(paraErroApi(e).mensagem);
    } finally {
      this.executando.set(false);
    }
  }

  protected async abrirTaxa(): Promise<void> {
    this.abrir({ tipo: 'taxa' });
    this.erroTaxa.set({});
    this.taxaDescricao.set('');
    this.taxaValor.set('');
    this.taxaVencimento.set(hojeIso());
    this.taxaBusca.set('');
    this.taxaAssociado.set(this.associadoId() ? String(this.associadoId()) : '');
    if (this.associados().length === 0) {
      await this.carregarAssociados();
    }
  }

  /** A lista é paginada (50 por vez); a taxa precisa de todos os nomes para escolher. */
  private async carregarAssociados(): Promise<void> {
    try {
      const todos: AssociadoResumo[] = [];
      for (let pagina = 0; ; pagina++) {
        const p = await firstValueFrom(this.api.associados(pagina, 50));
        todos.push(...p.content);
        if (todos.length >= p.totalElements || p.content.length === 0) {
          break;
        }
      }
      this.associados.set(todos);
    } catch (e) {
      this.erroDialogo.set(paraErroApi(e).mensagem);
    }
  }

  protected async lancarTaxa(): Promise<void> {
    if (this.executando()) {
      return;
    }
    const erros: Partial<Record<'associado' | 'descricao' | 'valor' | 'vencimento', string>> = {};
    const associado = Number(this.taxaAssociado());
    if (!associado) {
      erros.associado = 'Escolha o associado.';
    }
    const descricao = this.taxaDescricao().trim();
    if (!descricao) {
      erros.descricao = 'Informe a descrição.';
    }
    const valor = lerDinheiro(this.taxaValor());
    if (valor === null || valor <= 0) {
      erros.valor = 'Informe um valor maior que zero, como 35,00.';
    }
    if (!this.taxaVencimento()) {
      erros.vencimento = 'Informe o vencimento.';
    }
    this.erroTaxa.set(erros);
    if (Object.keys(erros).length > 0 || valor === null) {
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(
        this.api.criarTaxa({ associadoId: associado, descricao, valor, vencimento: this.taxaVencimento() }),
      );
      return 'Taxa lançada.';
    });
  }

  protected alternarComprovante(id: number): void {
    this.comprovanteAberto.update((atual) => (atual === id ? null : id));
  }

  protected abrirBaixa(l: Lancamento): void {
    this.abrir({ tipo: 'baixa', lancamento: l });
    this.baixaData.set(hojeIso());
    this.baixaForma.set('PIX');
    this.baixaObservacao.set('');
    this.erroBaixa.set({});
  }

  protected async darBaixa(l: Lancamento): Promise<void> {
    if (this.executando()) {
      return;
    }
    if (!this.baixaData() || this.baixaData() > hojeIso()) {
      this.erroBaixa.set({ data: 'Informe a data do pagamento. Ela não pode ser no futuro.' });
      return;
    }
    this.erroBaixa.set({});
    const observacao = this.baixaObservacao().trim();
    await this.executar(async () => {
      await firstValueFrom(
        this.api.darBaixa(l.id, {
          dataPagamento: this.baixaData(),
          forma: this.baixaForma(),
          ...(observacao ? { observacao } : {}),
        }),
      );
      return 'Baixa registrada.';
    });
  }

  protected async estornar(l: Lancamento): Promise<void> {
    await this.executar(async () => {
      await firstValueFrom(this.api.estornarBaixa(l.id, this.motivoTexto().trim() || undefined));
      return 'Baixa estornada. O lançamento voltou para em aberto.';
    });
  }

  protected async cancelar(l: Lancamento): Promise<void> {
    await this.executar(async () => {
      await firstValueFrom(this.api.cancelarLancamento(l.id, this.motivoTexto().trim() || undefined));
      return 'Lançamento cancelado.';
    });
  }

  /** Um clique, uma chamada: o diálogo fica travado enquanto a chamada está em curso. */
  private async executar(acao: () => Promise<string>): Promise<void> {
    if (this.executando()) {
      return;
    }
    this.executando.set(true);
    this.erroDialogo.set(null);
    try {
      const mensagem = await acao();
      this.dialogo.set(null);
      this.aviso.set(mensagem);
      this.carregar(this.pagina());
    } catch (e) {
      this.erroDialogo.set(paraErroApi(e).mensagem);
    } finally {
      this.executando.set(false);
    }
  }
}
