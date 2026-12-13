import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Nome da feira por extenso, como no cartaz do Instagram. Um lugar só, para mudar fácil. */
export const NOME_DA_FEIRA = 'Feira Livre Noturna de Brasília';

/**
 * Marca do app (identidade v2.0, docs/ux-tokens.md): a banquinha de toldo listrado desenhada a partir do cartaz,
 * com o nome da feira em texto ao lado. Não é o logo da associação. O desenho é enfeite (aria-hidden); o nome é texto.
 * Com conteúdo projetado (ex.: "Diretoria"), o conteúdo toma o lugar do nome.
 */
@Component({
  selector: 'app-marca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.marca--escura]': 'sobreEscuro()' },
  template: `
    <svg class="logo" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" focusable="false">
      <path class="laranja" d="M6 18 L10 8 H38 L42 18 Z" />
      <path class="listra" d="M14 8 L12 18 M22 8 L21 18 M30 8 L31 18" />
      <path class="amarelo" d="M6 18 a4.5 4.5 0 0 0 9 0 a4.5 4.5 0 0 0 9 0 a4.5 4.5 0 0 0 9 0 a4.5 4.5 0 0 0 9 0" />
      <path class="estrutura" d="M10 22 V40 M38 22 V40 M6 40 H42" />
      <circle class="laranja" cx="20" cy="34" r="5" />
      <circle class="folha" cx="29" cy="34" r="5" />
    </svg>
    <span class="nome">
      <ng-content>
        <span class="linha1">Feira Livre <span class="noturna">Noturna</span></span>
        <span class="linha2">de Brasília</span>
      </ng-content>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-2);
      color: var(--feira-marca);
    }
    .logo {
      flex: none;
    }
    .laranja {
      fill: var(--feira-enfeite-laranja);
    }
    .amarelo {
      fill: var(--feira-destaque);
    }
    .folha {
      fill: var(--feira-enfeite-folha);
    }
    .listra {
      stroke: var(--feira-destaque);
      stroke-width: 4;
    }
    .estrutura {
      fill: none;
      stroke: var(--feira-primaria);
      stroke-width: 3;
      stroke-linecap: round;
    }
    :host(.marca--escura) .estrutura {
      stroke: var(--feira-enfeite-folha);
    }
    .nome {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.15;
    }
    .linha1 {
      font-family: var(--feira-fonte-marca);
      font-size: 1.25rem;
      font-weight: 900;
    }
    .noturna {
      color: var(--feira-laranja-texto);
    }
    .linha2 {
      font-size: var(--feira-fonte-apoio);
      color: var(--feira-texto-2);
    }
    :host(.marca--escura) {
      color: var(--feira-sobre-marca);
    }
    :host(.marca--escura) .noturna {
      color: var(--feira-destaque);
    }
    :host(.marca--escura) .linha2 {
      color: var(--feira-sobre-marca);
    }
  `,
})
export class Marca {
  /** Sobre o verde-mata (cabeçalhos): letras creme e "Noturna" em amarelo. */
  readonly sobreEscuro = input(false);
}
