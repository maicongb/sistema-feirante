import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, digitar, estabilizar, texto } from '../../../../testing/ajudas';
import { SalvarArquivo } from '../../../shared/util/documento';
import { AVISO_DO_DOCUMENTO, ComunicadosDiretoria, DOCUMENTO_NAO_ENVIADO } from './comunicados-diretoria';

const LISTA = '/api/v1/admin/comunicados?page=0&size=20';

const item = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  titulo: `Comunicado ${id}`,
  texto: `Texto ${id}`,
  visibilidade: 'INTERNO',
  publicadoEm: '2026-12-10T15:00:00Z',
  validoAte: null,
  situacao: 'VIGENTE',
  leituras: 3,
  totalAssociados: 10,
  ...extra,
});
const pagina = (content: unknown[], totalElements = content.length) => ({ content, page: 0, size: 20, totalElements });

async function rodar(fixture: ComponentFixture<unknown>): Promise<void> {
  await estabilizar(fixture);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture);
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

async function abrir(primeira: object = pagina([])) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(ComunicadosDiretoria);
  await estabilizar(fixture);
  (await pedido(backend, LISTA)).flush(primeira);
  await rodar(fixture);
  return { backend, fixture, el: fixture.nativeElement as HTMLElement };
}

function submeter(el: HTMLElement): void {
  el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

function marcarPublico(el: HTMLElement): void {
  el.querySelector<HTMLInputElement>('input[value="PUBLICO"]')!.click();
}

describe('T-A10 comunicados da Diretoria (S8)', () => {
  it('lista com selos de público e situação em texto e ícone, datas e "Lido por N de M"', async () => {
    const { el } = await abrir(
      pagina([
        item(1, { validoAte: '2026-12-20' }),
        item(2, { situacao: 'VENCIDO', visibilidade: 'PUBLICO', validoAte: '2026-12-01' }),
        item(3, { situacao: 'RETIRADO' }),
      ]),
    );
    const itens = Array.from(el.querySelectorAll<HTMLElement>('li.comunicado')).map((i) => ({
      textContent: texto(i),
      querySelectorAll: i.querySelectorAll.bind(i),
    }));
    expect(itens[0].textContent).toContain('SÓ ASSOCIADOS');
    expect(itens[0].textContent).toContain('VIGENTE');
    expect(itens[0].textContent).toContain('Publicado em 10/12 · Válido até 20/12/2026');
    expect(itens[0].textContent).toContain('Lido por 3 de 10 associados');
    expect(itens[1].textContent).toContain('PÚBLICO');
    expect(itens[1].textContent).toContain('VENCIDO');
    expect(itens[2].textContent).toContain('RETIRADO');
    expect(itens[2].textContent).toContain('Sem validade');
    expect(el.querySelectorAll('app-selo-comunicado app-icone').length).toBe(6);
    // Retirado não tem "Editar" nem "Retirar"; interno tem "Ver quem não leu" (F2-S10), público não.
    expect(itens[2].querySelectorAll('button').length).toBe(1);
    expect(itens[2].textContent).toContain('Ver quem não leu');
    expect(itens[0].querySelectorAll('button').length).toBe(3);
    expect(itens[1].textContent).not.toContain('Ver quem não leu');
  });

  it('F2-S10: "Ver quem não leu" abre e fecha o painel de leitura do comunicado interno', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1), item(2, { visibilidade: 'PUBLICO' })]));
    const botao = botaoPorTexto(el, 'Ver quem não leu');
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    expect(botao.hasAttribute('aria-controls')).toBe(false);
    botao.click();
    await rodar(fixture);
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.textContent).toContain('Fechar a leitura');
    expect(botao.getAttribute('aria-controls')).toBe('painel-leitura-1');
    (await pedido(backend, '/api/v1/admin/comunicados/1/leitura')).flush({
      comunicadoId: 1,
      titulo: 'Comunicado 1',
      situacao: 'VIGENTE',
      lidos: 3,
      total: 4,
      naoLeram: [{ associadoId: 9, nome: 'Ana Souza', telefone: '+5561987654321' }],
    });
    await rodar(fixture);
    const painel = el.querySelector<HTMLElement>('#painel-leitura-1')!;
    expect(texto(painel)).toContain('Lido por 3 de 4 associados');
    expect(texto(painel)).toContain('Ana Souza');
    botaoPorTexto(el, 'Fechar a leitura').click();
    await rodar(fixture);
    expect(el.querySelector('app-painel-de-leitura')).toBeNull();
    expect(botao.getAttribute('aria-expanded')).toBe('false');
    backend.expectNone('/api/v1/admin/comunicados/2/leitura');
  });

  it('os filtros pedem a situação certa ao servidor', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1)]));
    expect(el.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe('Todos');
    for (const [rotulo, situacao] of [['Vigentes', 'VIGENTE'], ['Vencidos', 'VENCIDO'], ['Retirados', 'RETIRADO']]) {
      botaoPorTexto(el, rotulo).click();
      (await pedido(backend, `/api/v1/admin/comunicados?page=0&size=20&situacao=${situacao}`)).flush(pagina([]));
      await rodar(fixture);
      expect(el.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe(rotulo);
    }
    expect(texto(el)).toContain('Nenhum comunicado aqui.');
  });

  it('"Ver mais" traz a próxima página', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1)], 2));
    botaoPorTexto(el, 'Ver mais').click();
    (await pedido(backend, '/api/v1/admin/comunicados?page=1&size=20')).flush({ ...pagina([item(2)], 2), page: 1 });
    await rodar(fixture);
    expect(el.querySelectorAll('li.comunicado').length).toBe(2);
    expect(texto(el)).not.toContain('Ver mais');
  });

  it('formulário: validações em português, contadores e foco no primeiro erro', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    expect(texto(el)).toContain('0 de 120 letras');
    expect(texto(el)).toContain('0 de 2000 letras');
    expect(texto(el)).toContain('Vale durante esse dia.');
    submeter(el);
    await rodar(fixture);
    expect(texto(el)).toContain('Escreva um título.');
    expect(texto(el)).toContain('Escreva o texto.');
    digitar(el, 'Título', 'a'.repeat(121));
    digitar(el, 'Texto', 'b'.repeat(2001));
    submeter(el);
    await rodar(fixture);
    expect(texto(el)).toContain('O título passa de 120 letras.');
    expect(texto(el)).toContain('O texto passa de 2000 letras.');
    backend.expectNone('/api/v1/admin/comunicados');
  });

  it('"Todo mundo" mostra o aviso de dado pessoal; "Só associados" não', async () => {
    const { fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    expect(texto(el)).not.toContain('Qualquer pessoa vai poder ler.');
    marcarPublico(el);
    await rodar(fixture);
    expect(texto(el)).toContain('Qualquer pessoa vai poder ler. Não escreva telefone, endereço ou outro dado pessoal.');
  });

  it('publicar manda o corpo certo, mostra "Comunicado publicado." e recarrega a lista', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    digitar(el, 'Título', '  Feira fechada  ');
    digitar(el, 'Texto', 'Não abriremos dia 25.');
    campoPorRotulo(el, 'Validade (opcional)').value = '2026-12-24';
    campoPorRotulo(el, 'Validade (opcional)').dispatchEvent(new Event('input', { bubbles: true }));
    submeter(el);
    const envio = await pedido(backend, '/api/v1/admin/comunicados', 'POST');
    expect(envio.request.body).toEqual({
      titulo: 'Feira fechada',
      texto: 'Não abriremos dia 25.',
      visibilidade: 'INTERNO',
      validoAte: '2026-12-24',
    });
    envio.flush(item(9), { status: 201, statusText: 'Created' });
    (await pedido(backend, LISTA)).flush(pagina([item(9, { titulo: 'Feira fechada' })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado publicado.');
    expect(texto(el)).toContain('Feira fechada');
    expect(el.querySelector('form')).toBeNull();
  });

  it('erro 400 do servidor vira mensagem junto do campo', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    digitar(el, 'Título', 'Aviso');
    digitar(el, 'Texto', 'Texto');
    submeter(el);
    (await pedido(backend, '/api/v1/admin/comunicados', 'POST')).flush(
      { codigo: 'VALIDACAO', detail: 'Confira os campos e tente de novo.', campos: { validoAte: 'A data de validade já passou.' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await rodar(fixture);
    expect(texto(el)).toContain('A data de validade já passou.');
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('editar preenche o formulário; manter "Só associados" salva sem diálogo', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1, { validoAte: '2026-12-20' })]));
    botaoPorTexto(el, 'Editar').click();
    await rodar(fixture);
    expect(campoPorRotulo(el, 'Título').value).toBe('Comunicado 1');
    expect(campoPorRotulo(el, 'Validade (opcional)').value).toBe('2026-12-20');
    expect(texto(el)).toContain('Editar comunicado');
    digitar(el, 'Título', 'Novo título');
    submeter(el);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    const envio = await pedido(backend, '/api/v1/admin/comunicados/1', 'PUT');
    expect(envio.request.body).toMatchObject({ titulo: 'Novo título', visibilidade: 'INTERNO', validoAte: '2026-12-20' });
    envio.flush(item(1, { titulo: 'Novo título' }));
    (await pedido(backend, LISTA)).flush(pagina([item(1, { titulo: 'Novo título' })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado salvo.');
  });

  it('mudar de "Só associados" para "Todo mundo" pede confirmação antes de salvar; cancelar não envia', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1)]));
    botaoPorTexto(el, 'Editar').click();
    await rodar(fixture);
    marcarPublico(el);
    await rodar(fixture);
    submeter(el);
    await rodar(fixture);
    const dialogo = el.querySelector('[role="dialog"]')!;
    expect(dialogo.textContent).toContain('Este comunicado vai passar a aparecer na vitrine, para qualquer pessoa. Continuar?');
    backend.expectNone('/api/v1/admin/comunicados/1');
    botaoPorTexto(dialogo as HTMLElement, 'Cancelar').click();
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    backend.expectNone('/api/v1/admin/comunicados/1');

    submeter(el);
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]') as HTMLElement, 'Continuar').click();
    const envio = await pedido(backend, '/api/v1/admin/comunicados/1', 'PUT');
    expect(envio.request.body).toMatchObject({ visibilidade: 'PUBLICO' });
    envio.flush(item(1, { visibilidade: 'PUBLICO' }));
    (await pedido(backend, LISTA)).flush(pagina([item(1, { visibilidade: 'PUBLICO' })]));
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('retirar pede confirmação com o título; confirmar chama DELETE e recarrega', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1, { titulo: 'Reunião geral' })]));
    botaoPorTexto(el, 'Retirar').click();
    await rodar(fixture);
    const dialogo = el.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialogo.textContent).toContain('Retirar o comunicado “Reunião geral”? Ele some agora para todos.');
    botaoPorTexto(dialogo, 'Retirar').click();
    (await pedido(backend, '/api/v1/admin/comunicados/1', 'DELETE')).flush(null, { status: 204, statusText: 'No Content' });
    (await pedido(backend, LISTA)).flush(pagina([item(1, { situacao: 'RETIRADO' })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado retirado.');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(texto(el)).toContain('RETIRADO');
  });

  it('retirar com 404 fecha o diálogo e recarrega a lista; cancelar não chama nada', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1)]));
    botaoPorTexto(el, 'Retirar').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]') as HTMLElement, 'Cancelar').click();
    await rodar(fixture);
    backend.expectNone('/api/v1/admin/comunicados/1');
    botaoPorTexto(el, 'Retirar').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]') as HTMLElement, 'Retirar').click();
    (await pedido(backend, '/api/v1/admin/comunicados/1', 'DELETE')).flush(
      { codigo: 'COMUNICADO_NAO_ENCONTRADO', detail: 'Comunicado não encontrado.' },
      { status: 404, statusText: 'Not Found' },
    );
    (await pedido(backend, LISTA)).flush(pagina([]));
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('editar um retirado (409) mostra a mensagem do servidor no formulário', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1)]));
    botaoPorTexto(el, 'Editar').click();
    await rodar(fixture);
    submeter(el);
    (await pedido(backend, '/api/v1/admin/comunicados/1', 'PUT')).flush(
      { codigo: 'COMUNICADO_RETIRADO', detail: 'Este comunicado foi retirado e não pode ser editado.' },
      { status: 409, statusText: 'Conflict' },
    );
    await rodar(fixture);
    expect(texto(el)).toContain('Este comunicado foi retirado e não pode ser editado.');
  });

  it('falha ao carregar a lista mostra o erro e "Tentar de novo"', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ComunicadosDiretoria);
    await estabilizar(fixture);
    (await pedido(backend, LISTA)).error(new ProgressEvent('error'));
    await rodar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    botaoPorTexto(el, 'Tentar de novo').click();
    (await pedido(backend, LISTA)).flush(pagina([item(1)]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado 1');
  });
});

const PDF = '%PDF-1.4\n1 0 obj\n<< >>\nendobj\ntrailer\n<< >>\n%%EOF\n';

async function escolherPdf(fixture: ComponentFixture<unknown>, el: HTMLElement, arquivo: File): Promise<void> {
  const campo = el.querySelector<HTMLInputElement>('input[type="file"][aria-label="Escolher arquivo PDF"]')!;
  Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
  campo.dispatchEvent(new Event('change'));
  // A conferência lê o começo do arquivo, o que leva alguns ciclos.
  for (let i = 0; i < 20; i++) {
    await rodar(fixture);
  }
}

describe('T-A10 documento em PDF do comunicado (F2-S6)', () => {
  it('o formulário mostra o aviso; o aparelho recusa o que não é PDF e o que passa de 5 MB', async () => {
    const { fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    expect(texto(el)).toContain('Documento em PDF (opcional)');
    expect(texto(el)).toContain(AVISO_DO_DOCUMENTO);
    const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(campo.getAttribute('aria-label')).toBe('Escolher arquivo PDF');
    expect(campo.accept).toContain('application/pdf');

    await escolherPdf(fixture, el, new File(['não sou PDF'], 'ata.pdf', { type: 'application/pdf' }));
    expect(texto(el)).toContain('Esse arquivo não é um PDF. Escolha um arquivo PDF.');
    expect(texto(el)).not.toContain('PDF escolhido');

    const grande = new File([PDF], 'grande.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 5_242_881 });
    await escolherPdf(fixture, el, grande);
    expect(texto(el)).toContain('O documento passa de 5 MB. Escolha um PDF menor.');

    await escolherPdf(fixture, el, new File([PDF], 'ata.pdf', { type: 'application/pdf' }));
    expect(texto(el)).toContain('PDF escolhido: ata.pdf (1 KB)');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    botaoPorTexto(el, 'Desfazer escolha').click();
    await rodar(fixture);
    expect(texto(el)).not.toContain('PDF escolhido');
  });

  it('publica o texto e depois envia o PDF; a lista mostra "Baixar documento (PDF, ...)"', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    digitar(el, 'Título', 'Ata da assembleia');
    digitar(el, 'Texto', 'Segue a ata.');
    const arquivo = new File([PDF], 'ata.pdf', { type: 'application/pdf' });
    await escolherPdf(fixture, el, arquivo);
    submeter(el);
    (await pedido(backend, '/api/v1/admin/comunicados', 'POST')).flush(item(9), { status: 201, statusText: 'Created' });
    const envio = await pedido(backend, '/api/v1/admin/comunicados/9/documento', 'PUT');
    expect(envio.request.body).toBe(arquivo);
    expect(envio.request.headers.get('Content-Type')).toBe('application/pdf');
    envio.flush(item(9, { documentoTamanhoBytes: 870_400 }));
    (await pedido(backend, LISTA)).flush(pagina([item(9, { documentoTamanhoBytes: 870_400 })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado publicado.');
    expect(texto(el)).toContain('Baixar documento (PDF, 850 KB)');
  });

  it('se o PDF falha depois do texto, o formulário fica como edição e "Salvar" tenta de novo sem publicar outro', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Novo comunicado').click();
    await rodar(fixture);
    digitar(el, 'Título', 'Ata');
    digitar(el, 'Texto', 'Segue a ata.');
    await escolherPdf(fixture, el, new File([PDF], 'ata.pdf', { type: 'application/pdf' }));
    submeter(el);
    (await pedido(backend, '/api/v1/admin/comunicados', 'POST')).flush(item(9), { status: 201, statusText: 'Created' });
    (await pedido(backend, '/api/v1/admin/comunicados/9/documento', 'PUT')).error(new ProgressEvent('error'), {
      status: 0,
      statusText: 'Unknown Error',
    });
    (await pedido(backend, LISTA)).flush(pagina([item(9)]));
    await rodar(fixture);
    expect(texto(el)).toContain(DOCUMENTO_NAO_ENVIADO);
    expect(texto(el)).toContain('Editar comunicado');
    expect(texto(el)).toContain('PDF escolhido: ata.pdf');

    submeter(el);
    expect(backend.match((r) => r.method === 'POST')).toHaveLength(0);
    (await pedido(backend, '/api/v1/admin/comunicados/9', 'PUT')).flush(item(9));
    (await pedido(backend, '/api/v1/admin/comunicados/9/documento', 'PUT')).flush(item(9, { documentoTamanhoBytes: 100 }));
    (await pedido(backend, LISTA)).flush(pagina([item(9, { documentoTamanhoBytes: 100 })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado salvo.');
  });

  it('editar um comunicado com PDF mostra o tamanho; "Remover documento" tira ao salvar e "Manter documento" desfaz', async () => {
    const { backend, fixture, el } = await abrir(pagina([item(1, { documentoTamanhoBytes: 1_258_291 })]));
    botaoPorTexto(el, 'Editar').click();
    await rodar(fixture);
    expect(texto(el)).toContain('PDF anexado (1,2 MB)');
    botaoPorTexto(el, 'Remover documento').click();
    await rodar(fixture);
    expect(texto(el)).toContain('O documento vai ser removido ao salvar.');
    botaoPorTexto(el, 'Manter documento').click();
    await rodar(fixture);
    expect(texto(el)).toContain('PDF anexado (1,2 MB)');
    botaoPorTexto(el, 'Remover documento').click();
    await rodar(fixture);
    submeter(el);
    (await pedido(backend, '/api/v1/admin/comunicados/1', 'PUT')).flush(item(1, { documentoTamanhoBytes: 1_258_291 }));
    (await pedido(backend, '/api/v1/admin/comunicados/1/documento', 'DELETE')).flush(item(1));
    (await pedido(backend, LISTA)).flush(pagina([item(1)]));
    await rodar(fixture);
    expect(texto(el)).toContain('Comunicado salvo.');
    expect(texto(el)).not.toContain('Baixar documento');
  });

  it('com PDF, passar para "Todo mundo" avisa que o documento também vai para a vitrine', async () => {
    const { fixture, el } = await abrir(pagina([item(1, { documentoTamanhoBytes: 2048 })]));
    botaoPorTexto(el, 'Editar').click();
    await rodar(fixture);
    marcarPublico(el);
    submeter(el);
    await rodar(fixture);
    expect(texto(el)).toContain('Este comunicado e o PDF anexado vão passar a aparecer na vitrine');
  });

  it('"Baixar documento" entrega comunicado-{id}.pdf; vencido mostra que ninguém baixa; 404 vira mensagem', async () => {
    const { backend, fixture, el } = await abrir(
      pagina([item(1, { documentoTamanhoBytes: 2048 }), item(2, { situacao: 'VENCIDO', documentoTamanhoBytes: 2048 })]),
    );
    const salvar = vi.spyOn(TestBed.inject(SalvarArquivo), 'salvar').mockImplementation(() => undefined);
    const itens = el.querySelectorAll<HTMLElement>('li.comunicado');
    expect(texto(itens[1])).toContain('PDF anexado (2 KB). Ninguém baixa enquanto o comunicado estiver vencido.');
    expect(texto(itens[1])).not.toContain('Baixar documento');

    botaoPorTexto(itens[0], 'Baixar documento (PDF, 2 KB)').click();
    const pdf = new Blob([PDF], { type: 'application/pdf' });
    (await pedido(backend, '/api/v1/admin/comunicados/1/documento')).flush(pdf);
    await rodar(fixture);
    expect(salvar).toHaveBeenCalledWith(pdf, 'comunicado-1.pdf');

    botaoPorTexto(itens[0], 'Baixar documento').click();
    (await pedido(backend, '/api/v1/admin/comunicados/1/documento')).flush(new Blob(['{}']), {
      status: 404,
      statusText: 'Not Found',
    });
    await rodar(fixture);
    expect(texto(el)).toContain('O documento não está mais disponível.');
    expect(salvar).toHaveBeenCalledTimes(1);
  });
});

