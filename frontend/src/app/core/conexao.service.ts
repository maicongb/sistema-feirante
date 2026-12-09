import { Injectable, signal } from '@angular/core';

/** Estado de conexão do aparelho, pelos eventos do navegador. */
@Injectable({ providedIn: 'root' })
export class ConexaoService {
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.online.set(true));
      window.addEventListener('offline', () => this.online.set(false));
    }
  }
}
