import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../testing/ajudas';
import { gravarNoHistorico, daReservaCriada, lerHistorico } from '../../core/historico/historico-do-cliente';
import { AcompanharReserva, FRASES_DO_ESTADO, PREFIXO_ACOMPANHAMENTO, lerCopia } from './acompanhar-reserva';

const URL = '/api/v1/public/reservas/R7K2M9XP';
const DAQUI_A_30_DIAS = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

function reserva(estado = 'PENDENTE', extra: object = {}) {
  return {
    codigo: 'R7K2M9XP',
    estado,
    banca: { id: 5, nome: 'Banca da Maria' },
    diaFeira: '2026-12-12',
    retiradaHorario: '09:30',
    itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
    disponivelAte: DAQUI_A_30_DIAS,
    ...extra,
  };
}

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url = URL): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.urlWithParams === url && r.method === 'GET');
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido GET ${url}`);
}

async function abrir(codigo = 'R7K2M9XP') {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AcompanharReserva);
  fixture.componentRef.setInput('codigo', codigo);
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

function semRede(req: TestRequest) {
  req.error(new ProgressEvent('error'), { status: 0, statusText: '' });
}

describe('T-C4 acompanhar a reserva', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    ['PENDENTE', 'Aguardando resposta'],
    ['CONFIRMADA', 'Confirmada'],
    ['RECUSADA', 'Recusada'],
    ['EXPIRADA', 'Expirada'],
    ['CONCLUIDA', 'Retirada'],
    ['ENCERRADA', 'Encerrada'],
  ] as const)('estado %s: selo "%s" e a frase do estado', async (estado, selo) => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva(estado));
    await assentar();
    expect(el.querySelector('app-selo-reserva')?.textContent).toContain(selo);
    expect(texto(el)).toContain(FRASES_DO_ESTADO[estado]);
  });

  it('mostra código, banca, retirada, itens e até quando o link funciona, sem nome nem telefone', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA'));
    await assentar();
    expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
    const t = texto(el);
    expect(t).toContain('Banca da Maria');
    expect(t).toContain('12/12/2026 às 09:30');
    expect(t).toContain('2 kg de Tomate');
    expect(t).toContain('Este link funciona até');
    // O WhatsApp da banca não aparece aqui; o único WhatsApp é o de mandar o link para si mesmo, sem número.
    expect(Array.from(el.querySelectorAll('a[href*="wa.me"]')).map((a) => a.getAttribute('href'))).toEqual([
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=/),
    ]);
    expect(t).not.toContain('Atualizado em');
    expect(botaoPorTexto(el, 'Ver a banca').getAttribute('href')).toBe('/bancas/5');
  });

  it('histórico (HC-1, HC-16): cada leitura atualiza a linha de Minhas reservas e devolve a que foi tirada', async () => {
    gravarNoHistorico(
      daReservaCriada(
        {
          codigo: 'R7K2M9XP',
          estado: 'PENDENTE',
          diaFeira: '2026-12-12',
          retiradaHorario: '09:30',
          itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
          boxes: [{ numero: '12', setor: 'Hortifrúti' }],
        },
        { id: 5, nome: 'Banca da Maria' },
      ),
    );
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA', { boxes: [{ numero: '99', setor: 'Outro' }], pagamentoRecebido: true }));
    await assentar();
    const [linha] = lerHistorico();
    expect(linha.estado).toBe('CONFIRMADA');
    expect(linha.pagamentoRecebido).toBe(true);
    expect(linha.boxesDoDia).toEqual([{ numero: '12', setor: 'Hortifrúti' }]);
    expect(botaoPorTexto(el, 'Minhas reservas').getAttribute('href')).toBe('/minhas-reservas');
  });

  it('opção B: botões para mandar o link a si mesmo', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA'));
    await assentar();
    const paraMim = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/?text="]')!;
    expect(decodeURIComponent(paraMim.href)).toContain(
      `Minha reserva R7K2M9XP na banca Banca da Maria, dia 12/12 às 09:30: ${location.origin}/reserva/R7K2M9XP`,
    );
    expect(botaoPorTexto(el, 'Copiar link').tagName).toBe('BUTTON');
  });

  it('FI-S4: mostra onde retirar com o mapa e avisa quando a feira do dia foi cancelada', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      reserva('CONFIRMADA', { local: { nome: 'Estacionamento de Samambaia', endereco: 'QS 1, Samambaia' }, feiraCancelada: true }),
    );
    await assentar();
    expect(texto(el)).toContain('Estacionamento de Samambaia, QS 1, Samambaia');
    expect(el.querySelector('a[href^="https://www.google.com/maps/"]')?.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=QS%201%2C%20Samambaia',
    );
    expect(texto(el)).toContain('A feira deste dia foi cancelada.');
  });

  it('mostra o número do box da banca no lugar da retirada, e "Boxes" quando são vários', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      reserva('CONFIRMADA', { local: { nome: 'Feira de Samambaia' }, boxes: [{ numero: '1', setor: 'Hortifrúti' }] }),
    );
    await assentar();
    const rotulos = Array.from(el.querySelectorAll('dt')).map((d) => d.textContent?.trim());
    expect(rotulos).toEqual(['Banca', 'Retirada', 'Onde', 'Box', 'Itens']);
    expect(el.querySelector('dt:nth-of-type(4) + dd')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 · Hortifrúti');
    // Sem posição informada, não há botão do box no mapa.
    expect(texto(el)).not.toContain('Ver o box no mapa');
  });

  it('box com posição tem o botão "Ver o box no mapa" apontando para o ponto', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      reserva('CONFIRMADA', {
        local: { nome: 'Feira de Samambaia' },
        boxes: [
          { numero: '2', setor: 'Hortifrúti', latitude: -15.8765, longitude: -48.0987 },
          { numero: '3', setor: 'Hortifrúti' },
        ],
      }),
    );
    await assentar();
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.mapa')).filter((a) =>
      a.textContent?.includes('Ver o box no mapa'),
    );
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.google.com/maps/search/?api=1&query=-15.8765%2C-48.0987',
    ]);
    expect(links[0].textContent).toContain('(box 2)');
  });

  it('vários boxes no mesmo lugar aparecem juntos', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      reserva('CONFIRMADA', {
        local: { nome: 'Feira de Samambaia' },
        boxes: [
          { numero: '1', setor: 'Hortifrúti' },
          { numero: '2', setor: 'Hortifrúti' },
        ],
      }),
    );
    await assentar();
    expect(Array.from(el.querySelectorAll('dt')).map((d) => d.textContent?.trim())).toContain('Boxes');
    expect(texto(el)).toContain('1 · Hortifrúti');
    expect(texto(el)).toContain('2 · Hortifrúti');
  });

  it('sem box no lugar da retirada, a linha do box não aparece', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA', { local: { nome: 'Feira de Samambaia' }, boxes: [] }));
    await assentar();
    const rotulos = Array.from(el.querySelectorAll('dt')).map((d) => d.textContent?.trim());
    expect(rotulos).not.toContain('Box');
    expect(rotulos).not.toContain('Boxes');
  });

  it('FI-S4: reserva antiga sem lugar segue como antes', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('PENDENTE'));
    await assentar();
    expect(Array.from(el.querySelectorAll('dt')).map((d) => d.textContent?.trim())).toEqual(['Banca', 'Retirada', 'Itens']);
    expect(texto(el)).not.toContain('cancelada');
  });

  it('código em minúsculas no link pede em maiúsculas', async () => {
    const { el, backend, assentar } = await abrir(' r7k2m9xp ');
    (await pedido(backend)).flush(reserva());
    await assentar();
    expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
  });

  it('Atualizar pede de novo e mostra o estado novo', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('PENDENTE'));
    await assentar();
    botaoPorTexto(el, 'Atualizar').click();
    await assentar();
    (await pedido(backend)).flush(reserva('CONFIRMADA'));
    await assentar();
    expect(el.querySelector('app-selo-reserva')?.textContent).toContain('Confirmada');
  });

  it('reserva não encontrada: explica e apaga a cópia guardada', async () => {
    localStorage.setItem(
      PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP',
      JSON.stringify({ reserva: reserva(), gravadoEm: new Date().toISOString() }),
    );
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      { codigo: 'RESERVA_NAO_ENCONTRADA', detail: 'Reserva não encontrada.' },
      { status: 404, statusText: 'Not Found' },
    );
    await assentar();
    const t = texto(el);
    expect(t).toContain('Reserva não encontrada');
    expect(t).toContain('O link pode estar errado, ou a reserva tem mais de 30 dias.');
    expect(el.querySelector('.codigo')).toBeNull();
    expect(localStorage.getItem(PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP')).toBeNull();
  });

  it('sem rede, mostra a última leitura guardada com "Atualizado em" e deixa tentar de novo', async () => {
    const primeira = await abrir();
    (await pedido(primeira.backend)).flush(reserva('CONFIRMADA'));
    await primeira.assentar();
    expect(localStorage.getItem(PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP')).not.toBeNull();
    TestBed.resetTestingModule();

    const { el, backend, assentar } = await abrir();
    semRede(await pedido(backend));
    await assentar();
    const t = texto(el);
    expect(el.querySelector('app-selo-reserva')?.textContent).toContain('Confirmada');
    expect(t).toContain('Atualizado em');
    expect(t).toContain('Sem conexão');
    expect(botaoPorTexto(el, 'Tentar de novo')).toBeTruthy();
  });

  it('sem rede e sem cópia guardada, avisa e deixa tentar de novo', async () => {
    const { el, backend, assentar } = await abrir();
    semRede(await pedido(backend));
    await assentar();
    expect(texto(el)).toContain('Sem conexão');
    expect(el.querySelector('.codigo')).toBeNull();
    botaoPorTexto(el, 'Tentar de novo').click();
    await assentar();
    (await pedido(backend)).flush(reserva());
    await assentar();
    expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
  });

  it('cópia guardada que passou do prazo do link é apagada', () => {
    const vencida = reserva('PENDENTE', { disponivelAte: new Date(Date.now() - 1000).toISOString() });
    localStorage.setItem(
      PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP',
      JSON.stringify({ reserva: vencida, gravadoEm: new Date().toISOString() }),
    );
    expect(lerCopia('R7K2M9XP')).toBeNull();
    expect(localStorage.getItem(PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP')).toBeNull();
  });
});

describe('Pix da banca na página da reserva', () => {
  beforeEach(() => localStorage.clear());
  const pix = { chave: '52998224725', tipo: 'CPF', titular: 'Maria da Silva' };

  it('confirmada com valor: copia o Pix com valor ou a chave e pede o código na mensagem', async () => {
    const gravar = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: gravar }, configurable: true });
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(
      reserva('CONFIRMADA', { pix: { ...pix, valor: 45.5, copiaECola: '000201PIXCOMVALOR' }, pagamentoRecebido: false }),
    );
    await assentar();
    const t = texto(el);
    expect(t).toContain('Pagar por Pix (opcional)');
    expect(t).toContain('Valor combinado com a banca: R$ 45,50');
    expect(t).toContain('Confira no app do banco se o nome é Maria da Silva. Na mensagem do Pix, escreva o código R7K2M9XP.');
    botaoPorTexto(el, 'Copiar Pix com valor').click();
    await assentar();
    expect(gravar).toHaveBeenCalledWith('000201PIXCOMVALOR');
    expect(texto(el)).toContain('Pix com valor copiado.');
    botaoPorTexto(el, 'Copiar só a chave Pix').click();
    await assentar();
    expect(gravar).toHaveBeenLastCalledWith('52998224725');
    expect(texto(el)).toContain('Chave Pix copiada.');
  });

  it('sem valor mostra só a chave; sem permissão de copiar mostra o texto para selecionar', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) },
      configurable: true,
    });
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA', { pix, pagamentoRecebido: false }));
    await assentar();
    expect(texto(el)).not.toContain('Copiar Pix com valor');
    expect(texto(el)).not.toContain('Valor combinado');
    botaoPorTexto(el, 'Copiar chave Pix').click();
    await assentar();
    expect(texto(el)).toContain('Não foi possível copiar. Toque e segure o texto para copiar.');
    expect(el.querySelector('.chave')?.textContent?.trim()).toBe('52998224725');
  });

  it('paga: diz que a banca recebeu e não mostra mais o Pix', async () => {
    const { el, backend, assentar } = await abrir();
    (await pedido(backend)).flush(reserva('CONFIRMADA', { pagamentoRecebido: true }));
    await assentar();
    expect(texto(el)).toContain('A banca recebeu o seu pagamento.');
    expect(texto(el)).not.toContain('Pagar por Pix');
  });

  it('cópia guardada sem conexão não mostra a chave, que pode ter mudado', async () => {
    localStorage.setItem(
      PREFIXO_ACOMPANHAMENTO + 'R7K2M9XP',
      JSON.stringify({ reserva: reserva('CONFIRMADA', { pix }), gravadoEm: new Date().toISOString() }),
    );
    const { el, backend, assentar } = await abrir();
    semRede(await pedido(backend));
    await assentar();
    expect(texto(el)).toContain('Para pagar por Pix, toque em Atualizar com internet.');
    expect(el.querySelector('.chave')).toBeNull();
  });
});
