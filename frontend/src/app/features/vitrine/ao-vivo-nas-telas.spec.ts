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
  abrirVitrine: (aoBuscar: () => void, deveBuscar?: (bancaId: number) => boolean) => {
    const o: OpcoesDoCanal = {
      url: '/api/v1/public/vitrine/eventos',
      comToken: false,
      aoBuscar,
      // Igual ao AoVivo de verdade: aviso sem bancaId vale para todas as telas.
      deveBuscar: deveBuscar
        ? (_e, d) => {
            const id = (d as { bancaId?: number } | null)?.bancaId;
            return typeof id !== 'number' || deveBuscar(id);
          }
        : undefined,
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

  it('diz preço que mudou, produto novo e produto que saiu', () => {
    const comPreco = (id: number, nome: string, preco?: number) => ({
      ...p(id, nome, true),
      ...(preco === undefined ? {} : { preco, unidade: 'KG' as const }),
    });
    const antes = [comPreco(1, 'Tomate', 8.5), comPreco(2, 'Couve'), comPreco(3, 'Alface', 3)];
    const depois = [comPreco(1, 'Tomate', 9), comPreco(2, 'Couve', 4), comPreco(4, 'Pimentão', 6)];
    expect(descreverMudancas(antes, depois)).toBe(
      'Tomate: de R$ 8,50 o kg para R$ 9,00 o kg. Couve agora custa R$ 4,00 o kg. Pimentão é novo na banca. Alface saiu da banca.',
    );
    expect(descreverMudancas([comPreco(1, 'Tomate', 8.5)], [comPreco(1, 'Tomate')])).toBe(
      'Tomate ficou sem preço informado.',
    );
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
    expect(canais[0].deveBuscar?.('vitrine-mudou', { bancaId: 9 })).toBe(false);
    expect(canais[0].deveBuscar?.('vitrine-mudou', { bancaId: 5 })).toBe(true);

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

  it('aviso para todas as bancas (feira cancelada, dias, box) também busca de novo', async () => {
    await abrir();
    expect(canais[0].deveBuscar?.('vitrine-mudou', {})).toBe(true);
    expect(canais[0].deveBuscar?.('vitrine-mudou', { bancaId: 9 })).toBe(false);
  });

  describe('com preço em número', () => {
    const PRECIFICADA = {
      ...BANCA,
      produtos: [
        { id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true, preco: 8.5, unidade: 'KG' },
        { id: 3, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true, preco: 3, unidade: 'MACO' },
      ],
    };

    async function abrirComPreco() {
      const ctx = await abrir();
      canais[0].aoBuscar();
      (await pedido(ctx.backend, '/api/v1/public/bancas/5')).flush(PRECIFICADA);
      await ctx.assentar();
      digitar(ctx.el, 'Quantidade de Tomate (kg)', '2');
      digitar(ctx.el, 'Quantidade de Alface (maços)', '3');
      digitar(ctx.el, 'Seu nome', 'Joana Souza');
      await ctx.assentar();
      return ctx;
    }

    it('preço que mudou: entra na hora, o total se refaz, a tela avisa e o digitado fica', async () => {
      const { el, assentar, backend } = await abrirComPreco();
      expect(texto(el)).toContain('Total estimado');
      expect(texto(el)).toContain('R$ 26,00');

      canais[0].aoBuscar();
      (await pedido(backend, '/api/v1/public/bancas/5')).flush({
        ...PRECIFICADA,
        produtos: [{ ...PRECIFICADA.produtos[0], preco: 9 }, PRECIFICADA.produtos[1]],
      });
      await assentar();
      expect(texto(el)).toContain('O preço de Tomate mudou de R$ 8,50 o kg para R$ 9,00 o kg.');
      expect(texto(el)).toContain('R$ 27,00');
      const valores = Array.from(el.querySelectorAll<HTMLInputElement>('input')).map((i) => i.value);
      expect(valores).toEqual(expect.arrayContaining(['2', '3', 'Joana Souza']));
    });

    it('preço que mudou num produto que ele não pediu não gera aviso', async () => {
      const { el, assentar, backend } = await abrirComPreco();
      el.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
        if (i.value === '3') {
          digitar(el, 'Quantidade de Alface (maços)', '');
        }
      });
      await assentar();
      canais[0].aoBuscar();
      (await pedido(backend, '/api/v1/public/bancas/5')).flush({
        ...PRECIFICADA,
        produtos: [PRECIFICADA.produtos[0], { ...PRECIFICADA.produtos[1], preco: 4 }],
      });
      await assentar();
      expect(texto(el)).not.toContain('O preço de Alface mudou');
    });

    it('unidade que mudou: só aquele campo é limpo, com aviso', async () => {
      const { el, assentar, backend } = await abrirComPreco();
      canais[0].aoBuscar();
      (await pedido(backend, '/api/v1/public/bancas/5')).flush({
        ...PRECIFICADA,
        produtos: [PRECIFICADA.produtos[0], { ...PRECIFICADA.produtos[1], unidade: 'KG' }],
      });
      await assentar();
      expect(texto(el)).toContain('Alface mudou de R$ 3,00 o maço para R$ 3,00 o kg. Informe a quantidade de novo.');
      const valores = Array.from(el.querySelectorAll<HTMLInputElement>('input')).map((i) => i.value);
      expect(valores).toContain('2');
      expect(valores).not.toContain('3');
    });

    it('produto removido da banca sai do pedido com aviso', async () => {
      const { el, assentar, backend } = await abrirComPreco();
      canais[0].aoBuscar();
      (await pedido(backend, '/api/v1/public/bancas/5')).flush({
        ...PRECIFICADA,
        produtos: [PRECIFICADA.produtos[0]],
      });
      await assentar();
      expect(texto(el)).toContain('Alface acabou de ficar indisponível e saiu da sua reserva.');
      expect(texto(el)).not.toContain('Quantidade de Alface');
    });

    it('banca ocultada pela Diretoria: a tela diz que a banca não foi encontrada', async () => {
      const { el, assentar, backend } = await abrirComPreco();
      canais[0].aoBuscar();
      (await pedido(backend, '/api/v1/public/bancas/5')).flush(
        { mensagem: 'Banca não encontrada.' },
        { status: 404, statusText: 'Not Found' },
      );
      await assentar();
      expect(texto(el)).toContain('Banca não encontrada');
    });
  });
});
