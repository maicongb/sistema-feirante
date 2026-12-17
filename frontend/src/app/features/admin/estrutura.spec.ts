import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, digitar, estabilizar, texto } from '../../../testing/ajudas';
import { ConexaoService } from '../../core/conexao.service';
import { ReduzirFoto } from '../../shared/util/reduzir-foto';
import { AVISO_DA_FOTO_DO_ASSOCIADO, DetalheAssociado } from './associados/detalhe-associado';
import { DiasNaFeira } from './associados/dias-na-feira';
import { hojeIso } from '../../shared/util/data';
import { SetoresEBoxes } from './estrutura/setores-e-boxes';
import { DiasDeFeira } from './feira/dias-de-feira';

const ADMIN = '/api/v1/admin';

function preparar(extras: Provider[] = []) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ...extras],
  });
  return TestBed.inject(HttpTestingController);
}

/** Deixa as promessas encadeadas (Promise.all, recargas) terminarem antes de olhar a tela. */
async function rodar(fixture: ComponentFixture<unknown>): Promise<void> {
  await estabilizar(fixture);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture);
}

function submeter(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

function escolher(el: HTMLElement, id: string, valor: string): void {
  const select = el.querySelector<HTMLSelectElement>(`#${id}`)!;
  select.value = valor;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

const detalhe = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  nome: 'Maria Feirante',
  telefone: '+5511987654321',
  status: 'ativo',
  criadoEm: '2026-12-01T12:00:00Z',
  atualizadoEm: '2026-12-01T12:00:00Z',
  boxes: [],
  valorEmAberto: 0,
  valorVencido: 0,
  emAtraso: false,
  acessoAtivo: true,
  ...extra,
});
const boxLivre = { id: 3, numero: '12', setorId: 1, setor: 'Hortifrúti' };

async function abrirDetalhe(backend: HttpTestingController, associado = detalhe(), livres: object[] = [boxLivre], historico: unknown[] = []) {
  const fixture = TestBed.createComponent(DetalheAssociado);
  fixture.componentRef.setInput('id', '7');
  await estabilizar(fixture);
  backend.expectOne(`${ADMIN}/associados/7`).flush(associado);
  backend.expectOne(`${ADMIN}/associados/7/historico-status`).flush(historico);
  backend.expectOne(`${ADMIN}/boxes?livres=true`).flush(livres);
  await rodar(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('T-A4 ficha do associado (S2)', () => {
  it('US-02: edita nome e telefone e avisa', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    expect(campoPorRotulo(el, 'Nome').value).toBe('Maria Feirante');
    digitar(el, 'Nome', ' Maria da Silva ');
    digitar(el, 'Telefone', '11912345678');
    submeter(el.querySelector('form')!);
    const req = backend.expectOne(`${ADMIN}/associados/7`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ nome: 'Maria da Silva', telefone: '(11) 91234-5678' });
    req.flush(detalhe({ nome: 'Maria da Silva', telefone: '+5511912345678' }));
    await rodar(fixture);
    expect(texto(el)).toContain('Dados salvos.');
    expect(el.querySelector('h1')!.textContent).toContain('Maria da Silva');
  });

  it('telefone de outro associado mostra o erro no campo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    digitar(el, 'Telefone', '11912345678');
    submeter(el.querySelector('form')!);
    backend
      .expectOne(`${ADMIN}/associados/7`)
      .flush({ codigo: 'TELEFONE_JA_CADASTRADO', detail: 'Telefone já cadastrado.' }, { status: 409, statusText: 'x' });
    await rodar(fixture);
    expect(campoPorRotulo(el, 'Telefone').getAttribute('aria-invalid')).toBe('true');
    expect(texto(el)).toContain('Telefone já cadastrado.');
  });

  it('US-02: suspende com motivo, confirma no diálogo e mostra o histórico', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    botaoPorTexto(el, 'Suspender associado').click();
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).not.toBeNull();
    digitar(el, 'Motivo (opcional)', 'Mensalidade atrasada');
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Suspender').click();
    const req = backend.expectOne(`${ADMIN}/associados/7/status`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'suspenso', motivo: 'Mensalidade atrasada' });
    req.flush(detalhe({ status: 'suspenso' }));
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7/historico-status`).flush([
      {
        id: 1,
        statusAnterior: 'ativo',
        statusNovo: 'suspenso',
        origem: 'DIRETORIA',
        autorId: 1,
        motivo: 'Mensalidade atrasada',
        criadoEm: '2026-12-10T13:30:00Z',
      },
    ]);
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(texto(el)).toContain('Associado suspenso.');
    expect(texto(el)).toContain('De ATIVO para SUSPENSO, por Diretoria');
    expect(texto(el)).toContain('Motivo: Mensalidade atrasada');
    expect(texto(el)).toContain('10/12/2026 às 10:30');
    expect(botaoPorTexto(el, 'Reativar associado')).toBeTruthy();
  });

  it('SEG-04: desliga o acesso com motivo e depois religa', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    botaoPorTexto(el, 'Desligar acesso').click();
    await rodar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(texto(dialogo)).toContain('não consegue entrar de novo');
    digitar(el, 'Motivo (opcional)', 'Saiu da associação');
    botaoPorTexto(dialogo, 'Desligar acesso').click();
    const req = backend.expectOne(`${ADMIN}/associados/7/acesso/desligar`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'Saiu da associação' });
    req.flush(detalhe({ status: 'suspenso', acessoAtivo: false }));
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7/historico-status`).flush([]);
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(texto(el)).toContain('Acesso desligado. O associado está suspenso.');
    expect(texto(el)).toContain('Acesso desligado: o feirante não entra no app.');

    botaoPorTexto(el, 'Religar acesso').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Religar acesso').click();
    const religar = backend.expectOne(`${ADMIN}/associados/7/acesso/religar`);
    expect(religar.request.method).toBe('POST');
    religar.flush(detalhe({ status: 'suspenso', acessoAtivo: true }));
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7/historico-status`).flush([]);
    await rodar(fixture);
    expect(texto(el)).toContain('Acesso religado. Para a banca voltar à vitrine, reative o associado.');
    expect(botaoPorTexto(el, 'Desligar acesso')).toBeTruthy();
  });

  it('US-09: vincula um box livre e passa a mostrá-lo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    const form = el.querySelector<HTMLFormElement>('form.vincular')!;
    submeter(form);
    await rodar(fixture);
    expect(texto(el)).toContain('Escolha o box.');
    backend.expectNone(`${ADMIN}/boxes/3/vinculo`);

    escolher(el, 'box-livre', '3');
    submeter(form);
    const req = backend.expectOne(`${ADMIN}/boxes/3/vinculo`);
    expect(req.request.body).toEqual({ associadoId: 7 });
    req.flush({ ...boxLivre, titular: { id: 7, nome: 'Maria Feirante' } }, { status: 201, statusText: 'Created' });
    await rodar(fixture);
    backend
      .expectOne(`${ADMIN}/associados/7`)
      .flush(detalhe({ boxes: [{ id: 3, numero: '12', setor: 'Hortifrúti', desde: '2026-12-10' }] }));
    backend.expectOne(`${ADMIN}/boxes?livres=true`).flush([]);
    await rodar(fixture);
    expect(texto(el)).toContain('Box 12 vinculado.');
    expect(texto(el)).toContain('Box 12 · Hortifrúti desde 10/12/2026');
    expect(texto(el)).toContain('Nenhum box livre.');
  });

  it('box já vinculado a outro mostra a orientação do servidor', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend);
    escolher(el, 'box-livre', '3');
    submeter(el.querySelector<HTMLFormElement>('form.vincular')!);
    backend.expectOne(`${ADMIN}/boxes/3/vinculo`).flush(
      {
        codigo: 'BOX_JA_VINCULADO',
        detail: 'O box 12 já está vinculado a João. Desvincule o box antes de vincular de novo.',
      },
      { status: 409, statusText: 'x' },
    );
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7`).flush(detalhe());
    backend.expectOne(`${ADMIN}/boxes?livres=true`).flush([]);
    await rodar(fixture);
    expect(texto(el)).toContain('Desvincule o box antes de vincular de novo.');
  });

  it('desvincula com confirmação', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(
      backend,
      detalhe({ boxes: [{ id: 3, numero: '12', setor: 'Hortifrúti', desde: '2026-12-01' }] }),
      [],
    );
    botaoPorTexto(el, 'Desvincular').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Desvincular').click();
    const req = backend.expectOne(`${ADMIN}/boxes/3/vinculo`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7`).flush(detalhe());
    backend.expectOne(`${ADMIN}/boxes?livres=true`).flush([boxLivre]);
    await rodar(fixture);
    expect(texto(el)).toContain('Box 12 desvinculado.');
    expect(texto(el)).toContain('Nenhum box vinculado.');
  });

  it('associado inexistente mostra mensagem clara', async () => {
    const backend = preparar();
    const fixture = TestBed.createComponent(DetalheAssociado);
    fixture.componentRef.setInput('id', '99');
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}/associados/99`).flush({ detail: 'x' }, { status: 404, statusText: 'x' });
    backend.match(() => true).forEach((r) => r.flush([]));
    await rodar(fixture);
    expect(texto(fixture.nativeElement)).toContain('Associado não encontrado.');
  });

  it('FI-S2: mostra o lugar de cada box e agrupa os livres por lugar', async () => {
    const backend = preparar();
    const { el } = await abrirDetalhe(
      backend,
      detalhe({ boxes: [{ id: 3, numero: '12', setor: 'Setor B', local: 'Samambaia', desde: '2026-12-01' }] }),
      [
        { ...boxLivre, id: 4, numero: '3', setor: 'Setor A', local: 'Estádio' },
        { ...boxLivre, id: 5, numero: '12', setor: 'Setor B', local: 'Samambaia' },
      ],
    );
    expect(texto(el)).toContain('Box 12 · Setor B · Samambaia');
    const grupos = Array.from(el.querySelectorAll<HTMLOptGroupElement>('#box-livre optgroup')).map((g) => g.label);
    expect(grupos).toEqual(['Estádio', 'Samambaia']);
    expect(el.querySelector('#box-livre optgroup option')!.textContent?.trim()).toBe('Box 3 · Setor A · Estádio');
  });
});

describe('T-A4 foto do associado (F2-S5, US-07)', () => {
  const FOTO = `${ADMIN}/associados/7/foto`;
  const previa = (el: HTMLElement) => el.querySelector<HTMLImageElement>('img[alt="Prévia da foto do associado"]');

  /** O campo lê a foto com FileReader: algumas voltas do relógio antes de olhar a tela. */
  async function assentar(fixture: ComponentFixture<unknown>): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r));
    }
    await estabilizar(fixture);
  }

  it('sem foto: seção "Foto do associado" com "Tirar ou escolher foto" e o aviso de privacidade', async () => {
    const backend = preparar();
    const { el } = await abrirDetalhe(backend);
    expect(texto(el)).toContain('Foto do associado');
    expect(texto(el)).toContain('Sem foto.');
    expect(botaoPorTexto(el, 'Tirar ou escolher foto')).toBeTruthy();
    expect(el.querySelector('input[type="file"]')!.getAttribute('accept')).toBe('image/*');
    expect(texto(el)).toContain(AVISO_DA_FOTO_DO_ASSOCIADO);
    expect(texto(el)).not.toContain('Remover foto');
    backend.expectNone(FOTO);
    // Entre "Dados" e "Status".
    const ordem = texto(el);
    expect(ordem.indexOf('Salvar dados')).toBeLessThan(ordem.indexOf('Foto do associado'));
    expect(ordem.indexOf('Foto do associado')).toBeLessThan(ordem.indexOf('Suspender associado'));
  });

  it('com foto: busca a miniatura pela rota da Diretoria e mostra a prévia', async () => {
    const backend = preparar();
    const { fixture, el } = await abrirDetalhe(backend, detalhe({ fotoId: 'f-1' }));
    const pedido = backend.expectOne(FOTO);
    expect(pedido.request.method).toBe('GET');
    pedido.flush(new Blob(['foto'], { type: 'image/jpeg' }));
    await assentar(fixture);
    expect(previa(el)?.src).toMatch(/^data:image\/jpeg;base64,/);
    expect(texto(el)).toContain('Remover foto');
  });

  it('escolher e salvar põe a foto; remover tira; o resto da ficha não muda', async () => {
    const reduzida = new Blob(['reduzida'], { type: 'image/jpeg' });
    const backend = preparar([{ provide: ReduzirFoto, useValue: { reduzir: vi.fn().mockResolvedValue(reduzida) } }]);
    TestBed.inject(ConexaoService).online.set(true);
    const { fixture, el } = await abrirDetalhe(backend);
    digitar(el, 'Nome', 'Maria em edição');

    const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(campo, 'files', {
      value: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })],
      configurable: true,
    });
    campo.dispatchEvent(new Event('change'));
    await assentar(fixture);
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar(fixture);
    const envio = backend.expectOne(FOTO);
    expect(envio.request.method).toBe('PUT');
    expect(envio.request.body).toBe(reduzida);
    expect(envio.request.headers.get('Content-Type')).toBe('image/jpeg');
    envio.flush(detalhe({ fotoId: 'f-2' }));
    await assentar(fixture);
    expect(texto(el)).toContain('Foto salva.');
    expect(previa(el)).not.toBeNull();
    backend.expectNone(FOTO);
    expect(campoPorRotulo(el, 'Nome').value).toBe('Maria em edição');

    botaoPorTexto(el, 'Remover foto').click();
    await assentar(fixture);
    const remocao = backend.expectOne(FOTO);
    expect(remocao.request.method).toBe('DELETE');
    remocao.flush(detalhe());
    await assentar(fixture);
    expect(texto(el)).toContain('Foto removida.');
    expect(texto(el)).toContain('Sem foto.');
    expect(previa(el)).toBeNull();
  });
});

describe('T-A5 setores e boxes (S2)', () => {
  const setores = [
    { id: 1, nome: 'Hortifrúti', ordem: 0, localId: 1, local: 'Local da feira' },
    { id: 2, nome: 'Artesanato', ordem: 1, localId: 1, local: 'Local da feira' },
  ];
  const boxes = [
    { id: 3, numero: '12', setorId: 1, setor: 'Hortifrúti', localId: 1, local: 'Local da feira', titular: { id: 7, nome: 'Maria Feirante' } },
    { id: 4, numero: '13', setorId: 1, setor: 'Hortifrúti', localId: 1, local: 'Local da feira' },
  ];

  const lugares = [{ id: 1, nome: 'Local da feira', ativo: true }];

  async function abrir(
    backend: HttpTestingController,
    s: unknown[] = setores,
    b: unknown[] = boxes,
    l: unknown[] = lugares,
  ) {
    const fixture = TestBed.createComponent(SetoresEBoxes);
    await estabilizar(fixture);
    recarregar(backend, s, b, l);
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function recarregar(backend: HttpTestingController, s: unknown[] = setores, b: unknown[] = boxes, l: unknown[] = lugares) {
    backend.expectOne(`${ADMIN}/setores`).flush(s);
    backend.expectOne(`${ADMIN}/boxes`).flush(b);
    backend.expectOne(`${ADMIN}/lugares`).flush(l);
  }

  it('S6: mostra o valor de cada box, altera e volta ao valor padrão', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, setores, [
      { ...boxes[0], valorIndividual: 80 },
      { ...boxes[1], valorIndividual: 0 },
      { id: 5, numero: '14', setorId: 1, setor: 'Hortifrúti', localId: 1, local: 'Local da feira' },
    ]);
    expect(texto(el)).toContain('R$ 80,00');
    expect(texto(el)).toContain('Isento');
    expect(texto(el)).toContain('Valor padrão');

    botaoPorTexto(el, 'Valor do box 14').click();
    await estabilizar(fixture);
    digitar(el, 'Valor deste box (R$)', '95,5');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar valor').click();
    let req = backend.expectOne(`${ADMIN}/boxes/5/valor`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ valorIndividual: 95.5 });
    req.flush({ ...boxes[1], id: 5, valorIndividual: 95.5 });
    await rodar(fixture);
    recarregar(backend);
    await rodar(fixture);
    expect(texto(el)).toContain('Valor do box 14 salvo.');

    botaoPorTexto(el, 'Valor do box 12').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('.dialogo')!, 'Voltar ao valor padrão').click();
    req = backend.expectOne(`${ADMIN}/boxes/3/valor`);
    expect(req.request.body).toEqual({ valorIndividual: null });
    req.flush(boxes[0]);
    await rodar(fixture);
    recarregar(backend);
  });

  it('Posição: a Diretoria marca, troca e apaga a posição do box no mapa', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, setores, [
      { ...boxes[0], latitude: -15.8765, longitude: -48.0987 },
      boxes[1],
    ]);
    expect(texto(el)).toContain('Com posição no mapa');

    botaoPorTexto(el, 'Posição do box 13 no mapa').click();
    await estabilizar(fixture);
    digitar(el, 'Latitude', '-15,9');
    digitar(el, 'Longitude', '-48.1');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar posição').click();
    let req = backend.expectOne(`${ADMIN}/boxes/4/posicao`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ latitude: -15.9, longitude: -48.1 });
    req.flush({ ...boxes[1], latitude: -15.9, longitude: -48.1 });
    await rodar(fixture);
    recarregar(backend);
    await rodar(fixture);
    expect(texto(el)).toContain('Posição do box 13 salva.');

    // Os dois campos em branco apagam.
    botaoPorTexto(el, 'Posição do box 12 no mapa').click();
    await estabilizar(fixture);
    digitar(el, 'Latitude', '');
    digitar(el, 'Longitude', '');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar posição').click();
    req = backend.expectOne(`${ADMIN}/boxes/3/posicao`);
    expect(req.request.body).toEqual({ latitude: null, longitude: null });
    req.flush(boxes[0]);
    await rodar(fixture);
    recarregar(backend);
  });

  it('Posição: valor fora do mapa ou só um dos campos não chama a API', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Posição do box 12 no mapa').click();
    await estabilizar(fixture);
    digitar(el, 'Latitude', '95');
    digitar(el, 'Longitude', '-48');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar posição').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('A latitude vai de -90 a 90.');
    digitar(el, 'Latitude', '-15,8');
    digitar(el, 'Longitude', '');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar posição').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Informe a longitude.');
    backend.expectNone(`${ADMIN}/boxes/3/posicao`);
  });

  it('S6: valor inválido não chama a API', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Valor do box 12').click();
    await estabilizar(fixture);
    digitar(el, 'Valor deste box (R$)', 'abc');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Salvar valor').click();
    await estabilizar(fixture);
    backend.expectNone(`${ADMIN}/boxes/3/valor`);
    expect(texto(el)).toContain('Informe um valor');
  });

  it('US-08: lista os boxes por setor, com titular ou livre', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(texto(el)).toContain('Hortifrúti 2 boxes');
    expect(texto(el)).toContain('Artesanato 0 boxes');
    expect(texto(el)).toContain('Box 12 · Maria Feirante');
    expect(texto(el)).toContain('Box 13 · Livre');
    expect(el.querySelector('a[href="/diretoria/associados/7"]')).not.toBeNull();
  });

  it('cria setor e mostra nome repetido no campo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    digitar(el, 'Nome do novo setor', ' Peixes ');
    submeter(el.querySelector('form')!);
    const req = backend.expectOne(`${ADMIN}/setores`);
    expect(req.request.body).toEqual({ nome: 'Peixes', localId: 1 });
    req.flush({ id: 5, nome: 'Peixes', ordem: 2, localId: 1, local: 'Local da feira' }, { status: 201, statusText: 'Created' });
    await rodar(fixture);
    recarregar(backend, [...setores, { id: 5, nome: 'Peixes', ordem: 2, localId: 1, local: 'Local da feira' }]);
    await rodar(fixture);
    expect(texto(el)).toContain('Setor Peixes adicionado.');

    digitar(el, 'Nome do novo setor', 'Peixes');
    submeter(el.querySelector('form')!);
    backend
      .expectOne(`${ADMIN}/setores`)
      .flush({ codigo: 'SETOR_JA_CADASTRADO', detail: 'Já existe um setor com esse nome.' }, { status: 409, statusText: 'x' });
    await rodar(fixture);
    expect(campoPorRotulo(el, 'Nome do novo setor').getAttribute('aria-invalid')).toBe('true');
    expect(texto(el)).toContain('Já existe um setor com esse nome.');
  });

  it('remover setor com boxes mostra o motivo no diálogo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Remover setor Hortifrúti').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Remover setor').click();
    backend.expectOne(`${ADMIN}/setores/1`).flush(
      { codigo: 'SETOR_COM_BOXES', detail: 'Este setor ainda tem boxes. Mude os boxes de setor antes de remover.' },
      { status: 422, statusText: 'x' },
    );
    await rodar(fixture);
    expect(texto(el.querySelector('[role="dialog"]')!)).toContain('Mude os boxes de setor antes de remover.');
  });

  it('cria box: exige número e setor e envia os dois', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    const form = el.querySelectorAll<HTMLFormElement>('form')[1];
    submeter(form);
    await rodar(fixture);
    expect(texto(el)).toContain('Informe o número do box.');
    expect(texto(el)).toContain('Escolha o setor.');
    backend.expectNone(`${ADMIN}/boxes`);

    digitar(el, 'Número do novo box', '20');
    escolher(el, 'setor-do-box', '2');
    submeter(form);
    const req = backend.expectOne((r) => r.method === 'POST' && r.url === `${ADMIN}/boxes`);
    expect(req.request.body).toEqual({ numero: '20', setorId: 2 });
    req.flush({ id: 9, numero: '20', setorId: 2, setor: 'Artesanato', localId: 1, local: 'Local da feira' }, { status: 201, statusText: 'Created' });
    await rodar(fixture);
    recarregar(backend, setores, [...boxes, { id: 9, numero: '20', setorId: 2, setor: 'Artesanato', localId: 1, local: 'Local da feira' }]);
    await rodar(fixture);
    expect(texto(el)).toContain('Box 20 adicionado.');
    expect(texto(el)).toContain('ArtesanatoBox 20 · Livre');
  });

  it('altera o número de um box existente', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Alterar box 13').click();
    await rodar(fixture);
    digitar(el, 'Número do box 13', '13A');
    submeter(el.querySelectorAll<HTMLFormElement>('form')[1]);
    const req = backend.expectOne(`${ADMIN}/boxes/4`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ numero: '13A', setorId: 1 });
    req.flush({ id: 4, numero: '13A', setorId: 1, setor: 'Hortifrúti', localId: 1, local: 'Local da feira' });
    await rodar(fixture);
    recarregar(backend);
    await rodar(fixture);
    expect(texto(el)).toContain('Box 13A salvo.');
  });

  it('FI-S2: escolhe o lugar no alto e vê só os setores e boxes dele', async () => {
    const backend = preparar();
    const samambaia = { localId: 2, local: 'Samambaia' };
    const { fixture, el } = await abrir(
      backend,
      [...setores, { id: 6, nome: 'Setor B', ordem: 0, ...samambaia }],
      [...boxes, { id: 8, numero: '12', setorId: 6, setor: 'Setor B', ...samambaia }],
      [
        { id: 1, nome: 'Local da feira', ativo: true },
        { id: 2, nome: 'Samambaia', ativo: true },
        { id: 3, nome: 'Lugar sem setor', ativo: false },
      ],
    );
    const opcoes = Array.from(el.querySelectorAll<HTMLOptionElement>('#lugar-dos-setores option')).map((o) => o.textContent?.trim());
    expect(opcoes).toEqual(['Local da feira', 'Samambaia']);
    expect(texto(el)).toContain('Hortifrúti');
    expect(texto(el)).not.toContain('Setor B');

    escolher(el, 'lugar-dos-setores', '2');
    await rodar(fixture);
    expect(texto(el)).toContain('Setor B');
    expect(texto(el)).not.toContain('Hortifrúti');
    const setoresDoBox = Array.from(el.querySelectorAll<HTMLOptionElement>('#setor-do-box option')).map((o) => o.textContent?.trim());
    expect(setoresDoBox).toEqual(['Escolha o setor', 'Setor B']);

    digitar(el, 'Nome do novo setor', 'Setor C');
    submeter(el.querySelector('form')!);
    const req = backend.expectOne((r) => r.method === 'POST' && r.url === `${ADMIN}/setores`);
    expect(req.request.body).toEqual({ nome: 'Setor C', localId: 2 });
  });
});

describe('T-A6 dias de feira (S2)', () => {
  const LUGARES = [
    { id: 1, nome: 'Estacionamento do estádio', ativo: true },
    { id: 2, nome: 'Praça do Riacho Fundo', endereco: 'QN 7', ativo: true },
    { id: 3, nome: 'Lugar antigo', ativo: false },
  ];

  async function abrir(backend: HttpTestingController, dias: unknown[] = [], lugares: unknown[] = LUGARES) {
    const fixture = TestBed.createComponent(DiasDeFeira);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}/feira/dias`).flush(dias);
    backend.expectOne(`${ADMIN}/lugares`).flush(lugares);
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function marcar(el: HTMLElement, dia: string, ligado: boolean): void {
    const caixa = Array.from(el.querySelectorAll('label.dia')).find((l) => l.textContent?.trim() === dia)!
      .querySelector('input')!;
    caixa.checked = ligado;
    caixa.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function hora(el: HTMLElement, id: string, valor: string): void {
    const campo = el.querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('US-10: mostra os sete dias e salva só os configurados', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [{ diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true, localId: 2 }]);
    expect(el.querySelectorAll('label.dia').length).toBe(7);
    expect(el.querySelector<HTMLSelectElement>('#lugar-6')!.value).toBe('2');
    expect(el.querySelector<HTMLInputElement>('#abertura-6')!.value).toBe('06:00');
    expect(el.querySelector<HTMLInputElement>('#abertura-1')!.disabled).toBe(true);

    marcar(el, 'Quarta', true);
    await rodar(fixture);
    hora(el, 'fechamento-3', '11:30');
    submeter(el.querySelector('form')!);
    const req = backend.expectOne(`${ADMIN}/feira/dias`);
    expect(req.request.method).toBe('PUT');
    // O dia novo começa no primeiro lugar ativo.
    expect(req.request.body).toEqual([
      { diaSemana: 3, abertura: '06:00', fechamento: '11:30', ativo: true, localId: 1 },
      { diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true, localId: 2 },
    ]);
    req.flush(req.request.body);
    await rodar(fixture);
    expect(texto(el)).toContain('Dias de feira salvos.');
  });

  it('desativar mantém o horário guardado e envia ativo=false', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [{ diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true }]);
    marcar(el, 'Sábado', false);
    await rodar(fixture);
    submeter(el.querySelector('form')!);
    const req = backend.expectOne(`${ADMIN}/feira/dias`);
    expect(req.request.body).toEqual([{ diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: false }]);
  });

  it('FI-S1: troca o lugar de um dia e só mostra lugares ativos (mais o atual)', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [
      { diaSemana: 1, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 3 },
      { diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true, localId: 2 },
    ]);
    const opcoes = (id: string) =>
      Array.from(el.querySelectorAll<HTMLOptionElement>(`#${id} option`)).map((o) => o.textContent?.trim());
    expect(opcoes('lugar-6')).toEqual(['Estacionamento do estádio', 'Praça do Riacho Fundo']);
    expect(opcoes('lugar-1')).toEqual(['Estacionamento do estádio', 'Praça do Riacho Fundo', 'Lugar antigo']);
    expect(el.querySelector('a[href="/diretoria/lugares"]')).not.toBeNull();
    escolher(el, 'lugar-6', '1');
    await rodar(fixture);
    submeter(el.querySelector('form')!);
    const req = backend.expectOne(`${ADMIN}/feira/dias`);
    expect(req.request.body).toEqual([
      { diaSemana: 1, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 3 },
      { diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true, localId: 1 },
    ]);
  });

  it('fechamento antes da abertura é recusado na hora', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [{ diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true }]);
    hora(el, 'fechamento-6', '05:00');
    submeter(el.querySelector('form')!);
    await rodar(fixture);
    expect(texto(el)).toContain('O fechamento precisa ser depois da abertura.');
    expect(el.querySelector('#fechamento-6')!.getAttribute('aria-invalid')).toBe('true');
    backend.expectNone(`${ADMIN}/feira/dias`);
  });
});

describe('FI-S3 dias na feira, na ficha do associado', () => {
  const DIAS_DA_FEIRA = [
    { diaSemana: 1, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 2 },
    { diaSemana: 4, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 1 },
    { diaSemana: 6, abertura: '07:00', fechamento: '13:00', ativo: false, localId: 1 },
  ];
  const LUGARES_DA_FEIRA = [
    { id: 1, nome: 'Samambaia', ativo: true },
    { id: 2, nome: 'Estádio', ativo: true },
  ];
  const QUINTA = { id: 5, diaSemana: 4, inicio: '2026-12-01', diaAtivo: true, localId: 1, local: 'Samambaia' };

  async function abrir(backend: HttpTestingController, dias: unknown[] = [], ausencias: unknown[] = []) {
    const fixture = TestBed.createComponent(DiasNaFeira);
    fixture.componentRef.setInput('associadoId', 7);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}/associados/7/participacoes`).flush(dias);
    backend.expectOne(`${ADMIN}/associados/7/ausencias`).flush(ausencias);
    backend.expectOne(`${ADMIN}/feira/dias`).flush(DIAS_DA_FEIRA);
    backend.expectOne(`${ADMIN}/lugares`).flush(LUGARES_DA_FEIRA);
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('sem dias marcados avisa e marca um dia a partir de hoje, com o lugar de costume na escolha', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    expect(texto(el)).toContain('Sem dias marcados.');
    const opcoes = Array.from(el.querySelectorAll<HTMLOptionElement>('#dia-da-banca option')).map((o) =>
      o.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(opcoes).toEqual(['Escolha o dia', 'Segunda · Estádio', 'Quinta · Samambaia']);
    expect(campoPorRotulo(el, 'A partir de').value).toBe(hojeIso());

    submeter(botaoPorTexto(el, 'Marcar dia').closest('form')!);
    await rodar(fixture);
    expect(texto(el)).toContain('Escolha o dia.');

    escolher(el, 'dia-da-banca', '4');
    submeter(botaoPorTexto(el, 'Marcar dia').closest('form')!);
    const req = backend.expectOne(`${ADMIN}/associados/7/participacoes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ diaSemana: 4, inicio: hojeIso() });
    req.flush({ ...QUINTA, inicio: hojeIso() });
    await rodar(fixture);
    backend.expectOne(`${ADMIN}/associados/7/participacoes`).flush([{ ...QUINTA, inicio: hojeIso() }]);
    await rodar(fixture);
    expect(texto(el)).toContain('Dia marcado: Quinta');
    expect(texto(el)).not.toContain('Sem dias marcados.');
    expect(Array.from(el.querySelectorAll('#dia-da-banca option')).map((o) => o.textContent?.trim())).toEqual([
      'Escolha o dia',
      'Segunda · Estádio',
    ]);
  });

  it('o dia já marcado mostra o erro do servidor no campo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    escolher(el, 'dia-da-banca', '1');
    submeter(botaoPorTexto(el, 'Marcar dia').closest('form')!);
    backend.expectOne(`${ADMIN}/associados/7/participacoes`).flush(
      { codigo: 'DIA_JA_MARCADO', detail: 'Este dia já está marcado para o associado.' },
      { status: 409, statusText: 'x' },
    );
    await rodar(fixture);
    expect(el.querySelector('#dia-da-banca')!.getAttribute('aria-invalid')).toBe('true');
    expect(texto(el)).toContain('Este dia já está marcado para o associado.');
  });

  it('encerra um dia com a data "até" e guarda o encerrado no histórico', async () => {
    const backend = preparar();
    const antigo = { id: 2, diaSemana: 1, inicio: '2020-01-06', fim: '2020-06-29', diaAtivo: true, localId: 2, local: 'Estádio' };
    const { fixture, el } = await abrir(backend, [antigo, QUINTA]);
    expect(texto(el)).toContain('Quinta');
    expect(texto(el)).toContain('desde 01/12/2026');
    expect(texto(el)).toContain('Dias encerrados (1)');
    botaoPorTexto(el, 'Encerrar').click();
    await rodar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(texto(dialogo)).toContain('Encerrar Quinta?');
    expect(campoPorRotulo(dialogo, 'Até').value).toBe(hojeIso());
    digitar(dialogo, 'Até', '2099-04-29');
    botaoPorTexto(dialogo, 'Encerrar').click();
    const req = backend.expectOne(`${ADMIN}/associados/7/participacoes/5/fim`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ fim: '2099-04-29' });
    req.flush({ ...QUINTA, fim: '2099-04-29' });
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(texto(el)).toContain('O último dia é 29/04/2099.');
    expect(texto(el)).toContain('até 29/04/2099');
  });

  it('a mensagem de encerrar diz que o último dia vale e o que muda no dia seguinte', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [QUINTA]);
    botaoPorTexto(el, 'Encerrar').click();
    await rodar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    digitar(dialogo, 'Até', '2099-04-29');
    await rodar(fixture);
    const frase = texto(dialogo);
    expect(frase).toContain('Ele vai às quintas até 29/04/2099; esse dia ainda vale.');
    expect(frase).toContain('A partir de 30/04/2099, deixa de ir às quintas');
    expect(frase).toContain('sai da carteirinha, da vitrine nesse dia e da cobrança por dia');
  });

  it('dia encerrado mostra o selo vermelho e o desfazer volta o dia a valer sem data final', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [{ ...QUINTA, fim: '2099-04-29' }]);
    expect(el.querySelector('.selo-encerrado')?.textContent?.trim()).toBe('Encerrado');
    expect(() => botaoPorTexto(el, 'Encerrar ')).toThrow();

    botaoPorTexto(el, 'Desfazer encerramento').click();
    await rodar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(texto(dialogo)).toContain('Desfazer o encerramento de Quinta?');
    expect(texto(dialogo)).toContain('o último dia dele às quintas é 29/04/2099');
    botaoPorTexto(dialogo, 'Desfazer encerramento').click();
    const req = backend.expectOne(`${ADMIN}/associados/7/participacoes/5/fim`);
    expect(req.request.method).toBe('DELETE');
    req.flush(QUINTA);
    await rodar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(el.querySelector('.selo-encerrado')).toBeNull();
    expect(texto(el)).toContain('Encerramento desfeito: Quinta volta a valer, sem data final.');
    expect(botaoPorTexto(el, 'Encerrar')).toBeTruthy();
  });

  it('desfazer recusado pelo servidor mostra o motivo e mantém o encerramento', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [{ ...QUINTA, fim: '2099-04-29' }]);
    botaoPorTexto(el, 'Desfazer encerramento').click();
    await rodar(fixture);
    botaoPorTexto(el.querySelector<HTMLElement>('[role="dialog"]')!, 'Desfazer encerramento').click();
    backend.expectOne(`${ADMIN}/associados/7/participacoes/5/fim`).flush(
      { codigo: 'DIA_JA_REMARCADO', detail: 'Este dia já foi marcado de novo a partir de 30/04/2099.' },
      { status: 409, statusText: 'x' },
    );
    await rodar(fixture);
    expect(texto(el.querySelector<HTMLElement>('[role="dialog"]')!)).toContain(
      'Este dia já foi marcado de novo a partir de 30/04/2099.',
    );
    expect(el.querySelector('.selo-encerrado')).not.toBeNull();
  });

  it('marca e tira uma data em que ele não vai', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [QUINTA], [{ id: 9, data: '2099-04-23', diaSemana: 4 }]);
    expect(texto(el)).toContain('Quinta, 23/04/2099');

    digitar(el, 'Data em que não vai', '2099-04-24');
    submeter(botaoPorTexto(el, 'Adicionar data').closest('form')!);
    const req = backend.expectOne(`${ADMIN}/associados/7/ausencias`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ data: '2099-04-24' });
    req.flush({ campos: { data: 'O associado não vai à feira nesta data.' } }, { status: 400, statusText: 'x' });
    await rodar(fixture);
    expect(campoPorRotulo(el, 'Data em que não vai').getAttribute('aria-invalid')).toBe('true');
    expect(texto(el)).toContain('O associado não vai à feira nesta data.');

    botaoPorTexto(el, 'Tirar').click();
    const apagar = backend.expectOne(`${ADMIN}/associados/7/ausencias/9`);
    expect(apagar.request.method).toBe('DELETE');
    apagar.flush(null);
    await rodar(fixture);
    expect(texto(el)).not.toContain('Quinta, 23/04/2099');
    expect(texto(el)).toContain('A data 23/04/2099 foi tirada');
  });

  it('data passada é recusada antes de ir ao servidor', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [QUINTA]);
    digitar(el, 'Data em que não vai', '2020-01-02');
    submeter(botaoPorTexto(el, 'Adicionar data').closest('form')!);
    await rodar(fixture);
    backend.expectNone(`${ADMIN}/associados/7/ausencias`);
    expect(texto(el)).toContain('Escolha hoje ou uma data futura.');
  });
});
