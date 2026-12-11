import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from './icone';

/** "Disponível" ou "Indisponível", sempre com texto e ícone (INV-6). Só leitura: o controle é outro. */
@Component({
  selector: 'app-selo-disponibilidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '[class]': 'disponivel() ? "selo selo--sim" : "selo selo--nao"' },
  template: `<app-icone [nome]="disponivel() ? 'confere' : 'x'" /><span>{{
      disponivel() ? 'Disponível' : 'Indisponível'
    }}</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-1);
      padding: 2px var(--feira-espaco-2);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
      white-space: nowrap;
    }
    :host(.selo--sim) {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    :host(.selo--nao) {
      color: var(--feira-neutro);
      background: var(--feira-neutro-fundo);
    }
  `,
})
export class SeloDisponibilidade {
  readonly disponivel = input.required<boolean>();
}
