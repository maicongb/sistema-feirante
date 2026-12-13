import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { Botao } from '../../shared/ui/botao';
import { Icone } from '../../shared/ui/icone';

/** Moldura das telas da Diretoria: título, menu (S2), "Minha conta" (F2-S1) e saída. Mesmos tokens, mais espaço a partir de 1024 px. */
@Component({
  selector: 'app-diretoria-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Icone, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="barra">
      <strong>Diretoria</strong>
      <div class="conta">
        @if (!pendente()) {
          <a appBotao variante="secundario" routerLink="/diretoria/minha-conta">Minha conta</a>
        }
        <button appBotao variante="secundario" type="button" (click)="sair()">
          <app-icone nome="sair" /> Sair
        </button>
      </div>
    </header>
    <!-- F2-S1: com a troca de senha pendente, sem menu; só "Sair" fica disponível. -->
    @if (!pendente()) {
    <nav class="menu" aria-label="Diretoria">
      <a routerLink="/diretoria/associados" routerLinkActive="ativo" ariaCurrentWhenActive="page">Associados</a>
      <a routerLink="/diretoria/setores" routerLinkActive="ativo" ariaCurrentWhenActive="page">Setores e boxes</a>
      <a routerLink="/diretoria/cobranca" routerLinkActive="ativo" ariaCurrentWhenActive="page">Cobrança</a>
      <a routerLink="/diretoria/comunicados" routerLinkActive="ativo" ariaCurrentWhenActive="page">Comunicados</a>
      <a routerLink="/diretoria/feira" routerLinkActive="ativo" ariaCurrentWhenActive="page">Dias de feira</a>
      <a routerLink="/diretoria/lugares" routerLinkActive="ativo" ariaCurrentWhenActive="page">Lugares</a>
      <a routerLink="/diretoria/categorias" routerLinkActive="ativo" ariaCurrentWhenActive="page">Categorias</a>
      <a routerLink="/diretoria/contas" routerLinkActive="ativo" ariaCurrentWhenActive="page">Contas</a>
    </nav>
    }
    <router-outlet />
  `,
  styles: `
    .barra {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-2) var(--feira-espaco-4);
      border-bottom: var(--feira-borda-controle) solid var(--feira-borda);
      font-size: var(--feira-fonte-secao);
    }
    .conta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      justify-content: flex-end;
    }
    .menu {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-2) var(--feira-espaco-4);
      border-bottom: 1px solid var(--feira-borda);
    }
    .menu a {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0 var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      color: var(--feira-texto);
      font-weight: 600;
      text-decoration: none;
    }
    .menu a.ativo {
      background: var(--feira-superficie);
      color: var(--feira-primaria);
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class DiretoriaLayout {
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  protected readonly pendente = computed(() => this.sessoes.sessao()?.deveTrocarPin === true);

  protected sair(): void {
    this.sessoes.sair();
    void this.router.navigateByUrl('/diretoria/entrar');
  }
}
