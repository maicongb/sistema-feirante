import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StatusAssociado } from '../../core/http/api.service';
import { Icone, NomeIcone } from './icone';

interface Visual {
  texto: string;
  icone: NomeIcone;
  variante: 'sucesso' | 'alerta' | 'erro';
}

const VISUAIS: Record<StatusAssociado, Visual> = {
  ativo: { texto: 'ATIVO', icone: 'confere', variante: 'sucesso' },
  inadimplente: { texto: 'INADIMPLENTE', icone: 'exclamacao', variante: 'alerta' },
  suspenso: { texto: 'SUSPENSO', icone: 'x', variante: 'erro' },
};

/** Status do associado (RN-STA): ícone + texto em caixa alta + borda de 2 px. Nunca só cor (INV-6). */
@Component({
  selector: 'app-badge-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '[class]': '"badge badge--" + visual().variante', '[attr.data-status]': 'status()' },
  template: `<app-icone [nome]="visual().icone" /><span>{{ visual().texto }}</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-2);
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      font-size: var(--feira-fonte-corpo);
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    :host(.badge--sucesso) {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    :host(.badge--alerta) {
      color: var(--feira-alerta);
      background: var(--feira-alerta-fundo);
    }
    :host(.badge--erro) {
      color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
  `,
})
export class BadgeStatus {
  readonly status = input.required<StatusAssociado>();
  protected readonly visual = computed(() => VISUAIS[this.status()]);
}
