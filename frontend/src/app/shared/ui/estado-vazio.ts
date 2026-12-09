import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Estado vazio: texto curto e uma ação sugerida (projetada), sem ilustração. */
@Component({
  selector: 'app-estado-vazio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="texto">{{ texto() }}</p>
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--feira-espaco-4);
      justify-items: center;
      padding: var(--feira-espaco-6) var(--feira-espaco-4);
      text-align: center;
    }
    .texto {
      font-size: var(--feira-fonte-secao);
      font-weight: 700;
    }
  `,
})
export class EstadoVazio {
  readonly texto = input.required<string>();
}
