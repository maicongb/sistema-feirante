import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';

/**
 * Moldura das telas do feirante (S3): faixa de conexão no topo e barra inferior ao alcance do polegar
 * (RNF-USA-02). Ao abrir, retoma a fila de envio do feirante que entrou.
 */
@Component({
  selector: 'app-feirante-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaixaConexao, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <app-faixa-conexao />
    <div class="moldura__miolo">
      <router-outlet />
    </div>
    <nav class="barra" aria-label="Feirante">
      <a routerLink="/reservas" routerLinkActive="ativo" ariaCurrentWhenActive="page">Reservas</a>
      <a routerLink="/produtos" routerLinkActive="ativo" ariaCurrentWhenActive="page">Produtos</a>
      <a routerLink="/minha-banca" routerLinkActive="ativo" ariaCurrentWhenActive="page">Minha banca</a>
      <a routerLink="/carteirinha" routerLinkActive="ativo" ariaCurrentWhenActive="page">Carteirinha</a>
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
    }
    .barra {
      position: sticky;
      bottom: 0;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      border-top: var(--feira-borda-controle) solid var(--feira-borda);
      background: var(--feira-fundo);
    }
    .barra a {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: var(--feira-botao-principal);
      padding: 0 var(--feira-espaco-1);
      color: var(--feira-texto);
      font-size: var(--feira-fonte-apoio);
      overflow-wrap: anywhere;
      font-weight: 600;
      text-align: center;
      text-decoration: none;
    }
    .barra a.ativo {
      background: var(--feira-superficie);
      color: var(--feira-primaria);
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class FeiranteLayout {
  constructor() {
    const associadoId = inject(SessaoService).associadoId();
    if (associadoId !== null) {
      void inject(FilaDeEnvio).iniciar(associadoId);
    }
  }
}
