import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from './icone';

/**
 * Selo do comprovante do pagamento (F2-S4): "Comprovante enviado" para o feirante, "Com comprovante" para a
 * Diretoria. Texto e ícone, nunca só cor.
 */
@Component({
  selector: 'app-selo-comprovante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: `<app-icone nome="confere" /><span>{{ texto() }}</span>`,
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
export class SeloComprovante {
  readonly texto = input('Comprovante enviado');
}
