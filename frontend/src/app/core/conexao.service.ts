import { Injectable, OnDestroy, signal } from '@angular/core';

const SAUDE = '/api/v1/public/saude';
const INTERVALO_SEM_REDE_MS = 30_000;
/** Primeira conferência depois de uma falha: a rede costuma ter só piscado, e a fila não deve esperar 30 s por isso. */
const PRIMEIRA_CONFERENCIA_MS = 5_000;

/**
 * Estado de conexão do aparelho. Os eventos do navegador dão o primeiro sinal, mas o aparelho pode dizer
 * "online" sem rede útil (4G caindo). Por isso, sem conexão, o app confere `GET /public/saude` 5 s depois da falha e depois a cada 30 s;
 * com conexão, só confere quando uma requisição falha por rede ou tempo (seção 6.4).
 */
@Injectable({ providedIn: 'root' })
export class ConexaoService implements OnDestroy {
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  private relogio: ReturnType<typeof setInterval> | null = null;
  private primeira: ReturnType<typeof setTimeout> | null = null;
  private readonly aoFicarOnline = () => {
    this.online.set(true);
    void this.verificar();
  };
  private readonly aoFicarOffline = () => this.marcarSemRede();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.aoFicarOnline);
      window.addEventListener('offline', this.aoFicarOffline);
      if (!this.online()) {
        this.vigiar();
      }
    }
  }

  /** Uma requisição falhou por rede ou tempo: mostra a faixa e passa a conferir a saúde. */
  marcarSemRede(): void {
    this.online.set(false);
    this.vigiar();
  }

  /** Confere se a rede funciona de verdade. Devolve true quando o servidor respondeu. */
  async verificar(): Promise<boolean> {
    try {
      const r = await fetch(SAUDE, { cache: 'no-store' });
      if (r.ok) {
        this.parar();
        this.online.set(true);
        return true;
      }
    } catch {
      /* sem rede */
    }
    this.marcarSemRede();
    return false;
  }

  ngOnDestroy(): void {
    this.parar();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.aoFicarOnline);
      window.removeEventListener('offline', this.aoFicarOffline);
    }
  }

  private vigiar(): void {
    if (!this.relogio && typeof window !== 'undefined') {
      this.relogio = setInterval(() => void this.verificar(), INTERVALO_SEM_REDE_MS);
      this.primeira = setTimeout(() => void this.verificar(), PRIMEIRA_CONFERENCIA_MS);
    }
  }

  private parar(): void {
    if (this.primeira) {
      clearTimeout(this.primeira);
      this.primeira = null;
    }
    if (this.relogio) {
      clearInterval(this.relogio);
      this.relogio = null;
    }
  }
}
