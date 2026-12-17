import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, CartazDaBanca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Cartaz, TODOS_OS_LUGARES, folhasDe, lugaresDas } from '../../cartaz/cartaz';

export const AVISO_FORA_DA_VITRINE_FEIRANTE =
  'Sua banca não aparece na vitrine agora. Quem ler o QR vai ver “Banca não encontrada” até ela voltar. O motivo está em Minha banca.';

/**
 * T-F13 (F2-S2, US-42): o cartaz da própria banca, pronto para imprimir ou salvar em PDF pelo navegador. Uma folha
 * por lugar, com a escolha "Todos os lugares" ou um lugar só (docs/plano-cartaz-varios-lugares.md).
 * Fica fora da moldura do feirante, para a barra inferior não sair na impressão. Só online (C-6).
 */
@Component({
  selector: 'app-cartaz-feirante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Cartaz, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <div class="controles">
        <a class="voltar" routerLink="/minha-banca">Voltar para Minha banca</a>
        <h1>Cartaz da banca</h1>
        @if (cartaz(); as c) {
          @if (!c.visivelNaVitrine) {
            <app-faixa-aviso variante="alerta">{{ avisoForaDaVitrine }}</app-faixa-aviso>
          }
          @if (lugares().length > 1) {
            <div class="campo">
              <label for="lugar-do-cartaz">Lugar</label>
              <select id="lugar-do-cartaz" class="controle" [value]="lugar()" (change)="lugar.set($any($event.target).value)">
                <option value="">{{ todosOsLugares }}</option>
                @for (l of lugares(); track l) {
                  <option [value]="l">{{ l }}</option>
                }
              </select>
              <p class="apoio">Uma folha para cada lugar onde a banca vai, cada uma com o dia e o box de lá.</p>
            </div>
          }
          <p class="apoio">
            Cole cada folha na banca do lugar dela. Quando o dia ou o box mudar, imprima de novo. Para salvar em PDF,
            escolha “Salvar como PDF” na impressão.
          </p>
          <button appBotao variante="principal" type="button" (click)="imprimir()">Imprimir</button>
        }
      </div>
      @if (cartaz(); as c) {
        @for (f of folhas(); track $index) {
          <app-cartaz [cartaz]="c" [folha]="f" />
        }
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .controles {
      display: flex;
      flex-direction: column;
      gap: var(--feira-espaco-4);
    }
    .campo {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
    }
    label {
      font-weight: 600;
    }
    app-cartaz + app-cartaz {
      display: block;
      margin-top: var(--feira-espaco-5);
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    @media print {
      .controles {
        display: none;
      }
      app-cartaz + app-cartaz {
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
export class CartazFeirante {
  private readonly api = inject(ApiService);
  private readonly documento = inject(DOCUMENT);

  protected readonly avisoForaDaVitrine = AVISO_FORA_DA_VITRINE_FEIRANTE;
  protected readonly todosOsLugares = TODOS_OS_LUGARES;
  protected readonly cartaz = signal<CartazDaBanca | null>(null);
  /** Lugar escolhido; vazio é "Todos os lugares". */
  protected readonly lugar = signal('');
  protected readonly lugares = computed(() => {
    const c = this.cartaz();
    return c ? lugaresDas([c]) : [];
  });
  protected readonly folhas = computed(() => {
    const c = this.cartaz();
    const folhas = c ? folhasDe(c) : [];
    const lugar = this.lugar();
    return lugar ? folhas.filter((f) => f.local === lugar) : folhas;
  });
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.cartaz.set(await firstValueFrom(this.api.cartazDaMinhaBanca()));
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
