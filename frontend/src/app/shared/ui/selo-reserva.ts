import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EstadoReserva } from '../../core/http/api.service';
import { Icone, NomeIcone } from './icone';

type Tom = 'info' | 'sucesso' | 'erro' | 'neutro';

const VISUAIS: Record<EstadoReserva, { texto: string; icone: NomeIcone; tom: Tom }> = {
  PENDENTE: { texto: 'Aguardando resposta', icone: 'relogio', tom: 'info' },
  CONFIRMADA: { texto: 'Confirmada', icone: 'confere', tom: 'sucesso' },
  RECUSADA: { texto: 'Recusada', icone: 'x', tom: 'erro' },
  EXPIRADA: { texto: 'Expirada', icone: 'relogio', tom: 'neutro' },
  CONCLUIDA: { texto: 'Retirada', icone: 'confere', tom: 'sucesso' },
  ENCERRADA: { texto: 'Encerrada', icone: 'x', tom: 'neutro' },
};

/** Estado da reserva, sempre com texto e ícone (INV-6). */
@Component({
  selector: 'app-selo-reserva',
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
export class SeloReserva {
  readonly estado = input.required<EstadoReserva>();
  protected readonly visual = computed(() => VISUAIS[this.estado()]);
}
