import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, digitar, enviar, estabilizar, texto } from '../../../../testing/ajudas';
import { Categorias } from './categorias';

const LISTA = '/api/v1/admin/categorias';
const cat = (id: number, nome: string, produtosAtivos = 0) => ({ id, nome, ordem: id, ativa: true, produtosAtivos });

async function pedido(backend: HttpTestingController, url: string, metodo = 'GET'): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.url === url && r.method === metodo);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido ${metodo} ${url}`);
}

async function abrir() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(Categorias);
  const el = fixture.nativeElement as HTMLElement;
  const backend = TestBed.inject(HttpTestingController);
  const assentar = async () => {
    await estabilizar(fixture);
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r));
    }
    await estabilizar(fixture);
  };
  await assentar();
  (await pedido(backend, LISTA)).flush([cat(1, 'Hortifrúti', 3), cat(2, 'Queijos'), { ...cat(3, 'Antiga'), ativa: false }]);
  await assentar();
  return { fixture, el, backend, assentar };
}

describe('T-A7 categorias', () => {
  it('lista só as ativas, com a contagem de produtos', async () => {
    const { el } = await abrir();
    expect(texto(el)).toContain('Hortifrúti 3 produtos');
    expect(texto(el)).toContain('Queijos');
    expect(texto(el)).not.toContain('Antiga');
  });

  it('adiciona e mostra o aviso', async () => {
    const { el, backend, assentar } = await abrir();
    digitar(el, 'Nome da nova categoria', 'Pães');
    enviar(el);
    const req = await pedido(backend, LISTA, 'POST');
    expect(req.request.body).toEqual({ nome: 'Pães' });
    req.flush(cat(4, 'Pães'));
    (await pedido(backend, LISTA)).flush([cat(1, 'Hortifrúti', 3), cat(2, 'Queijos'), cat(4, 'Pães')]);
    await assentar();
    expect(texto(el)).toContain('Categoria Pães adicionada.');
  });

  it('nome vazio não chama a API', async () => {
    const { el, backend, assentar } = await abrir();
    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Informe o nome da categoria.');
    backend.verify();
  });

  it('renomeia', async () => {
    const { el, backend, assentar } = await abrir();
    botaoPorTexto(el, 'Renomear categoria Queijos').click();
    await assentar();
    digitar(el, 'Novo nome da categoria', 'Laticínios');
    botaoPorTexto(el, 'Salvar nome').click();
    const req = await pedido(backend, `${LISTA}/2`, 'PUT');
    expect(req.request.body).toEqual({ nome: 'Laticínios' });
    req.flush(cat(2, 'Laticínios'));
    (await pedido(backend, LISTA)).flush([cat(1, 'Hortifrúti', 3), cat(2, 'Laticínios')]);
    await assentar();
    expect(texto(el)).toContain('Categoria renomeada.');
  });

  it('remoção recusada mostra o motivo no diálogo', async () => {
    const { el, backend, assentar } = await abrir();
    botaoPorTexto(el, 'Remover categoria Hortifrúti').click();
    await assentar();
    expect(texto(el)).toContain('Remover a categoria Hortifrúti?');
    const confirmar = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.trim() === 'Remover categoria',
    )!;
    confirmar.click();
    (await pedido(backend, `${LISTA}/1`, 'DELETE')).flush(
      { detail: 'A categoria tem 3 produtos. Troque a categoria deles antes de remover.', codigo: 'CATEGORIA_EM_USO' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await assentar();
    expect(texto(el.querySelector('[role="dialog"]') as HTMLElement)).toContain('A categoria tem 3 produtos.');
  });
});
