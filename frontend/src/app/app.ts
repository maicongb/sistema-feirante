import { ChangeDetectionStrategy, Component, ViewContainerRef, effect, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaService } from './core/pwa/pwa.service';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  template: `<ng-container #avisos /><router-outlet />`,
})
export class App {
  private readonly pwa = inject(PwaService);
  private readonly avisos = viewChild('avisos', { read: ViewContainerRef });
  private carregada = false;

  constructor() {
    // A interface dos avisos (instalar, versão nova) só é carregada quando há o que avisar: fora disso,
    // não pesa no JS inicial (RNF-PWA-04).
    effect(() => {
      const lugar = this.avisos();
      if (lugar && this.pwa.temAviso() && !this.carregada) {
        this.carregada = true;
        void import('./shared/ui/faixa-pwa').then((m) => lugar.createComponent(m.FaixaPwa));
      }
    });
  }
}
