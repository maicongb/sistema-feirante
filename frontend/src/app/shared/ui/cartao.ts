import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Cartão: fundo branco com contorno creme sobre a página, cantos arredondados, espaço interno de 16 px. */
@Component({
  selector: 'app-cartao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />`,
  styles: `
    :host {
      display: block;
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
  `,
})
export class Cartao {}
