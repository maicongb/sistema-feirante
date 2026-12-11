import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ConexaoService } from '../../core/conexao.service';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { Icone } from './icone';

/**
 * Faixa de conexão (tokens 7.2): fica no topo, acompanha a rolagem sem cobrir botões e é lida como aviso.
 * Sem conexão, avisa que os dados vêm do aparelho. Ao voltar, conta as ações da fila que estão sendo enviadas.
 */
@Component({
  selector: 'app-faixa-conexao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { role: 'status' },
  template: `
    @if (!conexao.online()) {
      <div class="faixa faixa--offline">
        <app-icone nome="sem-sinal" /><span>{{ textoSemConexao() }}</span>
      </div>
    } @else if (enviandoFila()) {
      <div class="faixa faixa--reconectando">
        <app-icone nome="sincronizar" /><span>Conexão restabelecida. Enviando {{ acoes() }}.</span>
      </div>
    }
  `,
  styles: `
    :host {
      position: sticky;
      top: 0;
      z-index: 5;
      display: block;
    }
    .faixa {
      display: flex;
      align-items: center;
      gap: var(--feira-espaco-3);
      min-height: var(--feira-alvo);
      padding: var(--feira-espaco-2) var(--feira-espaco-4);
      color: var(--feira-sobre-primaria);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    .faixa--offline {
      background: var(--feira-faixa-offline);
    }
    .faixa--reconectando {
      background: var(--feira-faixa-reconectando);
    }
  `,
})
export class FaixaConexao {
  protected readonly conexao = inject(ConexaoService);
  private readonly fila = inject(FilaDeEnvio);
  /** Texto sem conexão. A vitrine e o feirante veem dados salvos; quem não guarda nada pode trocar. */
  readonly textoSemConexao = input('Sem conexão. Você vê dados salvos.');
  protected readonly enviandoFila = computed(() => this.fila.enviando() && this.fila.pendentes() > 0);
  protected readonly acoes = computed(() => {
    const n = this.fila.pendentes();
    return n === 1 ? '1 ação' : `${n} ações`;
  });
}
