import { Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

/**
 * Ao trocar de tela, leva o foco ao título (h1) da nova tela. Sem isso o foco volta ao início do
 * documento e o leitor de tela não percebe que a página mudou (WCAG 2.4.3, 4.1.3).
 * Não age na primeira carga, nem quando só muda a query ou o fragmento da mesma tela (filtros, âncoras).
 */
@Injectable({ providedIn: 'root' })
export class FocoNaRota {
  private readonly router = inject(Router);
  private caminhoAnterior: string | null = null;

  iniciar(): void {
    this.router.events.subscribe((evento) => {
      if (!(evento instanceof NavigationEnd)) {
        return;
      }
      const caminho = evento.urlAfterRedirects.split(/[?#]/)[0];
      const trocou = this.caminhoAnterior !== null && caminho !== this.caminhoAnterior;
      this.caminhoAnterior = caminho;
      if (trocou) {
        // Espera a tela nova desenhar o título.
        setTimeout(() => this.focarTitulo());
      }
    });
  }

  private focarTitulo(): void {
    const titulo = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('h1');
    if (!titulo) {
      return;
    }
    if (!titulo.hasAttribute('tabindex')) {
      titulo.setAttribute('tabindex', '-1');
    }
    titulo.focus();
  }
}
