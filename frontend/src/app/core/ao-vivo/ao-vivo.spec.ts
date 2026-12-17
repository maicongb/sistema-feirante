import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';
import { AoVivo, CanalAberto, ESPERA_INICIAL_MS, lerBlocos } from './ao-vivo';

describe('lerBlocos', () => {
  it('lê um evento com nome e dados', () => {
    const r = lerBlocos('event:reserva-mudou\ndata:{}\n\n');
    expect(r.eventos).toEqual([{ evento: 'reserva-mudou', dados: '{}' }]);
    expect(r.resto).toBe('');
  });

  it('guarda o pedaço incompleto para juntar com o próximo', () => {
    const primeiro = lerBlocos('event:reserva-mudou\nda');
    expect(primeiro.eventos).toEqual([]);
    const segundo = lerBlocos(primeiro.resto + 'ta:{}\n\nevent:aberto\ndata:{}\n\n');
    expect(segundo.eventos.map((e) => e.evento)).toEqual(['reserva-mudou', 'aberto']);
  });

  it('ignora o batimento (comentário) e aceita CRLF', () => {
    const r = lerBlocos(':ping\n\nevent:vitrine-mudou\r\ndata:{"bancaId":7}\r\n\r\n');
    expect(r.eventos).toEqual([{ evento: 'vitrine-mudou', dados: '{"bancaId":7}' }]);
  });
});

/** Um canal falso: o teste empurra blocos de texto e fecha quando quiser. */
class CanalFalso {
  readonly urls: string[] = [];
  readonly cabecalhos: Record<string, string>[] = [];
  private controladores: ReadableStreamDefaultController<Uint8Array>[] = [];
  private codificador = new TextEncoder();
  status = 200;
  falhar = false;

  fetch = vi.fn(async (url: string, init: RequestInit) => {
    this.urls.push(url);
    this.cabecalhos.push((init.headers ?? {}) as Record<string, string>);
    if (this.falhar) {
      throw new TypeError('rede');
    }
    if (this.status !== 200) {
      return new Response(null, { status: this.status });
    }
    const corpo = new ReadableStream<Uint8Array>({
      start: (c) => {
        this.controladores.push(c);
        init.signal?.addEventListener('abort', () => {
          try {
            c.close();
          } catch {
            /* já fechado */
          }
        });
      },
    });
    return new Response(corpo, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  });

  enviar(bloco: string): void {
    this.controladores.at(-1)?.enqueue(this.codificador.encode(bloco));
  }

  servidorFecha(): void {
    try {
      this.controladores.at(-1)?.close();
    } catch {
      /* o cliente já fechou o canal */
    }
  }
}

async function folga(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
  }
}

describe('AoVivo (canal SSE)', () => {
  let canal: CanalFalso;
  let aberto: CanalAberto | null;
  let buscas: ReturnType<typeof vi.fn<() => void>>;
  let aoVivo: AoVivo;
  let visibilidade: 'visible' | 'hidden';

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    canal = new CanalFalso();
    vi.stubGlobal('fetch', canal.fetch);
    visibilidade = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibilidade);
    buscas = vi.fn<() => void>();
    aberto = null;
    TestBed.configureTestingModule({});
    aoVivo = TestBed.inject(AoVivo);
  });

  afterEach(() => {
    aberto?.fechar();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const abrir = (extra: object = {}) =>
    (aberto = aoVivo.abrir({
      url: '/api/v1/public/vitrine/eventos',
      comToken: false,
      aoBuscar: buscas,
      consultaMs: 10_000,
      ...extra,
    }));

  it('busca ao conectar (recupera o que passou) e a cada aviso, ignorando o "aberto" e o batimento', async () => {
    abrir();
    await folga();
    expect(buscas).toHaveBeenCalledTimes(1);

    canal.enviar('event:aberto\ndata:{}\n\n');
    canal.enviar(':ping\n\n');
    await folga();
    expect(buscas).toHaveBeenCalledTimes(1);

    canal.enviar('event:reserva-mudou\ndata:{}\n\n');
    await folga();
    expect(buscas).toHaveBeenCalledTimes(2);
  });

  it('o canal público não manda token; o do feirante manda', async () => {
    abrir();
    await folga();
    expect(canal.cabecalhos[0]['Authorization']).toBeUndefined();
    aberto?.fechar();

    TestBed.inject(SessaoService).entrar({
      accessToken: 'token-do-feirante',
      expiraEm: new Date(Date.now() + 1e7).toISOString(),
      perfil: 'FEIRANTE',
      deveTrocarPin: false,
    });
    abrir({ url: '/api/v1/feirante/reservas/eventos', comToken: true });
    await folga();
    expect(canal.cabecalhos.at(-1)?.['Authorization']).toBe('Bearer token-do-feirante');
  });

  it('só busca nos avisos que a tela aceita (a banca aberta, não as outras)', async () => {
    abrir({ deveBuscar: (_e: string, d: { bancaId?: number } | null) => d?.bancaId === 7 });
    await folga();
    buscas.mockClear();

    canal.enviar('event:vitrine-mudou\ndata:{"bancaId":8}\n\n');
    await folga();
    expect(buscas).not.toHaveBeenCalled();

    canal.enviar('event:vitrine-mudou\ndata:{"bancaId":7}\n\n');
    await folga();
    expect(buscas).toHaveBeenCalledTimes(1);
  });

  it('abrirVitrine: aviso sem bancaId (feira, dias, box) busca em toda tela; com bancaId, só na banca aberta', async () => {
    aberto = aoVivo.abrirVitrine(buscas, (bancaId) => bancaId === 7);
    await folga();
    await vi.advanceTimersByTimeAsync(1_600);
    buscas.mockClear();

    canal.enviar('event:vitrine-mudou\ndata:{}\n\n');
    await folga();
    await vi.advanceTimersByTimeAsync(1_600); // atraso aleatório da vitrine
    expect(buscas).toHaveBeenCalledTimes(1);

    canal.enviar('event:vitrine-mudou\ndata:{"bancaId":8}\n\n');
    await folga();
    await vi.advanceTimersByTimeAsync(1_600); // atraso aleatório da vitrine
    expect(buscas).toHaveBeenCalledTimes(1);

    canal.enviar('event:vitrine-mudou\ndata:{"bancaId":7}\n\n');
    await folga();
    await vi.advanceTimersByTimeAsync(1_600); // atraso aleatório da vitrine
    expect(buscas).toHaveBeenCalledTimes(2);
  });

  it('o servidor fecha o canal de propósito: reabre e busca de novo', async () => {
    abrir();
    await folga();
    canal.servidorFecha();
    await folga();
    await vi.advanceTimersByTimeAsync(1_000);
    await folga();
    expect(canal.fetch).toHaveBeenCalledTimes(2);
    expect(buscas).toHaveBeenCalledTimes(2);
  });

  it('sem conseguir conectar, consulta de tempos em tempos e reconecta com espera crescente', async () => {
    canal.falhar = true;
    abrir();
    await folga();
    expect(canal.fetch).toHaveBeenCalledTimes(1);

    // A consulta de segurança segura a tela atualizada enquanto o canal está fora do ar.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(buscas).toHaveBeenCalledTimes(1);

    // Reconexões: a espera cresce, então em 30 s não houve mais de poucas tentativas.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(canal.fetch.mock.calls.length).toBeGreaterThan(2);
    expect(canal.fetch.mock.calls.length).toBeLessThan(8);

    // Voltou: conecta, para a consulta e busca uma vez para recuperar.
    canal.falhar = false;
    await vi.advanceTimersByTimeAsync(40_000);
    await folga();
    const antes = buscas.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(buscas.mock.calls.length).toBe(antes);
  });

  it('aba oculta fecha o canal; ao voltar, reabre e busca', async () => {
    abrir();
    await folga();
    expect(canal.fetch).toHaveBeenCalledTimes(1);

    visibilidade = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    await folga();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(canal.fetch).toHaveBeenCalledTimes(1); // nenhuma reconexão com a aba oculta
    expect(buscas).toHaveBeenCalledTimes(1);

    visibilidade = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await folga();
    expect(canal.fetch).toHaveBeenCalledTimes(2);
    expect(buscas).toHaveBeenCalledTimes(2);
  });

  it('sem rede, espera a conexão voltar sem tentar', async () => {
    TestBed.inject(ConexaoService).marcarSemRede();
    abrir();
    await folga();
    expect(canal.fetch).not.toHaveBeenCalled();
  });

  it('401, 403 e 404 não reconectam em laço', async () => {
    for (const status of [401, 403, 404]) {
      canal.status = status;
      canal.fetch.mockClear();
      abrir();
      await folga();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(canal.fetch).toHaveBeenCalledTimes(1);
      aberto?.fechar();
    }
  });

  it('com atraso aleatório, avisos seguidos viram uma busca só', async () => {
    abrir({ jitterMs: 1_000 });
    await vi.advanceTimersByTimeAsync(1_100);
    await folga();
    buscas.mockClear();

    for (let i = 0; i < 5; i++) {
      canal.enviar('event:vitrine-mudou\ndata:{"bancaId":7}\n\n');
    }
    await folga();
    expect(buscas).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_100);
    expect(buscas).toHaveBeenCalledTimes(1);
  });

  it('fechar para tudo: nada de busca nem reconexão depois', async () => {
    abrir();
    await folga();
    aberto?.fechar();
    canal.servidorFecha();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(canal.fetch).toHaveBeenCalledTimes(1);
    expect(ESPERA_INICIAL_MS).toBeGreaterThan(0);
  });
});
