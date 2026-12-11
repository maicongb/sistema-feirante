import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SituacaoCobranca } from '../../../core/http/api.service';
import { FaixaAviso, VarianteFaixa } from '../../../shared/ui/faixa-aviso';
import { CobrancaFeirante } from './cobranca-feirante';

interface Aviso {
  variante: VarianteFaixa;
  texto: string;
}

/** O alerta de cobrança que acompanha o feirante em todas as telas (S7, US-17). Em dia, não aparece. */
export function avisoDeCobranca(s: SituacaoCobranca | null): Aviso | null {
  if (!s) {
    return null;
  }
  if (s.status === 'suspenso') {
    return { variante: 'erro', texto: 'Sua conta está suspensa. Só a Diretoria pode reativar. Fale com ela.' };
  }
  if (s.status !== 'inadimplente') {
    return null;
  }
  if (!s.visivelNaVitrine) {
    return { variante: 'erro', texto: 'Sua banca está oculta e não recebe reservas até você regularizar.' };
  }
  const dias = s.diasToleranciaRestantes ?? 0;
  const prazo =
    dias === 0 ? 'Hoje é o último dia.' : `Sua banca continua na vitrine por mais ${dias} ${dias === 1 ? 'dia' : 'dias'}.`;
  return { variante: 'alerta', texto: `Você tem mensalidade vencida. ${prazo}` };
}

@Component({
  selector: 'app-faixa-cobranca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaixaAviso, RouterLink],
  template: `
    @if (aviso(); as a) {
      <app-faixa-aviso [variante]="a.variante">
        {{ a.texto }}
        <a class="ver" routerLink="/mensalidades">Ver mensalidades</a>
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
export class FaixaCobranca {
  private readonly cobranca = inject(CobrancaFeirante);
  protected readonly aviso = computed(() => avisoDeCobranca(this.cobranca.situacao()));
}
