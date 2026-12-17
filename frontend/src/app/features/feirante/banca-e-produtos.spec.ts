import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AoVivo, OpcoesDoCanal } from '../../core/ao-vivo/ao-vivo';
import { SessaoService } from '../../core/auth/sessao.service';
import { ConexaoService } from '../../core/conexao.service';
import { ArmazenamentoLocal, CHAVE_BANCA, CHAVE_PRODUTOS } from '../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { botaoPorTexto, campoPorRotulo, digitar, enviar, estabilizar, texto } from '../../../testing/ajudas';
import { MinhaBanca, SEM_CONEXAO_PARA_SALVAR } from './banca/minha-banca';
import { MeusProdutos } from './produtos/meus-produtos';
import { Produto } from './produtos/produto';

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

/** Canal ao vivo falso: guarda as opções para o teste simular o aviso do servidor. */
let canais: OpcoesDoCanal[] = [];
let fechados = 0;
const aoVivoFalso = {
  abrir: (o: OpcoesDoCanal) => (canais.push(o), { fechar: () => void fechados++ }),
};

async function abrir<T>(componente: Type<T>, entradas: Record<string, unknown> = {}) {
  localStorage.clear();
  canais = [];
  fechados = 0;
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AoVivo, useValue: aoVivoFalso }],
  });
  TestBed.inject(SessaoService).entrar({
    accessToken: tokenDe(7),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  const armazenamento = TestBed.inject(ArmazenamentoLocal);
  await armazenamento.limparTudo();
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(componente);
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  return {
    fixture,
    el,
    assentar,
    navegar,
    armazenamento,
    backend: TestBed.inject(HttpTestingController),
    conexao: TestBed.inject(ConexaoService),
    fila: TestBed.inject(FilaDeEnvio),
  };
}

const banca = (extra: object = {}) => ({
  id: 3,
  nome: 'Banca de Maria',
  visivelNaVitrine: false,
  motivoOculta: 'SEM_PRODUTOS',
  primeiraAbertura: true,
  ...extra,
});
const produto = (id: number, disponivel = true) => ({
  id,
  nome: `Produto ${id}`,
  categoriaId: 1,
  categoria: 'Hortifrúti',
  precoInfo: 'R$ 5,00',
  disponivel,
});

describe('T-F4 minha banca', () => {
  it('primeira abertura: dica do nome e motivo de não aparecer na vitrine', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    expect(texto(el)).toContain('Este nome aparece na vitrine. Troque se quiser.');
    expect(texto(el)).toContain('Cadastre um produto para sua banca aparecer na vitrine.');
  });

  it('suspenso pode editar e vê o aviso de banca oculta', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca({ motivoOculta: 'SUSPENSO', primeiraAbertura: false }));
    await assentar();
    expect(texto(el)).toContain('Sua banca não aparece na vitrine enquanto o cadastro estiver suspenso.');
    expect(texto(el)).not.toContain('Troque se quiser');
    expect((el.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('salva e mostra "Banca salva."', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    digitar(el, 'Nome da banca', 'Hortifrúti da Maria');
    enviar(el);
    const req = await pedido(backend, '/api/v1/feirante/banca', 'PUT');
    expect(req.request.body.nome).toBe('Hortifrúti da Maria');
    req.flush(banca({ nome: 'Hortifrúti da Maria', primeiraAbertura: false, visivelNaVitrine: true, motivoOculta: undefined }));
    await assentar();
    expect(texto(el)).toContain('Banca salva.');
    expect(texto(el)).toContain('Sua banca aparece na vitrine.');
  });

  it('nome vazio não chama a API', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    digitar(el, 'Nome da banca', '   ');
    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Informe o nome da banca.');
    backend.verify();
  });

  it('salvar sem conexão avisa que precisa de internet', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    enviar(el);
    (await pedido(backend, '/api/v1/feirante/banca', 'PUT')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain(SEM_CONEXAO_PARA_SALVAR);
  });

  it('sem conexão mostra a cópia guardada com "Atualizado em"', async () => {
    const { backend, el, assentar, armazenamento, fixture } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    expect((await armazenamento.lerDado(CHAVE_BANCA))?.associadoId).toBe(7);
    fixture.destroy();
    const outra = TestBed.createComponent(MinhaBanca);
    await estabilizar(outra);
    await folga();
    (await pedido(backend, '/api/v1/feirante/banca')).error(new ProgressEvent('error'));
    await folga();
    await estabilizar(outra);
    const el2 = outra.nativeElement as HTMLElement;
    expect(texto(el2)).toContain('Atualizado em');
    expect((el2.querySelector('#' + Array.from(el2.querySelectorAll('label')).find((l) => l.textContent?.trim() === 'Nome da banca')!.htmlFor) as HTMLInputElement).value).toBe('Banca de Maria');
    void el;
  });
});

describe('T-F4 minha banca: foto (F2-S3)', () => {
  it('mostra a seção "Foto da banca" e busca a foto salva só quando há foto', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca({ fotoId: 'f-1', primeiraAbertura: false }));
    await assentar();
    expect(texto(el)).toContain('Foto da banca');
    const foto = await pedido(backend, '/api/v1/feirante/banca/foto');
    expect(foto.request.responseType).toBe('blob');
    foto.flush(new Blob(['x'], { type: 'image/jpeg' }));
    await assentar();
    expect(el.querySelector('img[alt="Prévia da foto"]')).not.toBeNull();
    expect(texto(el)).toContain('Remover foto');
  });

  it('remover a foto da banca chama DELETE e guarda o fotoId novo na cópia do aparelho', async () => {
    const { backend, el, assentar, armazenamento } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca({ fotoId: 'f-1', primeiraAbertura: false }));
    await assentar();
    (await pedido(backend, '/api/v1/feirante/banca/foto')).flush(new Blob(['x'], { type: 'image/jpeg' }));
    await assentar();
    botaoPorTexto(el, 'Remover foto').click();
    (await pedido(backend, '/api/v1/feirante/banca/foto', 'DELETE')).flush(banca({ fotoId: null, primeiraAbertura: false }));
    await assentar();
    expect(texto(el)).toContain('Foto removida.');
    const guardada = await armazenamento.lerDado<{ fotoId?: string | null }>(CHAVE_BANCA);
    expect(guardada?.valor.fotoId).toBeNull();
  });
});

describe('T-F5 meus produtos', () => {
  it('lista vazia mostra "Nenhum produto cadastrado" e o link "Novo produto"', async () => {
    const { backend, el, assentar } = await abrir(MeusProdutos);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([]);
    await assentar();
    expect(texto(el)).toContain('Nenhum produto cadastrado');
    expect(el.querySelector('a[href="/produtos/novo"]')).not.toBeNull();
  });

  it('alternar envia PUT de disponibilidade e mostra "Enviado"', async () => {
    const { backend, el, assentar, fila } = await abrir(MeusProdutos);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true)]);
    await assentar();
    expect(texto(el)).toContain('Hortifrúti · R$ 5,00');
    const botao = el.querySelector<HTMLButtonElement>('app-alternar-disponibilidade button')!;
    expect(botao.getAttribute('aria-pressed')).toBe('true');
    botao.click();
    const req = await pedido(backend, '/api/v1/feirante/produtos/1/disponibilidade', 'PUT');
    expect(req.request.body).toEqual({ disponivel: false });
    await assentar();
    expect(el.querySelector('app-alternar-disponibilidade button')!.getAttribute('aria-pressed')).toBe('false');
    req.flush(produto(1, false));
    await assentar();
    expect(texto(el)).toContain('Enviado');
  });

  it('sem conexão a troca fica "Pendente de envio"', async () => {
    const { backend, el, assentar, fila, conexao } = await abrir(MeusProdutos);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true)]);
    await assentar();
    conexao.online.set(false);
    el.querySelector<HTMLButtonElement>('app-alternar-disponibilidade button')!.click();
    await assentar();
    expect(texto(el)).toContain('Pendente de envio');
    backend.expectNone('/api/v1/feirante/produtos/1/disponibilidade');
  });

  it('falha mostra o motivo, "Tentar de novo" e "Descartar"', async () => {
    const { backend, el, assentar, fila } = await abrir(MeusProdutos);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true)]);
    await assentar();
    el.querySelector<HTMLButtonElement>('app-alternar-disponibilidade button')!.click();
    (await pedido(backend, '/api/v1/feirante/produtos/1/disponibilidade', 'PUT')).flush(
      { detail: 'Produto não encontrado.' },
      { status: 404, statusText: 'Not Found' },
    );
    await assentar();
    expect(texto(el)).toContain('Este produto foi removido.');
    expect(texto(el)).toContain('Falhou. Toque para tentar de novo');
    botaoPorTexto(el, 'Descartar').click();
    await assentar();
    expect(texto(el)).not.toContain('Falhou');
    expect(el.querySelector('app-alternar-disponibilidade button')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('sem conexão usa a lista guardada', async () => {
    const { backend, assentar, armazenamento, fixture } = await abrir(MeusProdutos);
    await armazenamento.gravarDado(CHAVE_PRODUTOS, { associadoId: 7, valor: [produto(4)], gravadoEm: Date.now() - 1000 });
    (await pedido(backend, '/api/v1/feirante/produtos')).flush(null, { status: 504, statusText: 'Gateway Timeout' });
    await assentar();
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Produto 4');
    expect(texto(el)).toContain('Atualizado em');
  });
});

describe('aparelhos do mesmo feirante ao vivo: Produtos', () => {
  it('abre o canal do feirante, só reage ao aviso de banca e busca a lista sem piscar', async () => {
    const { backend, el, assentar, fila } = await abrir(MeusProdutos);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true), produto(2, true)]);
    await assentar();
    expect(canais).toHaveLength(1);
    expect(canais[0].url).toBe('/api/v1/feirante/banca/eventos');
    expect(canais[0].comToken).toBe(true);
    expect(canais[0].deveBuscar?.('banca-do-feirante-mudou', {})).toBe(true);
    expect(canais[0].deveBuscar?.('reserva-mudou', {})).toBe(false);

    // Outro aparelho marcou o produto 2 como indisponível.
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true), produto(2, false)]);
    await assentar();
    const botoes = el.querySelectorAll<HTMLButtonElement>('app-alternar-disponibilidade button');
    expect(botoes[0].getAttribute('aria-pressed')).toBe('true');
    expect(botoes[1].getAttribute('aria-pressed')).toBe('false');
    expect(texto(el)).not.toContain('Carregando');
  });

  it('se a busca do aviso falhar, a lista de agora fica e nenhum erro aparece', async () => {
    const { backend, el, assentar } = await abrir(MeusProdutos);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1)]);
    await assentar();
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/produtos')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('Produto 1');
    expect(texto(el)).not.toContain('Sem conexão');
  });

  it('o que está pendente neste aparelho continua "Pendente de envio" depois da busca', async () => {
    const { backend, el, assentar, fila, conexao } = await abrir(MeusProdutos);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true)]);
    await assentar();
    conexao.online.set(false);
    el.querySelector<HTMLButtonElement>('app-alternar-disponibilidade button')!.click();
    await assentar();
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1, true)]);
    await assentar();
    expect(texto(el)).toContain('Pendente de envio');
    expect(el.querySelector('app-alternar-disponibilidade button')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('fecha o canal ao sair da tela', async () => {
    const { backend, assentar, fixture } = await abrir(MeusProdutos);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1)]);
    await assentar();
    fixture.destroy();
    expect(fechados).toBe(1);
  });
});

describe('aparelhos do mesmo feirante ao vivo: Minha banca', () => {
  it('foto, Pix e situação na vitrine se atualizam sem recarregar', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    expect(canais[0].url).toBe('/api/v1/feirante/banca/eventos');
    expect(canais[0].deveBuscar?.('banca-do-feirante-mudou', {})).toBe(true);
    expect(canais[0].deveBuscar?.('reserva-mudou', {})).toBe(false);
    expect(texto(el)).toContain('Cadastre um produto para sua banca aparecer na vitrine.');

    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/banca')).flush(
      banca({ visivelNaVitrine: true, motivoOculta: undefined, primeiraAbertura: false, nome: 'Banca de Maria da Silva' }),
    );
    await assentar();
    expect(texto(el)).toContain('Sua banca aparece na vitrine.');
    expect(campoPorRotulo(el, 'Nome da banca').value).toBe('Banca de Maria da Silva');
    expect(texto(el)).not.toContain('mudaram em outro aparelho');
  });

  it('formulário mexido não é apagado: avisa que mudou em outro aparelho e o salvar vale o daqui', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    digitar(el, 'Nome da banca', 'Meu nome novo');
    await assentar();

    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca({ nome: 'Nome vindo do tablet', primeiraAbertura: false }));
    await assentar();
    expect(campoPorRotulo(el, 'Nome da banca').value).toBe('Meu nome novo');
    expect(texto(el)).toContain('Estes dados mudaram em outro aparelho. Salvar aqui vale a sua versão.');
    const regioes = Array.from(el.querySelectorAll('[role=status]'));
    expect(regioes.some((r) => r.textContent?.includes('mudaram em outro aparelho'))).toBe(true);

    enviar(el);
    const req = await pedido(backend, '/api/v1/feirante/banca', 'PUT');
    expect(req.request.body.nome).toBe('Meu nome novo');
    req.flush(banca({ nome: 'Meu nome novo', primeiraAbertura: false }));
    await assentar();
    expect(texto(el)).not.toContain('mudaram em outro aparelho');
  });

  it('se a busca do aviso falhar, a tela de agora fica', async () => {
    const { backend, el, assentar } = await abrir(MinhaBanca);
    (await pedido(backend, '/api/v1/feirante/banca')).flush(banca());
    await assentar();
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/banca')).error(new ProgressEvent('error'));
    await assentar();
    expect(campoPorRotulo(el, 'Nome da banca').value).toBe('Banca de Maria');
    expect(texto(el)).not.toContain('Sem conexão');
  });
});

describe('T-F6 produto', () => {
  const CATEGORIAS = [
    { id: 1, nome: 'Hortifrúti' },
    { id: 2, nome: 'Queijos' },
  ];

  it('novo produto: valida nome e categoria antes de chamar a API', async () => {
    const { backend, el, assentar } = await abrir(Produto);
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    await assentar();
    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Informe o nome do produto.');
    expect(texto(el)).toContain('Escolha uma categoria da lista.');
    backend.expectNone('/api/v1/feirante/produtos');
  });

  it('novo produto: cadastra e volta para a lista', async () => {
    const { backend, el, assentar, navegar } = await abrir(Produto);
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    await assentar();
    digitar(el, 'Nome do produto', 'Queijo minas');
    const select = el.querySelector<HTMLSelectElement>('select#categoria')!;
    select.value = '2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    enviar(el);
    const req = await pedido(backend, '/api/v1/feirante/produtos', 'POST');
    expect(req.request.body).toMatchObject({ nome: 'Queijo minas', categoriaId: 2 });
    req.flush(produto(9));
    await assentar();
    expect(navegar).toHaveBeenCalledWith('/produtos');
  });

  it('etapa 2 do Pix da banca: preço em número pede a unidade e vai junto', async () => {
    const { backend, el, assentar } = await abrir(Produto);
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    await assentar();
    digitar(el, 'Nome do produto', 'Tomate');
    const select = el.querySelector<HTMLSelectElement>('select#categoria')!;
    select.value = '1';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    digitar(el, 'Preço em número (opcional)', '8,50');
    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Escolha a unidade do preço.');
    backend.expectNone('/api/v1/feirante/produtos');
    const unidade = el.querySelector<HTMLSelectElement>('select#unidade')!;
    unidade.value = 'KG';
    unidade.dispatchEvent(new Event('change', { bubbles: true }));
    enviar(el);
    const req = await pedido(backend, '/api/v1/feirante/produtos', 'POST');
    expect(req.request.body).toMatchObject({ nome: 'Tomate', categoriaId: 1, preco: 8.5, unidade: 'KG' });
    req.flush(produto(9));
  });

  it('etapa 2 do Pix da banca: ao editar, mostra o preço e a unidade guardados', async () => {
    const { backend, el, assentar } = await abrir(Produto, { id: '1' });
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([{ ...produto(1), preco: 3, unidade: 'MACO' }]);
    await assentar();
    expect(campoPorRotulo(el, 'Preço em número (opcional)').value).toBe('3,00');
    expect(el.querySelector<HTMLSelectElement>('select#unidade')!.value).toBe('MACO');
  });

  it('nome repetido mostra o erro no campo', async () => {
    const { backend, el, assentar } = await abrir(Produto);
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    await assentar();
    digitar(el, 'Nome do produto', 'Alface');
    const select = el.querySelector<HTMLSelectElement>('select#categoria')!;
    select.value = '1';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    enviar(el);
    (await pedido(backend, '/api/v1/feirante/produtos', 'POST')).flush(
      { detail: 'Você já tem um produto com esse nome.', codigo: 'PRODUTO_JA_CADASTRADO' },
      { status: 409, statusText: 'Conflict' },
    );
    await assentar();
    expect(texto(el)).toContain('Você já tem um produto com esse nome.');
  });

  it('F2-S3: produto novo explica que a foto vem depois de salvar', async () => {
    const { backend, el, assentar } = await abrir(Produto);
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    await assentar();
    expect(texto(el)).toContain('Salve o produto para colocar a foto.');
    expect(el.querySelector('app-campo-foto')).toBeNull();
  });

  it('F2-S3: produto salvo tem "Foto do produto" e mostra a foto dele', async () => {
    const { backend, el, assentar } = await abrir(Produto, { id: '1' });
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([{ ...produto(1), fotoId: 'p-1' }]);
    await assentar();
    expect(texto(el)).toContain('Foto do produto');
    (await pedido(backend, '/api/v1/feirante/produtos/1/foto')).flush(new Blob(['x'], { type: 'image/jpeg' }));
    await assentar();
    expect(el.querySelector('img[alt="Prévia da foto"]')).not.toBeNull();
    expect(texto(el)).not.toContain('Salve o produto para colocar a foto.');
  });

  it('editar: remove depois de confirmar', async () => {
    const { backend, el, assentar, navegar } = await abrir(Produto, { id: '1' });
    (await pedido(backend, '/api/v1/public/categorias')).flush(CATEGORIAS);
    (await pedido(backend, '/api/v1/feirante/produtos')).flush([produto(1)]);
    await assentar();
    botaoPorTexto(el, 'Remover produto').click();
    await assentar();
    expect(texto(el)).toContain('Remover produto?');
    const confirmar = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Remover',
    )!;
    confirmar.click();
    (await pedido(backend, '/api/v1/feirante/produtos/1', 'DELETE')).flush(null);
    await assentar();
    expect(navegar).toHaveBeenCalledWith('/produtos');
  });
});
