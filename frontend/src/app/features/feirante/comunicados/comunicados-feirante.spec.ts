import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { ComunicadoDoFeirante } from '../../../core/http/api.service';
import { ArmazenamentoLocal, CHAVE_COMUNICADOS } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { SalvarArquivo } from '../../../shared/util/documento';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { Carteirinha } from '../carteirinha/carteirinha';
import { Comunicados } from './comunicados';
import { ComunicadosFeirante } from './comunicados-feirante';
import { FaixaComunicados } from './faixa-comunicados';

const LISTA = '/api/v1/feirante/comunicados';
const leitura = (id: number) => `${LISTA}/${id}/leitura`;

function tokenDe(associadoId: number): string {
  const corpo = btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '');
  return `cabecalho.${corpo}.assinatura`;
}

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

const com = (id: number, extra: Partial<ComunicadoDoFeirante> = {}): ComunicadoDoFeirante => ({
  id,
  titulo: `Comunicado ${id}`,
  texto: `Texto ${id}\nsegunda linha`,
  visibilidade: 'INTERNO',
  publicadoEm: '2026-12-10T15:00:00Z',
  validoAte: null,
  lido: false,
  ...extra,
});

async function preparar(associadoId = 7) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  TestBed.inject(SessaoService).entrar({
    accessToken: tokenDe(associadoId),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  const armazenamento = TestBed.inject(ArmazenamentoLocal);
  await armazenamento.limparTudo();
  const fila = TestBed.inject(FilaDeEnvio);
  await fila.iniciar(associadoId);
  return {
    armazenamento,
    fila,
    backend: TestBed.inject(HttpTestingController),
    conexao: TestBed.inject(ConexaoService),
    servico: TestBed.inject(ComunicadosFeirante),
  };
}

async function abrirTela(lista: ComunicadoDoFeirante[]) {
  const ctx = await preparar();
  const fixture = TestBed.createComponent(Comunicados);
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  (await pedido(ctx.backend, LISTA)).flush(lista);
  await assentar();
  return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement, assentar };
}

describe('T-F10 comunicados do feirante (S8)', () => {
  it('lista do mais recente ao mais antigo, com selos em texto e ícone, e "NOVO" só nos não lidos', async () => {
    const { el } = await abrirTela([
      com(2, { titulo: 'Recente', visibilidade: 'PUBLICO', validoAte: '2026-12-20' }),
      com(1, { titulo: 'Antigo', lido: true }),
    ]);
    const itens = Array.from(el.querySelectorAll('li.comunicado'));
    expect(itens.map((i) => i.querySelector('h2')?.textContent?.trim())).toEqual(['Recente', 'Antigo']);
    expect(itens[0].textContent).toContain('NOVO');
    expect(itens[0].textContent).toContain('PÚBLICO');
    expect(itens[0].textContent).toContain('Publicado em 10/12 · Válido até 20/12/2026');
    expect(itens[1].textContent).not.toContain('NOVO');
    expect(itens[1].textContent).toContain('SÓ ASSOCIADOS');
    expect(itens[1].textContent).not.toContain('Válido até');
    expect(el.querySelectorAll('app-selo-comunicado app-icone').length).toBe(3);
    expect(itens[0].classList.contains('novo')).toBe(true);
  });

  it('só ver a lista não marca como lido; "Ler" mostra o texto, marca na hora e envia a leitura', async () => {
    const { el, fixture, backend, assentar, servico } = await abrirTela([com(1)]);
    expect(texto(el)).not.toContain('Texto 1');
    expect(backend.match(leitura(1))).toEqual([]);
    const ler = botaoPorTexto(el, 'Ler');
    // O rótulo já diz a ação (Ler/Fechar): sem aria-expanded, o leitor não repete o estado (UX-009).
    expect(ler.hasAttribute('aria-expanded')).toBe(false);
    ler.click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Texto 1');
    expect(el.querySelector('#texto-1')).not.toBeNull();
    expect(servico.novos()).toBe(0);
    expect(texto(el)).not.toContain('NOVO');
    const envio = await pedido(backend, leitura(1), 'POST');
    envio.flush(null, { status: 204, statusText: 'No Content' });
    await assentar();
    // Fechar não desmarca.
    botaoPorTexto(el, 'Fechar').click();
    await estabilizar(fixture);
    expect(texto(el)).not.toContain('Texto 1');
    expect(servico.novos()).toBe(0);
  });

  it('o texto com HTML aparece como texto e nunca vira elemento', async () => {
    const { el, fixture } = await abrirTela([
      com(1, { titulo: '<i>Oi</i>', texto: '<script>alert(1)</script><img src=x onerror=alert(2)>', lido: true }),
    ]);
    botaoPorTexto(el, 'Ler').click();
    await estabilizar(fixture);
    expect(el.querySelector('.comunicado i, .comunicado script, .comunicado img')).toBeNull();
    expect(texto(el)).toContain('<script>alert(1)</script><img src=x onerror=alert(2)>');
    expect(texto(el)).toContain('<i>Oi</i>');
  });

  it('estado vazio', async () => {
    const { el } = await abrirTela([]);
    expect(texto(el)).toContain('Nenhum comunicado no momento.');
  });

  it('sem rede, abre do aparelho com "Atualizado em", marca como lido provisoriamente e enfileira', async () => {
    const { armazenamento, backend, conexao, fila } = await preparar();
    await armazenamento.gravarDado(CHAVE_COMUNICADOS, { associadoId: 7, valor: [com(1)], gravadoEm: Date.now() - 60_000 });
    conexao.online.set(false);
    const fixture = TestBed.createComponent(Comunicados);
    const el = fixture.nativeElement as HTMLElement;
    await estabilizar(fixture);
    (await pedido(backend, LISTA)).error(new ProgressEvent('error'));
    await folga();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Atualizado em');
    expect(texto(el)).toContain('Comunicado 1');
    botaoPorTexto(el, 'Ler').click();
    await folga();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Texto 1');
    expect(fila.idsDeLeituraNaFila()).toEqual([1]);
    expect(backend.match(leitura(1))).toEqual([]);
    // A cópia do aparelho já guarda a marca, com o carimbo antigo.
    const guardado = await armazenamento.lerDado<ComunicadoDoFeirante[]>(CHAVE_COMUNICADOS);
    expect(guardado?.valor[0].lido).toBe(true);

    // A conexão volta: o servidor registra a leitura.
    conexao.online.set(true);
    const envio = await pedido(backend, leitura(1), 'POST');
    envio.flush(null, { status: 204, statusText: 'No Content' });
    await folga();
    expect(fila.pendentes()).toBe(0);
  });

  it('sem rede e sem cópia: "Sem conexão. Tente novamente."', async () => {
    const { backend } = await preparar();
    const fixture = TestBed.createComponent(Comunicados);
    await estabilizar(fixture);
    (await pedido(backend, LISTA)).error(new ProgressEvent('error'));
    await folga();
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement as HTMLElement)).toContain('Sem conexão. Tente novamente.');
  });

  it('uma marca ainda na fila vale como lida quando o servidor devolve a lista de novo', async () => {
    const { servico, backend, fila, conexao } = await preparar();
    conexao.online.set(false);
    await fila.marcarComunicadoLido(1);
    conexao.online.set(true);
    const carregando = servico.carregar();
    (await pedido(backend, LISTA)).flush([com(1), com(2)]);
    await carregando;
    expect(servico.lista()?.map((c) => c.lido)).toEqual([true, false]);
    expect(servico.novos()).toBe(1);
  });

  it('dois pedidos de lista ao mesmo tempo (layout e tela) viram uma leitura só', async () => {
    const { servico, backend } = await preparar();
    const primeiro = servico.carregar();
    const segundo = servico.carregar();
    await folga();
    const pedidos = backend.match((r) => r.url === LISTA && r.method === 'GET');
    expect(pedidos.length).toBe(1);
    pedidos[0].flush([com(1), com(2, { lido: true })]);
    await Promise.all([primeiro, segundo]);
    expect(servico.novos()).toBe(1);

    // Terminada a leitura, um novo pedido vai ao servidor de novo.
    const depois = servico.carregar();
    (await pedido(backend, LISTA)).flush([com(1, { lido: true }), com(2, { lido: true })]);
    await depois;
    expect(servico.novos()).toBe(0);
  });

  it('a cópia some quando o feirante sai (limpar) e não passa para outro feirante', async () => {
    const { servico, armazenamento, backend, fila } = await preparar();
    const carregando = servico.carregar();
    (await pedido(backend, LISTA)).flush([com(1)]);
    await carregando;
    expect((await armazenamento.lerDado(CHAVE_COMUNICADOS))?.associadoId).toBe(7);

    servico.limpar();
    expect(servico.lista()).toBeNull();
    await fila.limpar();
    expect(await armazenamento.lerDado(CHAVE_COMUNICADOS)).toBeNull();
  });

  it('a cópia de outro feirante não aparece sem rede: entrar com outro apaga tudo', async () => {
    const { armazenamento, fila } = await preparar(7);
    await armazenamento.gravarDado(CHAVE_COMUNICADOS, { associadoId: 7, valor: [com(1)], gravadoEm: Date.now() });
    await fila.iniciar(8);
    expect(await armazenamento.lerDado(CHAVE_COMUNICADOS)).toBeNull();
  });
});

describe('T-F10 documento do comunicado (F2-S6)', () => {
  it('"Baixar documento (PDF, ...)" só no comunicado com PDF; baixa sem abrir o texto e sem marcar como lido', async () => {
    const { el, backend, assentar, servico } = await abrirTela([com(2, { documentoTamanhoBytes: 1_258_291 }), com(1)]);
    const salvar = vi.spyOn(TestBed.inject(SalvarArquivo), 'salvar').mockImplementation(() => undefined);
    const itens = el.querySelectorAll<HTMLElement>('li.comunicado');
    expect(texto(itens[0])).toContain('Baixar documento (PDF, 1,2 MB)');
    expect(texto(itens[1])).not.toContain('Baixar documento');

    botaoPorTexto(itens[0], 'Baixar documento').click();
    const pdf = new Blob(['%PDF-1.4 %%EOF'], { type: 'application/pdf' });
    const download = await pedido(backend, `${LISTA}/2/documento`);
    expect(download.request.responseType).toBe('blob');
    download.flush(pdf);
    await assentar();
    expect(salvar).toHaveBeenCalledWith(pdf, 'comunicado-2.pdf');
    expect(texto(el)).not.toContain('Texto 2');
    expect(servico.novos()).toBe(2);
    expect(backend.match(leitura(2))).toEqual([]);
  });

  it('sem rede, avisa que baixar o documento precisa de internet e não pede nada', async () => {
    const { el, backend, conexao, assentar } = await abrirTela([com(1, { documentoTamanhoBytes: 2048 })]);
    conexao.online.set(false);
    botaoPorTexto(el, 'Baixar documento').click();
    await assentar();
    expect(texto(el)).toContain('Sem conexão. Para baixar o documento é preciso internet.');
    expect(backend.match(`${LISTA}/1/documento`)).toEqual([]);
  });

  it('documento que saiu (404) vira "O documento não está mais disponível."', async () => {
    const { el, backend, assentar } = await abrirTela([com(1, { documentoTamanhoBytes: 2048 })]);
    botaoPorTexto(el, 'Baixar documento').click();
    (await pedido(backend, `${LISTA}/1/documento`)).flush(new Blob(['{}']), { status: 404, statusText: 'Not Found' });
    await assentar();
    expect(texto(el)).toContain('O documento não está mais disponível.');
  });
});

describe('faixa de comunicados novos (S8)', () => {
  async function abrirFaixa(lista: ComunicadoDoFeirante[]) {
    const ctx = await preparar();
    const fixture = TestBed.createComponent(FaixaComunicados);
    const el = fixture.nativeElement as HTMLElement;
    const assentar = async () => {
      await estabilizar(fixture);
      await folga();
      await estabilizar(fixture);
    };
    const carregando = ctx.servico.carregar();
    (await pedido(ctx.backend, LISTA)).flush(lista);
    await carregando;
    await assentar();
    return { ...ctx, fixture, el, assentar };
  }

  it('"Você tem 1 comunicado novo." no singular, com o link e região status', async () => {
    const { el } = await abrirFaixa([com(1), com(2, { lido: true })]);
    expect(texto(el)).toContain('Você tem 1 comunicado novo.');
    expect(el.querySelector('a[href="/comunicados"]')?.textContent?.trim()).toBe('Ler comunicados');
    expect(el.querySelector('app-faixa-aviso')?.getAttribute('role')).toBe('status');
  });

  it('"Você tem N comunicados novos." no plural', async () => {
    const { el } = await abrirFaixa([com(1), com(2), com(3, { lido: true })]);
    expect(texto(el)).toContain('Você tem 2 comunicados novos.');
  });

  it('some quando não há não lidos e some ao ler o último', async () => {
    const { el, servico, assentar, backend } = await abrirFaixa([com(1)]);
    expect(texto(el)).toContain('Você tem 1 comunicado novo.');
    const marcando = servico.marcarLido(1);
    (await pedido(backend, leitura(1), 'POST')).flush(null, { status: 204, statusText: 'No Content' });
    await marcando;
    await assentar();
    expect(el.querySelector('app-faixa-aviso')).toBeNull();
  });

  it('o feirante suspenso também vê a faixa (a lista não depende do status)', async () => {
    const { el } = await abrirFaixa([com(1)]);
    expect(el.querySelector('app-faixa-aviso')).not.toBeNull();
  });
});

describe('cartão de comunicados na Carteirinha (S8)', () => {
  async function abrirCarteirinha(lista: ComunicadoDoFeirante[]) {
    const ctx = await preparar();
    ctx.servico.lista.set(lista);
    const fixture = TestBed.createComponent(Carteirinha);
    await estabilizar(fixture);
    (await pedido(ctx.backend, '/api/v1/feirante/carteirinha')).flush({
      nome: 'Maria Feirante',
      telefone: '+5511987654321',
      status: 'ativo',
      boxes: [],
      atualizadoEm: new Date().toISOString(),
    });
    await folga();
    await estabilizar(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra a contagem de novos, no singular e no plural', async () => {
    expect(texto(await abrirCarteirinha([com(1), com(2, { lido: true })]))).toContain('Comunicados 1 novo');
  });

  it('mostra "Nenhum novo" quando está tudo lido e leva à tela de comunicados', async () => {
    const el = await abrirCarteirinha([com(1, { lido: true })]);
    expect(texto(el)).toContain('Comunicados Nenhum novo');
    expect(el.querySelector('a[href="/comunicados"]')).not.toBeNull();
  });

  it('plural', async () => {
    expect(texto(await abrirCarteirinha([com(1), com(2)]))).toContain('Comunicados 2 novos');
  });
});
