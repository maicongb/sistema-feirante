import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { ComunicadosFeirante } from './comunicados/comunicados-feirante';
import { FaixaComunicados } from './comunicados/faixa-comunicados';
import { CobrancaFeirante } from './mensalidades/cobranca-feirante';
import { FaixaCobranca } from './mensalidades/faixa-cobranca';

/**
 * Moldura das telas do feirante (S3): faixa de conexão no topo e barra inferior ao alcance do polegar
 * (RNF-USA-02). Ao abrir, retoma a fila de envio do feirante que entrou e busca a situação de cobrança para a
 * faixa de alerta (S7) e os comunicados para a faixa de novos (S8); cobrança e comunicados não ganham aba, porque
 * cinco itens de 16 px não cabem em 360 px.
 */
@Component({
  selector: 'app-feirante-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaixaCobranca, FaixaComunicados, FaixaConexao, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <app-faixa-conexao [comPendencias]="true" />
    <app-faixa-cobranca />
    <app-faixa-comunicados />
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
      void inject(CobrancaFeirante).carregar();
      void inject(ComunicadosFeirante).carregar();
    }
  }
}
