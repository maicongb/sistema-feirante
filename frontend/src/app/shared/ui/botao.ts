import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type VarianteBotao = 'principal' | 'secundario' | 'perigo';

/**
 * Botão principal (56 px, largura total), secundário e perigo (48 px ou mais).
 * Em carregamento mostra o texto de espera e bloqueia novo toque.
 */
@Component({
  selector: 'button[appBotao], a[appBotao]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: {
    '[class]': 'classe()',
    '[attr.disabled]': 'carregando() ? "" : null',
    '[attr.aria-busy]': 'carregando() ? "true" : null',
  },
  template: `
    <ng-template #conteudo><ng-content /></ng-template>
    @if (carregando()) {
      {{ textoCarregando() }}
    } @else {
      <ng-container [ngTemplateOutlet]="conteudo" />
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--feira-espaco-2);
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-5);
      border: var(--feira-borda-controle) solid transparent;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-acao);
      font-weight: 600;
      line-height: 1.2;
      text-align: center;
      text-decoration: none;
      cursor: pointer;
    }
    :host(.botao--principal) {
      width: 100%;
      min-height: var(--feira-botao-principal);
      background: var(--feira-primaria);
      border-color: var(--feira-primaria);
      color: var(--feira-sobre-primaria);
    }
    :host(.botao--secundario) {
      background: var(--feira-fundo);
      border-color: var(--feira-primaria);
      color: var(--feira-primaria);
    }
    :host(.botao--perigo) {
      background: var(--feira-perigo);
      border-color: var(--feira-perigo);
      color: var(--feira-sobre-primaria);
    }
    :host([disabled]) {
      cursor: not-allowed;
      opacity: 0.85;
    }
  `,
})
export class Botao {
  readonly variante = input<VarianteBotao>('secundario');
  readonly carregando = input(false);
  readonly textoCarregando = input('Aguarde...');
  protected readonly classe = computed(() => `botao--${this.variante()}`);
}
