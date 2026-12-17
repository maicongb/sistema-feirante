import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_SOM_DE_AVISO, SomDeAviso } from './som-de-aviso';

/** Contexto de áudio falso: conta quantos tons foram criados. */
class AudioFalso {
  static criados = 0;
  static retomados = 0;
  state = 'suspended';
  currentTime = 0;
  destination = {};
  tons = 0;
  resume() {
    AudioFalso.retomados++;
    this.state = 'running';
    return Promise.resolve();
  }
  createOscillator() {
    this.tons++;
    AudioFalso.criados++;
    const o = {
      type: '',
      frequency: { value: 0 },
      connect: () => ({ connect: () => undefined }),
      start: () => undefined,
      stop: () => undefined,
    };
    return o;
  }
  createGain() {
    return {
      gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
      connect: (x: unknown) => x,
    };
  }
}

describe('SomDeAviso', () => {
  let vibrar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    AudioFalso.criados = 0;
    AudioFalso.retomados = 0;
    vi.stubGlobal('AudioContext', AudioFalso);
    vibrar = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrar, configurable: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  const criar = () => TestBed.inject(SomDeAviso);

  it('vem ligado e, antes de qualquer toque na tela, só vibra: o navegador não deixaria soar', () => {
    const som = criar();
    expect(som.ligado()).toBe(true);
    som.tocar();
    expect(vibrar).toHaveBeenCalledWith([200, 100, 200]);
    expect(AudioFalso.criados).toBe(0);
  });

  it('depois de preparar (um toque), vibra e toca dois tons', () => {
    const som = criar();
    som.preparar();
    som.preparar();
    expect(AudioFalso.retomados).toBe(2);
    som.tocar();
    expect(vibrar).toHaveBeenCalledTimes(1);
    expect(AudioFalso.criados).toBe(2);
  });

  it('desligado não vibra nem toca', () => {
    const som = criar();
    som.preparar();
    som.alternar();
    vibrar.mockClear();
    AudioFalso.criados = 0;
    som.tocar();
    expect(vibrar).not.toHaveBeenCalled();
    expect(AudioFalso.criados).toBe(0);
  });

  it('a escolha fica guardada no aparelho; ligar de novo toca um exemplo', () => {
    const som = criar();
    som.alternar();
    expect(som.ligado()).toBe(false);
    expect(localStorage.getItem(CHAVE_SOM_DE_AVISO)).toBe('desligado');

    vibrar.mockClear();
    som.alternar();
    expect(som.ligado()).toBe(true);
    expect(localStorage.getItem(CHAVE_SOM_DE_AVISO)).toBeNull();
    expect(vibrar).toHaveBeenCalledTimes(1);
    expect(AudioFalso.criados).toBe(2);
  });

  it('sem suporte a áudio ou a vibração, nada quebra', () => {
    vi.stubGlobal('AudioContext', undefined);
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    const som = criar();
    expect(() => {
      som.preparar();
      som.tocar();
    }).not.toThrow();
  });
});
