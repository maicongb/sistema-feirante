import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SeloDaFila } from '../../core/offline/fila-de-envio';
import { Icone, NomeIcone } from './icone';

const VISUAIS: Record<SeloDaFila, { texto: string; icone: NomeIcone }> = {
  pendente: { texto: 'Pendente de envio', icone: 'relogio' },
  enviado: { texto: 'Enviado', icone: 'confere' },
  falhou: { texto: 'Falhou', icone: 'exclamacao' },
};

/** Estado da ação na fila (tokens 7.4). Nunca "Salvo" antes do servidor. Lido como aviso de estado. */
@Component({
  selector: 'app-selo-fila',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { '[class]': '"fila fila--" + estado()', role: 'status' },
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
    }
    :host(.fila--pendente) {
      color: var(--feira-info);
      background: var(--feira-info-fundo);
    }
    :host(.fila--enviado) {
      color: var(--feira-sucesso);
      background: var(--feira-sucesso-fundo);
    }
    :host(.fila--falhou) {
      color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
  `,
})
export class SeloFila {
  readonly estado = input.required<SeloDaFila>();
  protected readonly visual = computed(() => VISUAIS[this.estado()]);
}
