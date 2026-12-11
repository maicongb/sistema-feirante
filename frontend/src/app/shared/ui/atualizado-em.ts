import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icone } from './icone';

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * "Atualizado em dd/mm hh:mm" (tokens 7.3): de quando é o dado lido do cache. Passou de 24 horas, troca
 * para o estilo de alerta.
 */
@Component({
  selector: 'app-atualizado-em',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '[class.velho]': 'velho()' },
  template: `<app-icone nome="relogio" /><span>Atualizado em {{ texto() }}</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-2);
      color: var(--feira-texto-2);
      font-size: var(--feira-fonte-apoio);
    }
    :host(.velho) {
      padding: 2px var(--feira-espaco-2);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      color: var(--feira-alerta);
      background: var(--feira-alerta-fundo);
      font-weight: 600;
    }
  `,
})
export class AtualizadoEm {
  readonly momento = input.required<Date>();
  protected readonly texto = computed(() => formatarMomento(this.momento()));
  protected readonly velho = computed(() => Date.now() - this.momento().getTime() > UM_DIA_MS);
}

/** dd/mm hh:mm no fuso do aparelho. */
export function formatarMomento(d: Date): string {
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
