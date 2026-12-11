import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EstadoLancamento } from '../../core/http/api.service';
import { Icone, NomeIcone } from './icone';

type Tom = 'info' | 'sucesso' | 'erro' | 'neutro';

/** "Vencido" não é estado gravado: é o `vencido` calculado pelo servidor (RN-MEN-05). */
function visual(estado: EstadoLancamento, vencido: boolean): { texto: string; icone: NomeIcone; tom: Tom } {
  if (estado === 'PAGO') {
    return { texto: 'Pago', icone: 'confere', tom: 'sucesso' };
  }
  if (estado === 'CANCELADO') {
    return { texto: 'Cancelado', icone: 'x', tom: 'neutro' };
  }
  return vencido
    ? { texto: 'Vencido', icone: 'exclamacao', tom: 'erro' }
    : { texto: 'Em aberto', icone: 'relogio', tom: 'info' };
}

/** Situação do lançamento, sempre com texto e ícone (INV-6). */
@Component({
  selector: 'app-selo-lancamento',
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
    :host(.selo--erro) {
      color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
    :host(.selo--neutro) {
      color: var(--feira-neutro);
      background: var(--feira-neutro-fundo);
    }
  `,
})
export class SeloLancamento {
  readonly estado = input.required<EstadoLancamento>();
  readonly vencido = input(false);
  protected readonly visual = computed(() => visual(this.estado(), this.vencido()));
}
