import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icone, NomeIcone } from './icone';

export type TipoSeloComunicado = 'novo' | 'interno' | 'publico' | 'vigente' | 'vencido' | 'retirado';

type Tom = 'info' | 'sucesso' | 'alerta' | 'neutro';

const VISUAL: Record<TipoSeloComunicado, { texto: string; icone: NomeIcone; tom: Tom }> = {
  novo: { texto: 'NOVO', icone: 'info', tom: 'info' },
  interno: { texto: 'SÓ ASSOCIADOS', icone: 'olho-fechado', tom: 'neutro' },
  publico: { texto: 'PÚBLICO', icone: 'olho', tom: 'neutro' },
  vigente: { texto: 'VIGENTE', icone: 'confere', tom: 'sucesso' },
  vencido: { texto: 'VENCIDO', icone: 'relogio', tom: 'alerta' },
  retirado: { texto: 'RETIRADO', icone: 'x', tom: 'neutro' },
};

/** Selos dos comunicados: novo, público e situação. Sempre texto e ícone, nunca só cor (INV-6). */
@Component({
  selector: 'app-selo-comunicado',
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
export class SeloComunicado {
  readonly tipo = input.required<TipoSeloComunicado>();
  protected readonly visual = computed(() => VISUAL[this.tipo()]);
}
