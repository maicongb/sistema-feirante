import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icone } from './icone';

/**
 * Controle de um toque (US-28): mostra o estado atual em texto e ícone e troca ao tocar.
 * Alvo de 56 px, `aria-pressed` para o leitor de tela e o nome do produto (só para o leitor) no rótulo.
 * Aqui o rótulo mostra o estado (não a ação), então `aria-pressed` fica: os dois dizem a mesma coisa e o atributo avisa que é um alternador (UX-009).
 * A dica "Toque para trocar" só aparece na tela: sem ela, o botão parece um selo de estado (UX-002).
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
      <span class="texto">
        <span class="estado">{{ disponivel() ? 'Disponível' : 'Indisponível' }}</span><span class="oculto">: {{ produto() }}</span>
        <!-- Só para quem enxerga: deixa claro que é um botão. O leitor de tela já ouve "botão" e o estado (UX-002). -->
        <span class="dica" aria-hidden="true">Toque para trocar</span>
      </span>
    </button>
  `,
  styles: `
    .alternar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--feira-espaco-1);
            min-height: var(--feira-botao-principal);
      padding: var(--feira-espaco-2);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
      cursor: pointer;
    }
    .texto {
      display: grid;
      justify-items: center;
      /* Limita a largura ao que o botão ocupava antes da dica: ela quebra em "Toque para / trocar" e o nome do produto não perde espaço. */
      max-width: 7rem;
      line-height: 1.2;
      text-align: center;
    }
    .dica {
      font-size: var(--feira-fonte-apoio);
      font-weight: 400;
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
