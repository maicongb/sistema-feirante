import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../testing/ajudas';
import {
  PREFIXO_COPIA,
  ReservaNoHistorico,
  daReservaCriada,
  gravarNoHistorico,
  lerHistorico,
} from '../../core/historico/historico-do-cliente';
import { MinhasReservas, TEMPO_DO_DESFAZER_MS } from './minhas-reservas';

const DIA = 24 * 60 * 60 * 1000;
const DAQUI_A_7_DIAS = new Date(Date.now() + 7 * DIA).toLocaleDateString('sv-SE', {
  timeZone: 'America/Sao_Paulo',
});
const HA_10_DIAS = new Date(Date.now() - 10 * DIA).toLocaleDateString('sv-SE', {
  timeZone: 'America/Sao_Paulo',
});

function linha(codigo: string, extra: Partial<ReservaNoHistorico> = {}): ReservaNoHistorico {
  return {
    ...daReservaCriada(
      {
        codigo,
        estado: 'PENDENTE',
        diaFeira: DAQUI_A_7_DIAS,
        retiradaHorario: '19:30',
        itens: [{ nome: 'Tomate', quantidade: '2 kg', subtotal: 16 }],
        somaDosItens: 16,
        itensSemPreco: 0,
        local: { nome: 'Estacionamento de Samambaia' },
        boxes: [{ numero: '12', setor: 'Hortifrúti' }],
      },
      { id: 5, nome: 'Banca da Maria' },
    ),
    ...extra,
  };
}

/** Aberta (aguardando), terminada (retirada, paga) e uma com o link vencido. */
function semear(...linhas: ReservaNoHistorico[]) {
  localStorage.clear();
  for (const l of linhas) {
    gravarNoHistorico(l);
  }
}

const ABERTA = () => linha('ABERTA01');
const RETIRADA = () =>
  linha('RETIRA01', {
    estado: 'CONCLUIDA',
    diaFeira: HA_10_DIAS,
    valorCombinado: 15,
    pagamentoRecebido: true,
    banca: { id: 7, nome: 'Queijos do Zé' },
  });
const VENCIDA = () =>
  linha('VENCIDA1', {
    estado: 'EXPIRADA',
    diaFeira: '2026-06-01',
    linkValeAte: new Date(Date.now() - DIA).toISOString(),
    criadaEm: new Date(Date.now() - 40 * DIA).toISOString(),
  });

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function abrir() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(MinhasReservas);
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  const backend = TestBed.inject(HttpTestingController);
  return { fixture, el, backend, assentar };
}

function linhas(el: HTMLElement): string[] {
  return Array.from(el.querySelectorAll('li.reserva')).map((li) => texto(li as HTMLElement));
}

function leitura(codigo: string, estado: string, extra: object = {}) {
  return {
    codigo,
    estado,
    banca: { id: 5, nome: 'Banca da Maria' },
    diaFeira: DAQUI_A_7_DIAS,
    retiradaHorario: '19:30',
    itens: [{ nome: 'Tomate', quantidade: '2 kg', subtotal: 16 }],
    somaDosItens: 16,
    itensSemPreco: 0,
    disponivelAte: new Date(Date.now() + 20 * DIA).toISOString(),
    boxes: [{ numero: '99', setor: 'Outro' }],
    ...extra,
  };
}

describe('Minhas reservas (histórico do cliente)', () => {
  afterEach(() => vi.useRealTimers());

  it('lista da mais nova para a mais antiga, com banca, lugar, box do dia, itens, valor, pagamento e código', async () => {
    semear(VENCIDA(), RETIRADA(), ABERTA());
    const { el, backend, assentar } = await abrir();
    backend
      .match(() => true)
      .forEach((r) => r.flush(leitura(r.request.url.split('/').pop()!, 'PENDENTE')));
    await assentar();
    const [primeira, segunda, terceira] = linhas(el);
    expect(primeira).toContain('Banca da Maria');
    expect(primeira).toContain('19:30');
    expect(primeira).toContain('Estacionamento de Samambaia');
    expect(primeira).toContain('Box no dia da reserva: 12 · Hortifrúti');
    expect(primeira).toContain('2 kg de Tomate');
    expect(primeira).toContain('Total estimado: R$');
    expect(primeira).toContain('Código ABERTA01');
    expect(primeira).toContain('Aguardando resposta');
    expect(segunda).toContain('Queijos do Zé');
    expect(segunda).toContain('Retirada');
    expect(segunda).toContain('Valor combinado: R$');
    expect(segunda).toContain('Pagamento recebido');
    expect(terceira).toContain('Link vencido');
    expect(terceira).not.toContain('Ver a reserva');
    expect(botaoPorTexto(el, 'Ver a reserva').getAttribute('href')).toBe('/reserva/ABERTA01');
    expect(texto(el)).not.toMatch(/Joana|WhatsApp/);
  });

  it('HC-5: ao abrir, consulta só as que podem mudar e mostra o novo estado', async () => {
    semear(VENCIDA(), RETIRADA(), ABERTA());
    const { el, backend, assentar } = await abrir();
    const pedidos = backend.match(() => true);
    expect(pedidos.map((r) => r.request.url)).toEqual(['/api/v1/public/reservas/ABERTA01']);
    pedidos[0].flush(leitura('ABERTA01', 'CONFIRMADA'));
    await assentar();
    expect(linhas(el)[0]).toContain('Confirmada');
    // O box do dia continua o gravado na hora (HC-3).
    expect(linhas(el)[0]).toContain('Box no dia da reserva: 12 · Hortifrúti');
  });

  it('sem internet: mostra o que está guardado e avisa, sem erro técnico', async () => {
    semear(ABERTA());
    const { el, backend, assentar } = await abrir();
    backend.match(() => true).forEach((r) => r.error(new ProgressEvent('error')));
    await assentar();
    expect(texto(el)).toContain('Sem conexão. A lista mostra a última situação guardada.');
    expect(linhas(el)[0]).toContain('Aguardando resposta');
  });

  it('o servidor não acha mais a reserva: a linha fica com "Link vencido"', async () => {
    semear(ABERTA());
    const { el, backend, assentar } = await abrir();
    backend
      .match(() => true)
      .forEach((r) =>
        r.flush({ codigo: 'RESERVA_NAO_ENCONTRADA' }, { status: 404, statusText: 'Not Found' }),
      );
    await assentar();
    expect(linhas(el)[0]).toContain('Link vencido');
  });

  it('lista vazia: diz que não há reserva e leva à vitrine', async () => {
    localStorage.clear();
    const { el, backend } = await abrir();
    backend.expectNone(() => true);
    expect(texto(el)).toContain('Nenhuma reserva neste celular');
    expect(botaoPorTexto(el, 'Ver a vitrine').getAttribute('href')).toBe('/');
    expect(texto(el)).not.toContain('Limpar o histórico');
  });

  describe('apagar (seção 10)', () => {
    it('tirar uma terminada sai na hora, com "Desfazer" que devolve a linha igual, sem chamar o servidor', async () => {
      semear(RETIRADA(), VENCIDA());
      localStorage.setItem(PREFIXO_COPIA + 'RETIRA01', '{"copia":1}');
      const antes = lerHistorico();
      const { el, backend, assentar } = await abrir();
      botaoPorTexto(el, 'Tirar da lista a reserva RETIRA01').click();
      await assentar();
      expect(el.querySelector('[role="dialog"]')).toBeNull();
      expect(linhas(el).join()).not.toContain('RETIRA01');
      expect(localStorage.getItem(PREFIXO_COPIA + 'RETIRA01')).toBeNull();
      expect(texto(el)).toContain('Reserva tirada da lista.');
      botaoPorTexto(el, 'Desfazer').click();
      await assentar();
      expect(lerHistorico()).toEqual(antes);
      expect(localStorage.getItem(PREFIXO_COPIA + 'RETIRA01')).toBe('{"copia":1}');
      expect(texto(el)).not.toContain('Reserva tirada da lista.');
      backend.verify();
    });

    it('HC-15: o "Desfazer" some depois de 10 segundos', async () => {
      semear(RETIRADA());
      const { el, fixture } = await abrir();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      botaoPorTexto(el, 'Tirar da lista a reserva RETIRA01').click();
      fixture.detectChanges();
      vi.advanceTimersByTime(TEMPO_DO_DESFAZER_MS - 1);
      fixture.detectChanges();
      expect(texto(el)).toContain('Desfazer');
      vi.advanceTimersByTime(2);
      fixture.detectChanges();
      expect(texto(el)).not.toContain('Desfazer');
      expect(lerHistorico()).toEqual([]);
    });

    it('HC-12: tirar uma aberta pergunta com o código, "Copiar link" e "Voltar"', async () => {
      semear(ABERTA());
      const { el, backend, assentar } = await abrir();
      backend.match(() => true).forEach((r) => r.flush(leitura('ABERTA01', 'PENDENTE')));
      await assentar();
      botaoPorTexto(el, 'Tirar da lista a reserva ABERTA01').click();
      await assentar();
      const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(texto(dialogo)).toContain(
        'Tirar a reserva ABERTA01 da lista? Ela continua valendo na banca. Sem a lista, você só acha a reserva pelo código ou pelo link.',
      );
      const copiar = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: copiar },
      });
      botaoPorTexto(dialogo, 'Copiar link').click();
      await assentar();
      expect(copiar).toHaveBeenCalledWith(`${location.origin}/reserva/ABERTA01`);
      expect(texto(dialogo)).toContain('Link copiado.');
      botaoPorTexto(dialogo, 'Voltar').click();
      await assentar();
      expect(lerHistorico()).toHaveLength(1);
      botaoPorTexto(el, 'Tirar da lista a reserva ABERTA01').click();
      await assentar();
      botaoPorTexto(el.querySelector<HTMLElement>('[role="dialog"]')!, 'Tirar da lista').click();
      await assentar();
      expect(lerHistorico()).toEqual([]);
      expect(texto(el)).toContain('Nenhuma reserva neste celular');
      expect(texto(el)).toContain('Desfazer');
    });

    it('HC-14: limpar com reservas abertas oferece "Só as terminadas" e "Apagar tudo"', async () => {
      semear(ABERTA(), RETIRADA(), VENCIDA());
      const { el, backend, assentar } = await abrir();
      backend.match(() => true).forEach((r) => r.flush(leitura('ABERTA01', 'PENDENTE')));
      await assentar();
      botaoPorTexto(el, 'Limpar o histórico').click();
      await assentar();
      const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(texto(dialogo)).toContain(
        'Você tem 1 reserva ainda aberta. Apagar só as terminadas ou tudo?',
      );
      expect(texto(dialogo)).toContain('Isso não cancela nenhuma reserva');
      botaoPorTexto(dialogo, 'Só as terminadas').click();
      await assentar();
      expect(lerHistorico().map((r) => r.codigo)).toEqual(['ABERTA01']);
      expect(texto(el)).toContain('Reservas terminadas apagadas.');
      botaoPorTexto(el, 'Limpar o histórico').click();
      await assentar();
      const segundo = el.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(texto(segundo)).not.toContain('Só as terminadas');
      botaoPorTexto(segundo, 'Apagar tudo').click();
      await assentar();
      expect(lerHistorico()).toEqual([]);
      expect(texto(el)).toContain('Histórico apagado.');
    });

    it('limpar sem reserva aberta pergunta "Apagar as N reservas deste celular?" e funciona sem internet', async () => {
      semear(RETIRADA(), VENCIDA());
      const { el, backend, assentar } = await abrir();
      botaoPorTexto(el, 'Limpar o histórico').click();
      await assentar();
      const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(texto(dialogo)).toContain(
        'Apagar as 2 reservas deste celular? Isso não cancela nenhuma reserva.',
      );
      botaoPorTexto(dialogo, 'Apagar tudo').click();
      await assentar();
      expect(lerHistorico()).toEqual([]);
      backend.verify();
    });
  });

  it('HC-9: no iPhone fora da tela de início, avisa para adicionar o app', async () => {
    semear(RETIRADA());
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1',
      );
    try {
      const { el } = await abrir();
      expect(texto(el)).toContain(
        'No iPhone, adicione o app à tela de início para não perder este histórico.',
      );
    } finally {
      ua.mockRestore();
    }
  });

  it('fora do iPhone, sem o aviso', async () => {
    semear(RETIRADA());
    const { el } = await abrir();
    expect(texto(el)).not.toContain('No iPhone');
  });
});
