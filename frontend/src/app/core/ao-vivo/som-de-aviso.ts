import { Injectable, signal } from '@angular/core';

/** Preferência do aparelho (não é dado pessoal): sobrevive ao "Sair". Ausente quer dizer ligado. */
export const CHAVE_SOM_DE_AVISO = 'feira.som.reserva';

/**
 * Som curto e vibração quando chega reserva nova com o app aberto. O bipe sai de um oscilador (sem arquivo de som, para
 * não pesar). O navegador só libera áudio depois de um toque da pessoa, então `preparar()` roda no primeiro toque na
 * tela de reservas. A vibração só existe no Android. Com o app fechado quem avisa é a notificação (AvisoNoCelular).
 */
@Injectable({ providedIn: 'root' })
export class SomDeAviso {
  readonly ligado = signal(lerPreferencia());
  private contexto: AudioContext | null = null;

  /** Chamar dentro de um toque: cria e acorda o áudio, que o navegador mantém bloqueado até um gesto. */
  preparar(): void {
    if (!this.contexto && typeof AudioContext !== 'undefined') {
      try {
        this.contexto = new AudioContext();
      } catch {
        this.contexto = null;
      }
    }
    void this.contexto?.resume().catch(() => undefined);
  }

  /** O toque que liga também toca um exemplo, para a pessoa ouvir como é. */
  alternar(): void {
    const novo = !this.ligado();
    this.ligado.set(novo);
    try {
      if (novo) {
        localStorage.removeItem(CHAVE_SOM_DE_AVISO);
      } else {
        localStorage.setItem(CHAVE_SOM_DE_AVISO, 'desligado');
      }
    } catch {
      /* sem armazenamento: vale até recarregar */
    }
    if (novo) {
      this.preparar();
      this.tocar();
    }
  }

  tocar(): void {
    if (!this.ligado()) {
      return;
    }
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      /* o navegador pode recusar a vibração sem um toque anterior */
    }
    const ctx = this.contexto;
    if (!ctx || ctx.state === 'closed') {
      return; // ninguém tocou na tela ainda: o navegador não deixaria soar
    }
    // Dois tons curtos, subindo.
    this.tom(ctx, 660, 0, 0.14);
    this.tom(ctx, 880, 0.18, 0.14);
  }

  private tom(ctx: AudioContext, frequencia: number, atraso: number, duracao: number): void {
    try {
      const inicio = ctx.currentTime + atraso;
      const oscilador = ctx.createOscillator();
      const ganho = ctx.createGain();
      oscilador.type = 'sine';
      oscilador.frequency.value = frequencia;
      ganho.gain.setValueAtTime(0.0001, inicio);
      ganho.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
      oscilador.connect(ganho).connect(ctx.destination);
      oscilador.start(inicio);
      oscilador.stop(inicio + duracao + 0.02);
    } catch {
      /* áudio indisponível: a faixa na tela continua avisando */
    }
  }
}

function lerPreferencia(): boolean {
  try {
    return localStorage.getItem(CHAVE_SOM_DE_AVISO) !== 'desligado';
  } catch {
    return true;
  }
}
