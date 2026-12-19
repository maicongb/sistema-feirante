import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ConexaoService } from '../../core/conexao.service';
import { botaoPorTexto, digitar, enviar, estabilizar, texto } from '../../../testing/ajudas';
import { daReservaCriada, gravarNoHistorico, limparHistorico } from '../../core/historico/historico-do-cliente';
import { BancaPublica } from './banca-publica';
import { Vitrine } from './vitrine';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { backend: TestBed.inject(HttpTestingController), navegar, conexao: TestBed.inject(ConexaoService) };
}

async function assentar(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
  await estabilizar(fixture as never);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture as never);
}

const FEIRA = {
  dias: [{ diaSemana: 6, abertura: '06:00', fechamento: '12:00' }],
  proximaFeira: { data: '2026-12-12', diaSemana: 6, abertura: '06:00', fechamento: '12:00' },
};
const CATEGORIAS = [
  { id: 1, nome: 'Hortifrúti' },
  { id: 2, nome: 'Queijos' },
];
const BANCA = { id: 5, nome: 'Banca da Maria', boxes: [{ numero: '12', setor: 'Hortifrúti', local: 'Samambaia' }] };
const pagina = <T>(content: T[], totalElements = content.length) => ({ content, page: 0, size: 20, totalElements });

async function abrir(entradas: Record<string, string> = {}, avisos: unknown[] = [], feira: object = FEIRA) {
  const ctx = preparar();
  const fixture = TestBed.createComponent(Vitrine);
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  await assentar(fixture);
  ctx.backend.expectOne('/api/v1/public/feira').flush(feira);
  ctx.backend.expectOne('/api/v1/public/categorias').flush(CATEGORIAS);
  ctx.backend.expectOne('/api/v1/public/comunicados').flush(avisos);
  await assentar(fixture);
  return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('T-C1 vitrine', () => {
  it('FI-S1: mostra o lugar de cada dia, "Ver no mapa" e as mudanças por data', async () => {
    const praca = { nome: 'Praça do Riacho Fundo', endereco: 'QN 7, Riacho Fundo I - DF' };
    const { backend, fixture, el } = await abrir({}, [], {
      dias: [
        { diaSemana: 3, abertura: '07:00', fechamento: '13:00', local: praca },
        { diaSemana: 4, abertura: '07:00', fechamento: '13:00', local: { nome: 'Estacionamento de Samambaia' } },
      ],
      proximaFeira: { data: '2027-04-14', diaSemana: 3, abertura: '07:00', fechamento: '13:00', local: praca },
      mudancas: [
        { data: '2027-04-21', diaSemana: 3, tipo: 'CANCELADA' },
        { data: '2027-04-22', diaSemana: 4, tipo: 'OUTRO_LOCAL', local: { nome: 'Escola Classe 10', endereco: 'QR 5' } },
      ],
    });
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    expect(texto(el)).toContain('Próxima feira: Quarta, 14/04, das 07:00 às 13:00, Praça do Riacho Fundo');
    expect(texto(el)).toContain('Quinta: 07:00 às 13:00, Estacionamento de Samambaia');
    expect(texto(el)).toContain('Quarta, 21/04: não tem feira');
    expect(texto(el)).toContain('Quinta, 22/04: feira em outro lugar, Escola Classe 10');
    const mapas = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[href^="https://www.google.com/maps/"]'));
    expect(mapas.map((a) => a.href)).toEqual([
      'https://www.google.com/maps/search/?api=1&query=QN%207%2C%20Riacho%20Fundo%20I%20-%20DF',
      'https://www.google.com/maps/search/?api=1&query=QR%205',
    ]);
    expect(mapas[0].rel).toContain('noopener');
  });

  it('sem filtro mostra a próxima feira, os filtros e as bancas com "Box N · Setor"', async () => {
    const { backend, fixture, el } = await abrir();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    expect(texto(el)).toContain('Próxima feira: Sábado, 12/12, das 06:00 às 12:00');
    expect(texto(el)).toContain('Box 12 · Hortifrúti · Samambaia');
    expect(el.querySelector('a[href="/bancas/5"]')?.textContent?.trim()).toBe('Banca da Maria');
    expect(el.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe('Todas');
    expect(texto(el)).toContain('Sou feirante');
    backend.verify();
  });

  it('com busca mostra Produtos (com selo e banca) e Bancas', async () => {
    const { backend, fixture, el } = await abrir({ q: 'tomate' });
    backend.expectOne('/api/v1/public/bancas?page=0&size=20&q=tomate').flush(pagina([]));
    backend.expectOne('/api/v1/public/produtos?page=0&size=20&q=tomate').flush(
      pagina([
        { id: 9, nome: 'Tomate italiano', categoria: 'Hortifrúti', precoInfo: 'R$ 8,00/kg', disponivel: false, banca: { id: 5, nome: 'Banca da Maria' } },
      ]),
    );
    await assentar(fixture);
    expect(texto(el)).toContain('Produtos');
    expect(texto(el)).toContain('Tomate italiano');
    expect(texto(el)).toContain('Hortifrúti · R$ 8,00/kg');
    expect(el.querySelector('app-selo-disponibilidade')?.textContent?.trim()).toBe('Indisponível');
    expect(el.querySelector('a[href="/bancas/5"]')).not.toBeNull();
  });

  it('nada encontrado mostra "Limpar busca", que tira o filtro do endereço', async () => {
    const { backend, fixture, el, navegar } = await abrir({ q: 'xyz', categoria: '2' });
    backend.expectOne('/api/v1/public/bancas?page=0&size=20&q=xyz&categoriaId=2').flush(pagina([]));
    backend.expectOne('/api/v1/public/produtos?page=0&size=20&q=xyz&categoriaId=2').flush(pagina([]));
    await assentar(fixture);
    expect(texto(el)).toContain('Nada encontrado');
    botaoPorTexto(el, 'Limpar busca').click();
    expect(navegar).toHaveBeenCalledWith([], { queryParams: { q: null, categoria: null, data: null }, replaceUrl: true });
  });

  it('busca com uma letra avisa e não chama a API', async () => {
    const { backend, fixture, el, navegar } = await abrir();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    digitar(el, 'Buscar produto ou banca', 't');
    enviar(el);
    await assentar(fixture);
    expect(texto(el)).toContain('Digite de 2 a 60 letras para buscar.');
    expect(navegar).not.toHaveBeenCalled();
    backend.verify();
  });

  it('filtro de categoria vai para o endereço', async () => {
    const { backend, fixture, el, navegar } = await abrir();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    botaoPorTexto(el, 'Queijos').click();
    expect(navegar).toHaveBeenCalledWith([], { queryParams: { q: null, categoria: 2, data: null }, replaceUrl: true });
  });

  it('resposta atrasada de uma busca anterior não apaga o resultado da busca nova', async () => {
    const { backend, fixture, el } = await abrir({ q: 'tomate' });
    const bancasVelhas = backend.expectOne('/api/v1/public/bancas?page=0&size=20&q=tomate');
    const produtosVelhos = backend.expectOne('/api/v1/public/produtos?page=0&size=20&q=tomate');
    fixture.componentRef.setInput('q', 'maca');
    await assentar(fixture);
    backend.expectOne('/api/v1/public/bancas?page=0&size=20&q=maca').flush(pagina([]));
    backend
      .expectOne('/api/v1/public/produtos?page=0&size=20&q=maca')
      .flush(pagina([{ id: 2, nome: 'Maçã', categoria: 'Hortifrúti', disponivel: true, banca: { id: 5, nome: 'Banca da Maria' } }]));
    await assentar(fixture);
    bancasVelhas.flush(pagina([]));
    produtosVelhos.flush(
      pagina([{ id: 1, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true, banca: { id: 5, nome: 'Banca da Maria' } }]),
    );
    await assentar(fixture);
    expect(texto(el)).toContain('Maçã');
    expect(texto(el)).not.toContain('Tomate');
  });

  it('"Ver mais" traz a próxima página', async () => {
    const { backend, fixture, el } = await abrir();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA], 2));
    await assentar(fixture);
    botaoPorTexto(el, 'Ver mais bancas').click();
    backend
      .expectOne('/api/v1/public/bancas?page=1&size=20')
      .flush({ content: [{ ...BANCA, id: 6, nome: 'Queijaria' }], page: 1, size: 20, totalElements: 2 });
    await assentar(fixture);
    expect(texto(el)).toContain('Queijaria');
    expect(texto(el)).not.toContain('Ver mais bancas');
  });

  it('sem conexão e sem cópia guardada: "Sem conexão. Tente novamente."', async () => {
    const { backend, fixture, el } = await abrir();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').error(new ProgressEvent('error'));
    await assentar(fixture);
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    botaoPorTexto(el, 'Tentar de novo').click();
    backend.expectOne('/api/v1/public/bancas?page=0&size=20');
  });

  it('sem conexão, a cópia do cache mostra "Atualizado em dd/mm hh:mm"', async () => {
    const { backend, fixture, el, conexao } = await abrir();
    conexao.online.set(false);
    const momento = new Date(2026, 11, 10, 7, 5);
    backend
      .expectOne('/api/v1/public/bancas?page=0&size=20')
      .flush(pagina([BANCA]), { headers: { Date: momento.toUTCString() } });
    await assentar(fixture);
    expect(texto(el)).toContain('Atualizado em 10/12 07:05');
    expect(texto(el)).toContain('Sem conexão. Você vê dados salvos.');
  });

  it('F2-S3: miniatura preguiçosa só quando há foto, com tamanho fixo e alt vazio', async () => {
    const { backend, fixture, el } = await abrir({ q: 'tomate' });
    backend
      .expectOne('/api/v1/public/bancas?page=0&size=20&q=tomate')
      .flush(pagina([{ ...BANCA, fotoId: 'b-1' }, { id: 6, nome: 'Banca do João', boxes: [] }]));
    backend.expectOne('/api/v1/public/produtos?page=0&size=20&q=tomate').flush(
      pagina([
        { id: 9, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true, banca: { id: 5, nome: 'Banca da Maria' }, fotoId: 'p-9' },
        { id: 10, nome: 'Tomate cereja', categoria: 'Hortifrúti', disponivel: true, banca: { id: 5, nome: 'Banca da Maria' } },
      ]),
    );
    await assentar(fixture);
    const fotos = Array.from(el.querySelectorAll<HTMLImageElement>('img.miniatura'));
    expect(fotos.map((f) => f.getAttribute('src'))).toEqual([
      '/api/v1/public/imagens/p-9/miniatura',
      '/api/v1/public/imagens/b-1/miniatura',
    ]);
    for (const foto of fotos) {
      expect(foto.getAttribute('loading')).toBe('lazy');
      expect(foto.getAttribute('decoding')).toBe('async');
      expect(foto.getAttribute('alt')).toBe('');
      expect(foto.getAttribute('width')).toBe('56');
      expect(foto.getAttribute('height')).toBe('56');
    }
    expect(el.querySelectorAll('.item.com-foto').length).toBe(2);
  });

  it('com conexão e dado novo, não mostra o carimbo', async () => {
    const { backend, fixture, el } = await abrir();
    backend
      .expectOne('/api/v1/public/bancas?page=0&size=20')
      .flush(pagina([BANCA]), { headers: { Date: new Date().toUTCString() } });
    await assentar(fixture);
    expect(texto(el)).not.toContain('Atualizado em');
  });
});

describe('T-C2 página da banca', () => {
  async function abrirBanca(id = '5') {
    const ctx = preparar();
    const fixture = TestBed.createComponent(BancaPublica);
    fixture.componentRef.setInput('id', id);
    await assentar(fixture);
    return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('mostra boxes, WhatsApp (wa.me) e produtos com selo; indisponível fica marcado', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend.expectOne('/api/v1/public/bancas/5').flush({
      ...BANCA,
      descricao: 'Verduras da roça',
      whatsappComercial: '+5511988887777',
      produtos: [
        { id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
        { id: 2, nome: 'Couve', categoria: 'Hortifrúti', precoInfo: 'R$ 3,00', disponivel: false },
      ],
    });
    await assentar(fixture);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Banca da Maria');
    expect(texto(el)).toContain('Box 12 · Hortifrúti');
    const whatsapp = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
    // US-35: a conversa abre com o nome da banca.
    const href = whatsapp.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/5511988887777?text=')).toBe(true);
    expect(decodeURIComponent(href)).toContain('Banca da Maria');
    expect(whatsapp.textContent).toContain('Falar no WhatsApp');
    const selos = Array.from(el.querySelectorAll('app-selo-disponibilidade')).map((s) => s.textContent?.trim());
    expect(selos).toEqual(['Disponível', 'Indisponível']);
    expect(el.querySelectorAll('.indisponivel').length).toBe(1);
  });

  it('F2-S3: foto grande da banca no topo, com o nome, e miniatura de 80 px nos produtos com foto', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend.expectOne('/api/v1/public/bancas/5').flush({
      ...BANCA,
      fotoId: 'b-1',
      produtos: [
        { id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true, fotoId: 'p-1' },
        { id: 2, nome: 'Couve', categoria: 'Hortifrúti', disponivel: false },
      ],
    });
    await assentar(fixture);
    const topo = el.querySelector<HTMLImageElement>('img.foto-banca')!;
    expect(topo.getAttribute('src')).toBe('/api/v1/public/imagens/b-1');
    expect(topo.getAttribute('alt')).toBe('Foto da banca Banca da Maria');
    expect(topo.getAttribute('loading')).toBeNull();
    const miniaturas = Array.from(el.querySelectorAll<HTMLImageElement>('img.miniatura'));
    expect(miniaturas.map((f) => f.getAttribute('src'))).toEqual(['/api/v1/public/imagens/p-1/miniatura']);
    expect(miniaturas[0].getAttribute('loading')).toBe('lazy');
    expect(miniaturas[0].getAttribute('width')).toBe('80');
  });

  it('F2-S3: sem foto, nenhuma imagem', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend.expectOne('/api/v1/public/bancas/5').flush({
      ...BANCA,
      produtos: [{ id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true }],
    });
    await assentar(fixture);
    expect(el.querySelectorAll('img').length).toBe(0);
  });

  it('US-31: com reserva aceita mostra "Reservar produtos"; sem, explica', async () => {
    const aceita = await abrirBanca();
    aceita.backend.expectOne('/api/v1/public/bancas/5').flush({ ...BANCA, produtos: [], aceitaReserva: true });
    await assentar(aceita.fixture);
    const reservar = aceita.el.querySelector<HTMLAnchorElement>('a[href="/bancas/5/reservar"]')!;
    expect(reservar.textContent).toContain('Reservar produtos');
    expect(texto(aceita.el)).not.toContain('não está aceitando reservas');
    TestBed.resetTestingModule();

    const nega = await abrirBanca();
    nega.backend.expectOne('/api/v1/public/bancas/5').flush({ ...BANCA, produtos: [], aceitaReserva: false });
    await assentar(nega.fixture);
    expect(nega.el.querySelector('a[href="/bancas/5/reservar"]')).toBeNull();
    expect(texto(nega.el)).toContain('Esta banca não está aceitando reservas agora.');
  });

  it('sem WhatsApp, não mostra o botão', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend.expectOne('/api/v1/public/bancas/5').flush({ ...BANCA, produtos: [] });
    await assentar(fixture);
    expect(texto(el)).not.toContain('Falar no WhatsApp');
  });

  it('banca oculta ou inexistente: "Banca não encontrada" com link para a vitrine', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend
      .expectOne('/api/v1/public/bancas/5')
      .flush({ detail: 'Banca não encontrada.', codigo: 'BANCA_NAO_ENCONTRADA' }, { status: 404, statusText: 'Not Found' });
    await assentar(fixture);
    expect(texto(el)).toContain('Banca não encontrada');
    expect(el.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('sem conexão e nunca visitada: "Sem conexão. Tente novamente."', async () => {
    const { backend, fixture, el } = await abrirBanca();
    backend.expectOne('/api/v1/public/bancas/5').flush(null, { status: 504, statusText: 'Gateway Timeout' });
    await assentar(fixture);
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
  });
});

const aviso = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  titulo: `Aviso ${id}`,
  texto: `Texto do aviso ${id}\nsegunda linha`,
  publicadoEm: '2026-12-10T15:00:00Z',
  ...extra,
});

describe('T-C1 vitrine: avisos da feira (S8)', () => {
  it('sem avisos a seção não aparece', async () => {
    const { el } = await abrir();
    expect(texto(el)).not.toContain('Avisos da feira');
  });

  it('mostra os avisos recolhidos e "Ler" expande o texto no lugar, com quebra de linha', async () => {
    const { el, fixture } = await abrir({}, [aviso(1, { validoAte: '2026-12-20' }), aviso(2)]);
    expect(texto(el)).toContain('Avisos da feira');
    expect(texto(el)).toContain('Aviso 1');
    expect(texto(el)).toContain('Publicado em 10/12 · Válido até 20/12/2026');
    expect(texto(el)).not.toContain('Texto do aviso 1');
    const ler = botaoPorTexto(el, 'Ler');
    expect(ler.getAttribute('aria-expanded')).toBe('false');
    ler.click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Texto do aviso 1');
    expect(el.querySelector('#aviso-1')).not.toBeNull();
    expect(botaoPorTexto(el, 'Fechar').getAttribute('aria-expanded')).toBe('true');
  });

  it('mostra até 5 e "Mostrar mais avisos (N)" expande a lista no lugar', async () => {
    const { el, fixture } = await abrir({}, [1, 2, 3, 4, 5, 6, 7].map((i) => aviso(i)));
    expect(el.querySelectorAll('.aviso').length).toBe(5);
    botaoPorTexto(el, 'Mostrar mais avisos (2)').click();
    await estabilizar(fixture);
    expect(el.querySelectorAll('.aviso').length).toBe(7);
    expect(texto(el)).not.toContain('Mostrar mais avisos');
  });

  it('texto com HTML aparece como texto e não vira elemento', async () => {
    const { el, fixture } = await abrir({}, [aviso(1, { titulo: '<b>Atenção</b>', texto: '<script>alert(1)</script><img src=x>' })]);
    expect(el.querySelector('.aviso b')).toBeNull();
    expect(texto(el)).toContain('<b>Atenção</b>');
    botaoPorTexto(el, 'Ler').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('<script>alert(1)</script><img src=x>');
    expect(el.querySelector('.aviso script, .aviso img')).toBeNull();
  });

  it('se a chamada falhar, a vitrine segue inteira e a seção não aparece', async () => {
    const ctx = preparar();
    const fixture = TestBed.createComponent(Vitrine);
    await assentar(fixture);
    ctx.backend.expectOne('/api/v1/public/feira').flush(FEIRA);
    ctx.backend.expectOne('/api/v1/public/categorias').flush(CATEGORIAS);
    ctx.backend
      .expectOne('/api/v1/public/comunicados')
      .flush(null, { status: 500, statusText: 'Server Error' });
    ctx.backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).not.toContain('Avisos da feira');
    expect(texto(el)).toContain('Banca da Maria');
  });
});

describe('FI-S4 vitrine e banca por dia', () => {
  const SAMAMBAIA = { nome: 'Estacionamento de Samambaia', endereco: 'QS 1, Samambaia' };
  const FEIRA_COM_DATAS = {
    ...FEIRA,
    datas: [
      { data: '2027-04-14', diaSemana: 3, abertura: '07:00', fechamento: '13:00', local: { nome: 'Praça do Riacho Fundo' } },
      { data: '2027-04-15', diaSemana: 4, abertura: '07:00', fechamento: '13:00', local: SAMAMBAIA },
    ],
  };

  it('mostra "Todas as bancas" e um botão por data com o lugar; escolher a data vai para o endereço', async () => {
    const { backend, fixture, el, navegar } = await abrir({}, [], FEIRA_COM_DATAS);
    backend.expectOne('/api/v1/public/bancas?page=0&size=20').flush(pagina([BANCA]));
    await assentar(fixture);
    const grupo = el.querySelector('[aria-label="Dia da feira"]')!;
    const botoes = Array.from(grupo.querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(botoes).toEqual(['Todas as bancas', 'Qua 14/04 · Praça do Riacho Fundo', 'Qui 15/04 · Estacionamento de Samambaia']);
    expect(botaoPorTexto(el, 'Todas as bancas').getAttribute('aria-pressed')).toBe('true');
    botaoPorTexto(el, 'Qui 15/04 · Estacionamento de Samambaia').click();
    expect(navegar).toHaveBeenCalledWith([], { queryParams: { q: null, categoria: null, data: '2027-04-15' }, replaceUrl: true });
  });

  it('com a data no endereço pede só as bancas daquela data e, sem nenhuma, oferece ver todas', async () => {
    const { backend, fixture, el, navegar } = await abrir({ data: '2027-04-15' }, [], FEIRA_COM_DATAS);
    backend.expectOne('/api/v1/public/bancas?page=0&size=20&data=2027-04-15').flush(pagina([]));
    await assentar(fixture);
    expect(botaoPorTexto(el, 'Qui 15/04 · Estacionamento de Samambaia').getAttribute('aria-pressed')).toBe('true');
    expect(texto(el)).toContain('Nenhuma banca nesta data');
    botaoPorTexto(el, 'Ver todas as bancas').click();
    expect(navegar).toHaveBeenCalledWith([], { queryParams: { q: null, categoria: null, data: null }, replaceUrl: true });
  });

  it('data inválida no endereço é ignorada', async () => {
    const { backend } = await abrir({ data: 'amanha' }, [], FEIRA_COM_DATAS);
    backend.expectOne('/api/v1/public/bancas?page=0&size=20');
  });

  it('página da banca: "Onde encontrar" com os dias, o box de cada lugar, a próxima data e o mapa', async () => {
    const ctx = preparar();
    const fixture = TestBed.createComponent(BancaPublica);
    fixture.componentRef.setInput('id', '5');
    await assentar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    ctx.backend.expectOne('/api/v1/public/bancas/5').flush({
      ...BANCA,
      aceitaReserva: true,
      produtos: [],
      onde: [
        { diaSemana: 3, local: { nome: 'Praça do Riacho Fundo' }, boxes: [] },
        { diaSemana: 4, local: SAMAMBAIA, boxes: [{ numero: '12', setor: 'Hortifrúti' }], desde: '2027-04-15' },
      ],
      proximaData: { data: '2027-04-14', diaSemana: 3, abertura: '07:00', fechamento: '13:00', local: { nome: 'Praça do Riacho Fundo' } },
    });
    await assentar(fixture);
    expect(el.querySelector('#titulo-onde')?.textContent).toContain('Onde encontrar');
    expect(texto(el)).toContain('Próxima feira da banca: Quarta, 14/04/2027, das 07:00 às 13:00, Praça do Riacho Fundo');
    expect(texto(el)).toContain('Quinta: Estacionamento de Samambaia');
    expect(texto(el)).toContain('Box 12 · Hortifrúti');
    expect(texto(el)).toContain('A partir de 15/04/2027');
    const mapas = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[href^="https://www.google.com/maps/"]'));
    expect(mapas.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.google.com/maps/search/?api=1&query=QS%201%2C%20Samambaia',
    ]);
    // A lista antiga de boxes só aparece para a banca sem dias marcados.
    expect(el.querySelectorAll('.box').length).toBe(0);
  });

  it('box com posição mostra "Ver o box no mapa" na banca, com e sem dias marcados', async () => {
    const ctx = preparar();
    const fixture = TestBed.createComponent(BancaPublica);
    fixture.componentRef.setInput('id', '5');
    await assentar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    ctx.backend.expectOne('/api/v1/public/bancas/5').flush({
      ...BANCA,
      aceitaReserva: true,
      produtos: [],
      onde: [
        {
          diaSemana: 4,
          local: SAMAMBAIA,
          boxes: [
            { numero: '2', setor: 'Hortifrúti', latitude: -15.8765, longitude: -48.0987 },
            { numero: '3', setor: 'Hortifrúti' },
          ],
        },
      ],
    });
    await assentar(fixture);
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.mapa')).filter((a) =>
      a.textContent?.includes('Ver o box no mapa'),
    );
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.google.com/maps/search/?api=1&query=-15.8765%2C-48.0987',
    ]);
    // O mapa do endereço do lugar continua lá.
    expect(texto(el)).toContain('Ver no mapa (Estacionamento de Samambaia)');
  });
});

describe('link "Minhas reservas" (histórico do cliente, HC-18)', () => {
  function guardarUmaReserva() {
    gravarNoHistorico(
      daReservaCriada(
        { codigo: 'R7K2M9XP', estado: 'PENDENTE', diaFeira: '2026-12-21', retiradaHorario: '19:30', itens: [] },
        { id: 5, nome: 'Banca da Maria' },
      ),
    );
  }

  it('aparece na vitrine e na página da banca só com reserva guardada no aparelho, e some depois de limpar', async () => {
    preparar();
    let vitrine = TestBed.createComponent(Vitrine);
    await assentar(vitrine);
    expect(texto(vitrine.nativeElement)).not.toContain('Minhas reservas');
    vitrine.destroy();

    guardarUmaReserva();
    vitrine = TestBed.createComponent(Vitrine);
    await assentar(vitrine);
    expect(botaoPorTexto(vitrine.nativeElement, 'Minhas reservas').getAttribute('href')).toBe('/minhas-reservas');
    const banca = TestBed.createComponent(BancaPublica);
    banca.componentRef.setInput('id', '5');
    await assentar(banca);
    expect(botaoPorTexto(banca.nativeElement, 'Minhas reservas').getAttribute('href')).toBe('/minhas-reservas');

    limparHistorico(false);
    const depois = TestBed.createComponent(Vitrine);
    await assentar(depois);
    expect(texto(depois.nativeElement)).not.toContain('Minhas reservas');
  });
});
