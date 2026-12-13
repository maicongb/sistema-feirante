import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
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
  imports: [FaixaCobranca, FaixaComunicados, FaixaConexao, Icone, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="toldo" aria-hidden="true"></div>
    <app-faixa-conexao [comPendencias]="true" />
    <app-faixa-cobranca />
    <app-faixa-comunicados />
    <div class="moldura__miolo">
      <router-outlet />
    </div>
    <nav class="barra" aria-label="Feirante">
      <a routerLink="/reservas" routerLinkActive="ativo" ariaCurrentWhenActive="page"><app-icone nome="cesta" />Reservas</a>
      <a routerLink="/produtos" routerLinkActive="ativo" ariaCurrentWhenActive="page"><app-icone nome="produto" />Produtos</a>
      <!-- "Banca" na barra para caber com ícone em 360 px; a tela continua se chamando "Minha banca". -->
      <a routerLink="/minha-banca" routerLinkActive="ativo" ariaCurrentWhenActive="page"><app-icone nome="banca" />Banca</a>
      <a routerLink="/carteirinha" routerLinkActive="ativo" ariaCurrentWhenActive="page"><app-icone nome="carteirinha" />Carteirinha</a>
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
      border-top: 1px solid var(--feira-superficie-borda);
      background: var(--feira-fundo);
    }
    .barra a {
      display: flex;
      flex-direction: column;
      gap: 2px;
      align-items: center;
      justify-content: center;
      /* 56 px com ícone e rótulo: a carteirinha com foto e dois boxes ainda cabe em 360x640 sem rolar. */
      min-height: var(--feira-botao-principal);
      padding: 0 var(--feira-espaco-1);
      color: var(--feira-texto-2);
      font-size: var(--feira-fonte-apoio);
      overflow-wrap: anywhere;
      font-weight: 600;
      text-align: center;
      text-decoration: none;
    }
    .barra app-icone {
      font-size: 1.25rem;
    }
    /* Aba atual: verde, mais forte e com a marca amarela em cima, além do aria-current; nunca só pela cor. */
    .barra a.ativo {
      background: var(--feira-pagina);
      box-shadow: inset 0 5px 0 var(--feira-destaque);
      color: var(--feira-primaria);
      font-weight: 800;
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
