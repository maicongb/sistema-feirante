import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icone } from './icone';

/** "Pagamento informado" (S7): o feirante avisou que pagou, o lançamento segue em aberto. Texto e ícone, nunca só cor. */
@Component({
  selector: 'app-selo-informado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: `<app-icone nome="info" /><span>Pagamento informado</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-1);
      padding: 2px var(--feira-espaco-2);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      color: var(--feira-info);
      background: var(--feira-info-fundo);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
      white-space: nowrap;
    }
  `,
})
export class SeloInformado {}
