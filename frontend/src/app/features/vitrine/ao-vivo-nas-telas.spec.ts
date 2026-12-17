import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { digitar, estabilizar, texto } from '../../../testing/ajudas';
import { AoVivo, OpcoesDoCanal } from '../../core/ao-vivo/ao-vivo';
import { AcompanharReserva } from './acompanhar-reserva';
import { descreverMudancas } from './banca-publica';
import { Reservar } from './reservar';

/** Canal falso: guarda as opções e conta os fechamentos, para o teste simular o aviso do servidor. */
let canais: OpcoesDoCanal[] = [];
let fechados = 0;
const aoVivoFalso = {
  abrir: (o: OpcoesDoCanal) => (canais.push(o), { fechar: () => fechados++ }),
  abrirVitrine: (aoBuscar: () => void, deveBuscar?: (bancaId: number | null) => boolean) => {
    const o: OpcoesDoCanal = {
      url: '/api/v1/public/vitrine/eventos',
      comToken: false,
      aoBuscar,
      deveBuscar: deveBuscar ? (_e, d) => deveBuscar((d as { bancaId?: number } | null)?.bancaId ?? null) : undefined,
      consultaMs: 30_000,
    };
    canais.push(o);
    return { fechar: () => fechados++ };
  },
};

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url: string): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.urlWithParams === url && r.method === 'GET');
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido GET ${url}`);
}

function preparar() {
  canais = [];
  fechados = 0;
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: AoVivo, useValue: aoVivoFalso },
    ],
  });
}

const reserva = (estado: string, extra: object = {}) => ({
  codigo: 'R7K2M9XP',
  estado,
  banca: { id: 5, nome: 'Banca da Maria' },
  diaFeira: '2026-12-12',
  retiradaHorario: '09:30',
  itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
  disponivelAte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  ...extra,
});

describe('acompanhar a reserva ao vivo', () => {
  async function abrir() {
    preparar();
    const fixture = TestBed.createComponent(AcompanharReserva);
    fixture.componentRef.setInput('codigo', 'R7K2M9XP');
    const el = fixture.nativeElement as HTMLElement;
    const assentar = async () => {
      await estabilizar(fixture);
      await folga();
      await estabilizar(fixture);
    };
    await assentar();
    return { el, assentar, backend: TestBed.inject(HttpTestingController) };
  }
  const URL = '/api/v1/public/reservas/R7K2M9XP';

  it('pendente: abre o canal sem token, o aviso busca de novo e a tela muda sozinha; o estado final fecha o canal', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, URL)).flush(reserva('PENDENTE'));
    await assentar();
    expect(canais).toHaveLength(1);
    expect(canais[0].url).toBe(`${URL}/eventos`);
    expect(canais[0].comToken).toBe(false);
    expect(texto(el)).toContain('Aguardando resposta');
    expect(texto(el)).toContain('muda sozinha');
    expect(el.querySelector('.situacao')?.getAttribute('aria-live')).toBe('polite');

    canais[0].aoBuscar();
    (await pedido(backend, URL)).flush(reserva('RECUSADA'));
    await assentar();
    expect(texto(el)).toContain('Recusada');
    expect(fechados).toBe(1);
  });

  it('confirmada com pagamento recebido fecha o canal', async () => {
    const { assentar, backend } = await abrir();
    (await pedido(backend, URL)).flush(reserva('CONFIRMADA', { pagamentoRecebido: true }));
    await assentar();
    expect(fechados).toBe(1);
  });

  it('se a busca do aviso falhar, a tela segue como está, sem erro', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, URL)).flush(reserva('PENDENTE'));
    await assentar();
    canais[0].aoBuscar();
    (await pedido(backend, URL)).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('Aguardando resposta');
    expect(texto(el)).not.toContain('Sem conexão');
  });
});

describe('descreverMudancas (banca aberta)', () => {
  const p = (id: number, nome: string, disponivel: boolean) => ({ id, nome, categoria: 'x', disponivel });

  it('diz o que ficou indisponível e o que voltou, e nada quando nada mudou', () => {
    const antes = [p(1, 'Tomate', true), p(2, 'Couve', false), p(3, 'Alface', true)];
    const depois = [p(1, 'Tomate', false), p(2, 'Couve', true), p(3, 'Alface', true)];
    expect(descreverMudancas(antes, depois)).toBe('Tomate ficou indisponível. Couve voltou.');
    expect(descreverMudancas(antes, antes)).toBe('');
  });
});

describe('reservar ao vivo', () => {
  const BANCA = {
    id: 5,
    nome: 'Banca da Maria',
    boxes: [],
    aceitaReserva: true,
    produtos: [
      { id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true },
      { id: 3, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
    ],
  };
  const FEIRA = { dias: [], proximaFeira: null };

  async function abrir() {
    preparar();
    const fixture = TestBed.createComponent(Reservar);
    fixture.componentRef.setInput('id', '5');
    const el = fixture.nativeElement as HTMLElement;
    const assentar = async () => {
      await estabilizar(fixture);
      await folga();
      await estabilizar(fixture);
    };
    await assentar();
    const backend = TestBed.inject(HttpTestingController);
    (await pedido(backend, '/api/v1/public/bancas/5')).flush(BANCA);
    (await pedido(backend, '/api/v1/public/feira')).flush(FEIRA);
    await assentar();
    return { el, assentar, backend };
  }

  it('produto que acabou sai da lista e do pedido, a tela diz qual, e o que foi digitado fica', async () => {
    const { el, assentar, backend } = await abrir();
    expect(canais).toHaveLength(1);
    digitar(el, 'Quantidade de Tomate', '2 kg');
    digitar(el, 'Quantidade de Alface', '1 kg');
    digitar(el, 'Seu nome', 'Joana Souza');

    // Aviso de outra banca não interessa.
    expect(canais[0].deveBuscar?.('disponibilidade-mudou', { bancaId: 9 })).toBe(false);
    expect(canais[0].deveBuscar?.('disponibilidade-mudou', { bancaId: 5 })).toBe(true);

    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/public/bancas/5')).flush({
      ...BANCA,
      produtos: [
        { id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: false },
        { id: 3, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
      ],
    });
    await assentar();
    expect(texto(el)).toContain('Tomate acabou de ficar indisponível e saiu da sua reserva.');
    const valores = Array.from(el.querySelectorAll<HTMLInputElement>('input')).map((i) => i.value);
    expect(valores).toContain('Joana Souza');
    expect(valores).toContain('1 kg');
    expect(valores).not.toContain('2 kg');
  });
});
