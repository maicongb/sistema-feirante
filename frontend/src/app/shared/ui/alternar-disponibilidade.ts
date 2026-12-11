import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icone } from './icone';

/**
 * Controle de um toque (US-28): mostra o estado atual em texto e ícone e troca ao tocar.
 * Alvo de 56 px, `aria-pressed` para o leitor de tela e o nome do produto (só para o leitor) no rótulo.
 */
@Component({
  selector: 'app-alternar-disponibilidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: `
    <button
      type="button"
      [class]="disponivel() ? 'alternar alternar--sim' : 'alternar alternar--nao'"
      [attr.aria-pressed]="disponivel()"
      (click)="alternar.emit(!disponivel())"
    >
      <app-icone [nome]="disponivel() ? 'confere' : 'x'" />
      <span>{{ disponivel() ? 'Disponível' : 'Indisponível' }}</span><span class="oculto">: {{ produto() }}</span>
    </button>
  `,
  styles: `
    .alternar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--feira-espaco-2);
      min-width: 9.5rem;
      min-height: var(--feira-botao-principal);
      padding: 0 var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
      cursor: pointer;
    }
    .alternar--sim {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    .alternar--nao {
      color: var(--feira-neutro);
      background: var(--feira-neutro-fundo);
    }
  `,
})
export class AlternarDisponibilidade {
  readonly disponivel = input.required<boolean>();
  /** Nome do produto, para o leitor de tela saber de qual produto é o controle. */
  readonly produto = input.required<string>();
  /** Emite o novo valor (absoluto). */
  readonly alternar = output<boolean>();
}
