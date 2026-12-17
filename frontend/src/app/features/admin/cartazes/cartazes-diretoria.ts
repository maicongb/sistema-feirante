import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, CartazDaBanca, FolhaDoCartaz } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Cartaz, TODOS_OS_LUGARES, folhasDe, lugaresDas } from '../../cartaz/cartaz';

export const AVISO_FORA_DA_VITRINE_DIRETORIA =
  'Fora da vitrine agora: quem ler o QR vê “Banca não encontrada”.';
export const SEM_BANCA_DO_ASSOCIADO =
  'Este associado ainda não abriu “Minha banca” no app. O cartaz aparece depois disso.';
export const SEM_BANCAS = 'Nenhum feirante abriu “Minha banca” no app ainda. Os cartazes aparecem depois disso.';

/** Folhas das bancas sem box nem dia marcado, no fim de "Todos os lugares". */
export const SEM_LUGAR = 'Bancas sem box nem dia marcado';

interface FolhaDaBanca {
  cartaz: CartazDaBanca;
  folha: FolhaDoCartaz;
}

interface GrupoDeFolhas {
  /** Título do grupo na tela (não sai na impressão); sem título quando é uma banca só. */
  titulo?: string;
  folhas: FolhaDaBanca[];
}

/**
 * T-A14 (F2-S2, US-42): cartazes das bancas para a Diretoria imprimir, uma folha por lugar de cada banca
 * (docs/plano-cartaz-varios-lugares.md). Sem associado, lista todas as bancas que já existem (C-2), agrupadas por
 * lugar; escolhendo um lugar, saem só as folhas de lá, o pacote para levar àquela feira. Com ?associado=ID, só a
 * banca dele, com as folhas na ordem da semana.
 */
@Component({
  selector: 'app-cartazes-diretoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Cartaz, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <div class="controles">
        @if (associado(); as id) {
          <a class="voltar" [routerLink]="['/diretoria/associados', id]">Voltar para o associado</a>
          <h1>Cartaz da banca</h1>
        } @else {
          <a class="voltar" routerLink="/diretoria/associados">Voltar para Associados</a>
          <h1>Cartazes das bancas</h1>
        }
        @if (cartazes(); as lista) {
          @if (lista.length > 0) {
            @if (lugares().length > 1) {
              <div class="campo">
                <label for="lugar-dos-cartazes">Lugar</label>
                <select
                  id="lugar-dos-cartazes"
                  class="controle"
                  [value]="lugar()"
                  (change)="lugar.set($any($event.target).value)"
                >
                  <option value="">{{ todosOsLugares }}</option>
                  @for (l of lugares(); track l) {
                    <option [value]="l">{{ l }}</option>
                  }
                </select>
                @if (!associado()) {
                  <p class="apoio">Escolha um lugar para imprimir só as folhas das bancas que vão lá.</p>
                }
              </div>
            }
            <p class="apoio">{{ contagem() }}. Para salvar em PDF, escolha “Salvar como PDF” na impressão.</p>
            <button appBotao variante="principal" type="button" (click)="imprimir()">Imprimir</button>
          } @else {
            <app-faixa-aviso variante="info">{{ associado() ? semBancaDoAssociado : semBancas }}</app-faixa-aviso>
          }
        } @else if (erro(); as mensagem) {
          <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
          <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
        } @else {
          <p class="apoio" role="status">Carregando...</p>
        }
      </div>
      @for (g of grupos(); track $index) {
        @if (g.titulo) {
          <h2 class="grupo">{{ g.titulo }}</h2>
        }
        @for (item of g.folhas; track $index) {
          <section class="folha" [attr.aria-label]="'Cartaz de ' + item.cartaz.nome + (item.folha.local ? ', ' + item.folha.local : '')">
            @if (!item.cartaz.visivelNaVitrine) {
              <app-faixa-aviso variante="alerta" class="aviso">{{ avisoForaDaVitrine }}</app-faixa-aviso>
            }
            <app-cartaz [cartaz]="item.cartaz" [folha]="item.folha" />
          </section>
        }
      }
    </main>
  `,
  styles: `
    .controles {
      display: flex;
      flex-direction: column;
      gap: var(--feira-espaco-4);
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .campo {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
    }
    label {
      font-weight: 600;
    }
    .grupo {
      margin-top: var(--feira-espaco-6);
      font-size: var(--feira-fonte-secao);
    }
    .folha {
      display: flex;
      flex-direction: column;
      gap: var(--feira-espaco-3);
      margin-top: var(--feira-espaco-5);
    }
    @media print {
      .controles,
      .grupo,
      .aviso {
        display: none;
      }
      .folha {
        margin-top: 0;
      }
      .tela {
        min-height: auto;
        max-width: none;
        padding: 0;
      }
    }
  `,
})
export class CartazesDiretoria {
  private readonly api = inject(ApiService);
  private readonly documento = inject(DOCUMENT);

  /** Query param ?associado=ID, lido pelo binding de rotas. */
  readonly associado = input<string | undefined>(undefined);

  protected readonly avisoForaDaVitrine = AVISO_FORA_DA_VITRINE_DIRETORIA;
  protected readonly semBancaDoAssociado = SEM_BANCA_DO_ASSOCIADO;
  protected readonly semBancas = SEM_BANCAS;
  protected readonly todosOsLugares = TODOS_OS_LUGARES;
  protected readonly cartazes = signal<CartazDaBanca[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  /** Lugar escolhido; vazio é "Todos os lugares". */
  protected readonly lugar = signal('');
  /** Uma banca só: lugares na ordem da semana dela. Todas: em ordem alfabética, para achar a feira na lista. */
  protected readonly lugares = computed(() => {
    const lugares = lugaresDas(this.cartazes() ?? []);
    return this.associado() ? lugares : lugares.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  });
  protected readonly grupos = computed<GrupoDeFolhas[]>(() => {
    const lista = this.cartazes() ?? [];
    const lugar = this.lugar();
    const doLugar = (l: string | undefined) =>
      lista.flatMap((cartaz) => folhasDe(cartaz).filter((f) => f.local === l).map((folha) => ({ cartaz, folha })));
    if (this.associado()) {
      const folhas = lista.flatMap((cartaz) => folhasDe(cartaz).map((folha) => ({ cartaz, folha })));
      return [{ folhas: lugar ? folhas.filter((f) => f.folha.local === lugar) : folhas }];
    }
    if (lugar) {
      return [{ titulo: lugar, folhas: doLugar(lugar) }];
    }
    const grupos: GrupoDeFolhas[] = this.lugares().map((l) => ({ titulo: l, folhas: doLugar(l) }));
    const semLugar = doLugar(undefined);
    if (semLugar.length) {
      grupos.push({ titulo: SEM_LUGAR, folhas: semLugar });
    }
    // Com um lugar só (o caso de hoje), a lista fica igual à de antes, sem título.
    return grupos.length === 1 ? [{ folhas: grupos[0].folhas }] : grupos;
  });
  protected readonly contagem = computed(() => {
    const folhas = this.grupos().flatMap((g) => g.folhas);
    const f = folhas.length;
    const b = new Set(folhas.map((i) => i.cartaz.bancaId)).size;
    if (f === 1) {
      return '1 cartaz, numa folha';
    }
    if (f === b) {
      return `${b} cartazes, um por folha`;
    }
    return `${b === 1 ? '1 cartaz' : `${b} cartazes`} em ${f} folhas, uma por lugar`;
  });

  constructor() {
    effect(() => {
      this.associado();
      untracked(() => void this.carregar());
    });
  }

  protected async carregar(): Promise<void> {
    const texto = this.associado();
    const id = texto ? Number(texto) : undefined;
    this.cartazes.set(null);
    this.lugar.set('');
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.cartazes.set(await firstValueFrom(this.api.cartazes(Number.isFinite(id) ? id : undefined)));
    } catch (e) {
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }

  protected imprimir(): void {
    this.documento.defaultView?.print();
  }
}
