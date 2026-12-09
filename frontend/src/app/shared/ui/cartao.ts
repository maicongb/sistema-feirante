import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Cartão: fundo de superfície, raio de 8 px, espaço interno de 16 px. */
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
    }
  `,
})
export class Cartao {}
