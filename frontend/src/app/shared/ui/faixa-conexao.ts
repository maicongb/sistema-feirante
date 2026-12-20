import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  imports: [Icone, RouterLink],
  host: { role: 'status' },
  template: `
    @if (!conexao.online()) {
      <div class="faixa faixa--offline">
        <app-icone nome="sem-sinal" /><span>{{ textoSemConexao() }}</span>
        @if (comPendencias() && aguardando() > 0) {
          <a routerLink="/pendencias">{{ aguardando() }} aguardando · Ver pendências</a>
        }
      </div>
    } @else if (enviandoFila()) {
      <div class="faixa faixa--reconectando">
        <app-icone nome="sincronizar" /><span>Conexão restabelecida. Enviando {{ acoes() }}.</span>
      </div>
    } @else if (comPendencias() && falhas() > 0) {
      <div class="faixa faixa--falha">
        <app-icone nome="exclamacao" />
        <span>{{ falhas() === 1 ? '1 ação falhou.' : falhas() + ' ações falharam.' }}</span>
        <a routerLink="/pendencias">Ver pendências</a>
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
    .faixa--falha {
      background: var(--feira-faixa-falha);
    }
    /* O anel verde padrão some sobre as faixas escuras (1,25 a 2,24:1): aqui ele fica branco (UX-003). */
    .faixa :focus-visible {
      outline-color: var(--feira-sobre-primaria);
    }
    .faixa a {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: inherit;
      font-weight: 700;
      text-decoration: underline;
    }
  `,
})
export class FaixaConexao {
  protected readonly conexao = inject(ConexaoService);
  private readonly fila = inject(FilaDeEnvio);
  /** Texto sem conexão. A vitrine e o feirante veem dados salvos; quem não guarda nada pode trocar. */
  readonly textoSemConexao = input('Sem conexão. Você vê dados salvos.');
  /** Só o layout do feirante tem fila e tela de pendências. */
  readonly comPendencias = input(false);
  protected readonly falhas = this.fila.falhas;
  protected readonly aguardando = this.fila.pendentes;
  protected readonly enviandoFila = computed(() => this.fila.enviando() && this.fila.pendentes() > 0);
  protected readonly acoes = computed(() => {
    const n = this.fila.pendentes();
    return n === 1 ? '1 ação' : `${n} ações`;
  });
}
