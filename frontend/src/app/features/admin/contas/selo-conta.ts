import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icone, NomeIcone } from '../../../shared/ui/icone';

export type TipoSeloConta = 'ativa' | 'desativada' | 'troca' | 'voce';

type Tom = 'info' | 'sucesso' | 'alerta' | 'neutro';

const VISUAL: Record<TipoSeloConta, { texto: string; icone: NomeIcone; tom: Tom }> = {
  ativa: { texto: 'Ativa', icone: 'confere', tom: 'sucesso' },
  desativada: { texto: 'Desativada', icone: 'x', tom: 'neutro' },
  troca: { texto: 'Troca de senha pendente', icone: 'relogio', tom: 'alerta' },
  voce: { texto: 'Você', icone: 'info', tom: 'info' },
};

/** Selos das contas da Diretoria (T-A12). Sempre texto e ícone, nunca só cor (INV-6). */
@Component({
  selector: 'app-selo-conta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '[class]': '"selo selo--" + visual().tom' },
  template: `<app-icone [nome]="visual().icone" /><span>{{ visual().texto }}</span>`,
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
    :host(.selo--info) {
      color: var(--feira-info);
      background: var(--feira-info-fundo);
    }
    :host(.selo--sucesso) {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    :host(.selo--alerta) {
      color: var(--feira-alerta);
      background: var(--feira-alerta-fundo);
    }
    :host(.selo--neutro) {
      color: var(--feira-neutro);
      background: var(--feira-neutro-fundo);
    }
  `,
})
export class SeloConta {
  readonly tipo = input.required<TipoSeloConta>();
  protected readonly visual = computed(() => VISUAL[this.tipo()]);
}
