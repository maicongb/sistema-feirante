import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icone, NomeIcone } from './icone';

export type VarianteFaixa = 'info' | 'sucesso' | 'alerta' | 'erro' | 'offline';

const ICONES: Record<VarianteFaixa, NomeIcone> = {
  info: 'info',
  sucesso: 'confere',
  alerta: 'exclamacao',
  erro: 'x',
  offline: 'sem-sinal',
};

/** Faixa de aviso com ícone e texto, altura mínima de 48 px, lida por leitor de tela. */
@Component({
  selector: 'app-faixa-aviso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: {
    '[class]': '"faixa faixa--" + variante()',
    '[attr.role]': 'variante() === "erro" ? "alert" : "status"',
  },
  template: `<app-icone [nome]="icone()" /><span><ng-content /></span>`,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--feira-espaco-3);
      min-height: var(--feira-alvo);
      padding: var(--feira-espaco-2) var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    :host(.faixa--info) {
      color: var(--feira-info);
      background: var(--feira-info-fundo);
    }
    :host(.faixa--sucesso) {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    :host(.faixa--alerta) {
      color: var(--feira-alerta);
      background: var(--feira-alerta-fundo);
    }
    :host(.faixa--erro) {
      color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
    :host(.faixa--offline) {
      color: var(--feira-sobre-primaria);
      background: var(--feira-faixa-offline);
      border-color: var(--feira-faixa-offline);
    }
  `,
})
export class FaixaAviso {
  readonly variante = input<VarianteFaixa>('info');
  protected readonly icone = computed(() => ICONES[this.variante()]);
}
