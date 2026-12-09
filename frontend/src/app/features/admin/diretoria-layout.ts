import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { Botao } from '../../shared/ui/botao';
import { Icone } from '../../shared/ui/icone';

/** Moldura das telas da Diretoria: título e saída. Mesmos tokens, mais espaço a partir de 1024 px. */
@Component({
  selector: 'app-diretoria-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Icone, RouterOutlet],
  template: `
    <header class="barra">
      <strong>Diretoria</strong>
      <button appBotao variante="secundario" type="button" (click)="sair()">
        <app-icone nome="sair" /> Sair
      </button>
    </header>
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
  `,
})
export class DiretoriaLayout {
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);

  protected sair(): void {
    this.sessoes.sair();
    void this.router.navigateByUrl('/diretoria/entrar');
  }
}
