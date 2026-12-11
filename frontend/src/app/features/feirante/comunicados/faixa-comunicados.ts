import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { ComunicadosFeirante } from './comunicados-feirante';

/** "Você tem N comunicados novos." (S8, US-21). Some quando não há não lidos; vale também para o suspenso. */
export function textoDeNovos(n: number): string {
  return n === 1 ? 'Você tem 1 comunicado novo.' : `Você tem ${n} comunicados novos.`;
}

@Component({
  selector: 'app-faixa-comunicados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaixaAviso, RouterLink],
  template: `
    @if (!comunicados.semFaixa() && comunicados.novos(); as n) {
      <app-faixa-aviso variante="info">
        {{ texto(n) }}
        <a class="ver" routerLink="/comunicados">Ler comunicados</a>
      </app-faixa-aviso>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .ver {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: inherit;
      font-weight: 700;
      text-decoration: underline;
    }
  `,
})
export class FaixaComunicados {
  protected readonly comunicados = inject(ComunicadosFeirante);
  protected readonly texto = textoDeNovos;
}
