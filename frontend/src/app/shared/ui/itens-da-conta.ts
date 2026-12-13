import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ItemDaConta } from '../../core/http/api.service';

/**
 * FI-S5: como a mensalidade foi calculada, linha a linha (feiras do mês, datas canceladas ou boxes;
 * mensalidades antigas podem ter a linha do arredondamento).
 * Fica fechado até a pessoa pedir, para a lista continuar curta no celular. Sem itens (mensalidades geradas antes
 * da FI-S5 e taxas avulsas), não mostra nada.
 */
@Component({
  selector: 'app-itens-da-conta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (itens()?.length) {
      <details>
        <summary>Como a conta foi feita</summary>
        <ul>
          @for (item of itens(); track $index) {
            <li>{{ item.descricao }}</li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    summary {
      display: flex;
      align-items: center;
      min-height: 48px;
      color: var(--feira-primaria);
      font-weight: 600;
      cursor: pointer;
    }
    ul {
      display: grid;
      gap: var(--feira-espaco-1);
      margin: 0;
      padding-left: var(--feira-espaco-4);
      overflow-wrap: anywhere;
    }
  `,
})
export class ItensDaConta {
  readonly itens = input<ItemDaConta[] | null | undefined>(null);
}
