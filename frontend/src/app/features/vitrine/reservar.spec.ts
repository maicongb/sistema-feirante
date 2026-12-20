import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, digitar, enviar, estabilizar, texto } from '../../../testing/ajudas';
import { CHAVE_HISTORICO, lerHistorico } from '../../core/historico/historico-do-cliente';
import { ESPERAS_DO_REENVIO_MS, Reservar } from './reservar';

const FEIRA = {
  dias: [{ diaSemana: 6, abertura: '06:00', fechamento: '12:00' }],
  proximaFeira: { data: '2026-12-12', diaSemana: 6, abertura: '06:00', fechamento: '12:00' },
};
const BANCA = {
  id: 5,
  nome: 'Banca da Maria',
  boxes: [],
  whatsappComercial: '+5511988887777',
  aceitaReserva: true,
  produtos: [
    { id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true },
    { id: 2, nome: 'Couve', categoria: 'Hortifrúti', disponivel: false },
    { id: 3, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
  ],
};
const CRIADA = {
  codigo: 'R7K2M9XP',
  estado: 'PENDENTE',
  diaFeira: '2026-12-12',
  retiradaHorario: '09:30',
  itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
  whatsappBanca: '+5511988887777',
};

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url: string, metodo = 'GET'): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.urlWithParams === url && r.method === metodo);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido ${metodo} ${url}`);
}

async function abrir(banca: object = BANCA) {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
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
  (await pedido(backend, '/api/v1/public/bancas/5')).flush(banca);
  (await pedido(backend, '/api/v1/public/feira')).flush(FEIRA);
  await assentar();
  return { fixture, el, backend, assentar };
}

function preencher(el: HTMLElement) {
  digitar(el, 'Quantidade de Tomate', '2 kg');
  digitar(el, 'Seu nome', 'Joana Souza');
  digitar(el, 'Seu WhatsApp', '11977778888');
  digitar(el, 'Horário de retirada', '09:30');
}

const URL_RESERVA = '/api/v1/public/bancas/5/reservas';

describe('T-C3 reservar', () => {
  const esperasOriginais = [...ESPERAS_DO_REENVIO_MS];
  beforeEach(() => ESPERAS_DO_REENVIO_MS.splice(0, ESPERAS_DO_REENVIO_MS.length, 0, 0, 0));
  afterEach(() => ESPERAS_DO_REENVIO_MS.splice(0, ESPERAS_DO_REENVIO_MS.length, ...esperasOriginais));

  it('mostra só os produtos disponíveis, o dia da feira e o aviso de privacidade com prazo', async () => {
    const { el } = await abrir();
    expect(texto(el)).toContain('Quantidade de Tomate');
    expect(texto(el)).toContain('Quantidade de Alface');
    expect(texto(el)).not.toContain('Quantidade de Couve');
    expect(texto(el)).toContain('Sábado, 12/12/2026, das 06:00 às 12:00');
    expect(texto(el)).toContain('Eles são apagados em 30 dias.');
  });

  it('FI-S4: usa a próxima data da banca com o lugar e mostra onde retirar depois de reservar', async () => {
    const samambaia = { nome: 'Estacionamento de Samambaia', endereco: 'QS 1, Samambaia' };
    const { el, backend, assentar } = await abrir({
      ...BANCA,
      proximaData: { data: '2027-04-15', diaSemana: 4, abertura: '07:00', fechamento: '13:00', local: samambaia },
    });
    expect(texto(el)).toContain('Quinta, 15/04/2027, das 07:00 às 13:00, Estacionamento de Samambaia');
    expect(texto(el)).not.toContain('Sábado, 12/12/2026');
    expect(texto(el)).toContain('A feira funciona das 07:00 às 13:00.');
    preencher(el);
    enviar(el);
    const req = await pedido(backend, URL_RESERVA, 'POST');
    req.flush({ ...CRIADA, diaFeira: '2027-04-15', local: samambaia }, { status: 201, statusText: 'Created' });
    await assentar();
    expect(texto(el)).toContain('Estacionamento de Samambaia, QS 1, Samambaia');
    expect(el.querySelector('a[href^="https://www.google.com/maps/"]')?.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=QS%201%2C%20Samambaia',
    );
  });

  it('banca que não aceita reserva explica em vez de mostrar o formulário', async () => {
    const { el } = await abrir({ ...BANCA, aceitaReserva: false });
    expect(texto(el)).toContain('Esta banca não está aceitando reservas agora');
    expect(el.querySelector('form')).toBeNull();
  });

  it('UX-014: o botão fica numa barra fixa que diz quantos produtos já foram escolhidos', async () => {
    const { el, assentar } = await abrir();
    const barra = el.querySelector('.acoes-fixas')!;
    expect(barra.querySelector('button[type="submit"]')).not.toBeNull();
    expect(barra.textContent).toContain('Nenhum produto escolhido');
    digitar(el, 'Quantidade de Tomate', '2 kg');
    await assentar();
    expect(barra.textContent).toContain('1 produto');
  });

  it('valida no aparelho: sem produto, nome, telefone e horário não chama a API', async () => {
    const { el, backend, assentar } = await abrir();
    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Informe seu nome.');
    expect(texto(el)).toContain('Telefone inválido. Use DDD e número.');
    expect(texto(el)).toContain('Escolha o horário de retirada.');
    expect(texto(el)).toContain('Informe a quantidade de pelo menos um produto.');
    backend.expectNone(URL_RESERVA);
  });

  it('envia com Idempotency-Key, sem o campo isca, e mostra o código com o WhatsApp da banca', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    const req = await pedido(backend, URL_RESERVA, 'POST');
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.request.body).toEqual({
      clienteNome: 'Joana Souza',
      clienteTelefone: '(11) 97777-8888',
      retiradaHorario: '09:30',
      itens: [{ produtoId: 1, quantidade: '2 kg' }],
    });
    req.flush(CRIADA, { status: 201, statusText: 'Created' });
    await assentar();
    expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
    expect(texto(el)).toContain('Aguarde o feirante confirmar');
    const whatsapp = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/5511988887777"]')!;
    expect(decodeURIComponent(whatsapp.href)).toContain('R7K2M9XP');
    expect(sessionStorage.getItem('feira:reserva:5')).toBeNull();
    // F2-S9: link completo para guardar e botão para a página de acompanhamento.
    expect(texto(el)).toContain('Guarde este link para ver se o feirante confirmou:');
    expect(el.querySelector('[aria-label="Link da reserva"]')?.textContent?.trim()).toBe(
      `${location.origin}/reserva/R7K2M9XP`,
    );
    expect(botaoPorTexto(el, 'Acompanhar a reserva').getAttribute('href')).toBe('/reserva/R7K2M9XP');
  });

  it('histórico (HC-1): grava a reserva no aparelho sem nome, telefone nem observação, e mostra o aviso', async () => {
    localStorage.clear();
    const { el, backend, assentar } = await abrir();
    preencher(el);
    digitar(el, 'Observação (opcional)', 'sem cebola');
    enviar(el);
    (await pedido(backend, URL_RESERVA, 'POST')).flush(
      { ...CRIADA, local: { nome: 'Estacionamento de Samambaia' }, boxes: [{ numero: '12', setor: 'Hortifrúti' }] },
      { status: 201, statusText: 'Created' },
    );
    await assentar();
    expect(texto(el)).toContain('Esta reserva fica em Minhas reservas neste celular.');
    expect(botaoPorTexto(el, 'Minhas reservas').getAttribute('href')).toBe('/minhas-reservas');
    const [linha] = lerHistorico();
    expect(linha).toMatchObject({
      codigo: 'R7K2M9XP',
      banca: { id: 5, nome: 'Banca da Maria' },
      diaFeira: '2026-12-12',
      retiradaHorario: '09:30',
      local: { nome: 'Estacionamento de Samambaia' },
      boxesDoDia: [{ numero: '12', setor: 'Hortifrúti' }],
      estado: 'PENDENTE',
    });
    const bruto = localStorage.getItem(CHAVE_HISTORICO)!;
    for (const proibido of ['Joana', '97777', '8888', 'sem cebola']) {
      expect(bruto).not.toContain(proibido);
    }
  });

  it('opção B: WhatsApp da banca leva o link (HC-4); botões para mandar o link a si mesmo', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    (await pedido(backend, URL_RESERVA, 'POST')).flush(CRIADA, { status: 201, statusText: 'Created' });
    await assentar();
    const banca = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/5511988887777"]')!;
    expect(decodeURIComponent(banca.href)).toContain(`Link da reserva: ${location.origin}/reserva/R7K2M9XP`);
    const paraMim = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/?text="]')!;
    expect(paraMim.textContent).toContain('Enviar pelo WhatsApp');
    expect(decodeURIComponent(paraMim.href)).toContain(
      `Minha reserva R7K2M9XP na banca Banca da Maria, dia 12/12 às 09:30: ${location.origin}/reserva/R7K2M9XP`,
    );
    expect(botaoPorTexto(el, 'Copiar link').tagName).toBe('BUTTON');
  });

  it('histórico: sem localStorage, a reserva sai igual, só sem o aviso de Minhas reservas', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('bloqueado', 'SecurityError');
      },
    });
    try {
      const { el, backend, assentar } = await abrir();
      preencher(el);
      enviar(el);
      (await pedido(backend, URL_RESERVA, 'POST')).flush(CRIADA, { status: 201, statusText: 'Created' });
      await assentar();
      expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
      expect(texto(el)).not.toContain('Esta reserva fica em Minhas reservas');
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });

  it('campo isca preenchido vai no corpo para o servidor descartar', async () => {
    const { el, backend } = await abrir();
    preencher(el);
    const isca = el.querySelector<HTMLInputElement>('input[name="contato"]')!;
    isca.value = 'robo@exemplo.com';
    isca.dispatchEvent(new Event('input', { bubbles: true }));
    enviar(el);
    const req = await pedido(backend, URL_RESERVA, 'POST');
    expect(req.request.body.contato).toBe('robo@exemplo.com');
  });

  it('a rede cai no envio: reenvia sozinho com a MESMA chave e o formulário intacto', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    const primeira = await pedido(backend, URL_RESERVA, 'POST');
    const chave = primeira.request.headers.get('Idempotency-Key');
    primeira.error(new ProgressEvent('error'));
    const segunda = await pedido(backend, URL_RESERVA, 'POST');
    expect(segunda.request.headers.get('Idempotency-Key')).toBe(chave);
    segunda.flush(CRIADA, { status: 201, statusText: 'Created' });
    await assentar();
    expect(el.querySelector('.codigo')?.textContent?.trim()).toBe('R7K2M9XP');
  });

  it('depois de 3 reenvios sem rede, preserva o formulário e deixa tentar de novo com a mesma chave', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    let chave: string | null = null;
    for (let i = 0; i < 4; i++) {
      const req = await pedido(backend, URL_RESERVA, 'POST');
      chave ??= req.request.headers.get('Idempotency-Key');
      expect(req.request.headers.get('Idempotency-Key')).toBe(chave);
      req.error(new ProgressEvent('error'));
    }
    await assentar();
    expect(texto(el)).toContain('Sem conexão. Toque para tentar de novo.');
    expect(botaoPorTexto(el, 'Tentar de novo')).toBeTruthy();
    expect(el.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('09:30');
    expect(el.querySelector<HTMLInputElement>('#' + (Array.from(el.querySelectorAll('label')).find((l) => l.textContent?.trim() === 'Seu nome')!.htmlFor))!.value).toBe('Joana Souza');

    enviar(el);
    const nova = await pedido(backend, URL_RESERVA, 'POST');
    expect(nova.request.headers.get('Idempotency-Key')).toBe(chave);
    nova.flush(CRIADA, { status: 201, statusText: 'Created' });
    await assentar();
    expect(el.querySelector('.codigo')).not.toBeNull();
  });

  it('mudou o formulário depois de uma falha: é outro pedido, com outra chave', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    let primeira: string | null = null;
    for (let i = 0; i < 4; i++) {
      const req = await pedido(backend, URL_RESERVA, 'POST');
      primeira ??= req.request.headers.get('Idempotency-Key');
      req.error(new ProgressEvent('error'));
    }
    await assentar();
    digitar(el, 'Quantidade de Tomate', '3 kg');
    enviar(el);
    const req = await pedido(backend, URL_RESERVA, 'POST');
    expect(req.request.headers.get('Idempotency-Key')).not.toBe(primeira);
  });

  it('erro de negócio (limite de pendentes) não repete e mostra a mensagem', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    (await pedido(backend, URL_RESERVA, 'POST')).flush(
      { detail: 'Você já tem 3 reservas aguardando resposta desta banca. Espere o feirante responder.', codigo: 'LIMITE_RESERVAS_PENDENTES' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await assentar();
    expect(texto(el)).toContain('Você já tem 3 reservas aguardando resposta desta banca.');
    backend.expectNone(URL_RESERVA);
  });

  it('erro de campo do servidor aparece no campo', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    (await pedido(backend, URL_RESERVA, 'POST')).flush(
      { detail: 'Confira os campos e tente de novo.', codigo: 'VALIDACAO', campos: { retiradaHorario: 'Horário inválido. Use hora e minuto.' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await assentar();
    expect(texto(el)).toContain('Horário inválido. Use hora e minuto.');
  });

  it('guarda o formulário e a chave na aba e os restaura ao reabrir', async () => {
    const { el, backend, assentar } = await abrir();
    preencher(el);
    enviar(el);
    const primeira = await pedido(backend, URL_RESERVA, 'POST');
    const chave = primeira.request.headers.get('Idempotency-Key');
    for (let i = 0; i < 3; i++) {
      (i === 0 ? primeira : await pedido(backend, URL_RESERVA, 'POST')).error(new ProgressEvent('error'));
    }
    (await pedido(backend, URL_RESERVA, 'POST')).error(new ProgressEvent('error'));
    await assentar();
    const guardado = JSON.parse(sessionStorage.getItem('feira:reserva:5')!);
    expect(guardado.chave).toBe(chave);
    expect(guardado.nome).toBe('Joana Souza');
    expect(guardado.quantidades).toEqual({ 1: '2 kg' });
    // Nada vai para armazenamento durável (P-6).
    expect(localStorage.getItem('feira:reserva:5')).toBeNull();
  });

  describe('etapa 2 do Pix da banca: preço em número', () => {
    const COM_PRECO = {
      ...BANCA,
      produtos: [
        { id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true, preco: 8.5, unidade: 'KG' },
        { id: 3, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true, preco: 3, unidade: 'MACO', precoInfo: '2 por R$ 5,00' },
        { id: 4, nome: 'Queijo', categoria: 'Laticínios', disponivel: true, precoInfo: 'R$ 40,00/kg' },
      ],
    };

    it('pede a quantidade na unidade do preço e soma ao vivo', async () => {
      const { fixture, el } = await abrir(COM_PRECO);
      expect(texto(el)).toContain('R$ 8,50 o kg. Ex.: 1,5.');
      expect(texto(el)).toContain('R$ 3,00 o maço (2 por R$ 5,00). Ex.: 2.');
      expect(texto(el)).toContain('R$ 40,00/kg. Ex.: 2 kg.');
      digitar(el, 'Quantidade de Tomate (kg)', '1,5');
      digitar(el, 'Quantidade de Alface (maços)', '2');
      await estabilizar(fixture);
      expect(el.querySelector('.conta')?.textContent).toContain('Total estimado: R$ 18,75');
      digitar(el, 'Quantidade de Queijo', '300 g');
      await estabilizar(fixture);
      expect(el.querySelector('.conta')?.textContent).toContain('Soma dos itens com preço: R$ 18,75');
      expect(el.querySelector('.conta')?.textContent).toContain('O feirante informa o total dos outros itens.');
    });

    it('envia o número e o texto pronto, e mostra os subtotais e o total na reserva enviada', async () => {
      const { el, backend, assentar } = await abrir(COM_PRECO);
      digitar(el, 'Quantidade de Tomate (kg)', '1,5');
      digitar(el, 'Quantidade de Alface (maços)', '2');
      digitar(el, 'Seu nome', 'Joana Souza');
      digitar(el, 'Seu WhatsApp', '11977778888');
      digitar(el, 'Horário de retirada', '09:30');
      enviar(el);
      const req = await pedido(backend, URL_RESERVA, 'POST');
      expect(req.request.body.itens).toEqual([
        { produtoId: 1, quantidade: '1,5 kg', quantidadeNumero: 1.5 },
        { produtoId: 3, quantidade: '2 maços', quantidadeNumero: 2 },
      ]);
      req.flush(
        {
          ...CRIADA,
          itens: [
            { nome: 'Tomate', quantidade: '1,5 kg', precoUnitario: 8.5, unidade: 'KG', subtotal: 12.75 },
            { nome: 'Alface', quantidade: '2 maços', precoUnitario: 3, unidade: 'MACO', subtotal: 6 },
          ],
          somaDosItens: 18.75,
          itensSemPreco: 0,
        },
        { status: 201, statusText: 'Created' },
      );
      await assentar();
      expect(texto(el)).toContain('1,5 kg de Tomate: R$ 12,75');
      expect(texto(el)).toContain('Total estimado');
      expect(texto(el)).toContain('R$ 18,75');
      expect(texto(el)).toContain('O feirante confirma o total e pode dar desconto.');
    });

    it('reserva enviada mostra "Seu box" e o botão do mapa quando o box tem posição', async () => {
      const { el, backend, assentar } = await abrir(COM_PRECO);
      digitar(el, 'Quantidade de Tomate (kg)', '1,5');
      digitar(el, 'Seu nome', 'Joana Souza');
      digitar(el, 'Seu WhatsApp', '11977778888');
      digitar(el, 'Horário de retirada', '09:30');
      enviar(el);
      (await pedido(backend, URL_RESERVA, 'POST')).flush(
        {
          ...CRIADA,
          boxes: [{ numero: '2', setor: 'Hortifrúti', latitude: -15.8765, longitude: -48.0987 }],
        },
        { status: 201, statusText: 'Created' },
      );
      await assentar();
      expect(texto(el)).toContain('Seu box');
      expect(texto(el)).toContain('2 · Hortifrúti');
      expect(el.querySelector('a.mapa')?.getAttribute('href')).toBe(
        'https://www.google.com/maps/search/?api=1&query=-15.8765%2C-48.0987',
      );
    });

    it('quantidade fora da regra da unidade não sai do aparelho', async () => {
      const { el, backend, assentar } = await abrir(COM_PRECO);
      digitar(el, 'Quantidade de Alface (maços)', '1,5');
      digitar(el, 'Seu nome', 'Joana Souza');
      digitar(el, 'Seu WhatsApp', '11977778888');
      digitar(el, 'Horário de retirada', '09:30');
      enviar(el);
      await assentar();
      expect(texto(el)).toContain('Use um número inteiro de maços.');
      expect(backend.match((r) => r.method === 'POST')).toHaveLength(0);
    });
  });
});
