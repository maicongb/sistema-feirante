import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { PwaService } from '../../core/pwa/pwa.service';
import { Botao } from './botao';
import { FaixaAviso } from './faixa-aviso';

/**
 * Avisos do PWA no topo do app: versão nova (em qualquer tela) e convite para instalar (fora da Carteirinha,
 * que a pessoa mostra a outra pessoa e não deve ter nada atravessado). Os dois são dispensáveis e ocupam pouco.
 */
@Component({
  selector: 'app-faixa-pwa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso],
  template: `
    @if (pwa.versaoNova()) {
      <app-faixa-aviso variante="info">
        Há uma versão nova do app.
        <button appBotao variante="secundario" type="button" (click)="pwa.atualizar()">Atualizar</button>
      </app-faixa-aviso>
    }
    @if (mostrarConvite()) {
      <app-faixa-aviso variante="info">
        Instale o app para abrir direto da tela inicial.
        <button appBotao variante="secundario" type="button" (click)="pwa.instalar()">Instalar</button>
        <button appBotao variante="secundario" type="button" (click)="pwa.dispensarConvite()">Agora não</button>
      </app-faixa-aviso>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    :host:empty {
      display: none;
    }
  `,
})
export class FaixaPwa {
  protected readonly pwa = inject(PwaService);
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);

  protected readonly mostrarConvite = computed(() => this.pwa.podeInstalar() && !this.url().startsWith('/carteirinha'));

  constructor() {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.url.set(e.urlAfterRedirects);
      }
    });
  }
}
