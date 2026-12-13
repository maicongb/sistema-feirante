import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, digitar, estabilizar, texto } from '../../../../testing/ajudas';
import { Lugares } from './lugares';

const LUGARES = '/api/v1/admin/lugares';
const MUDANCAS = '/api/v1/admin/feira/excecoes';
const ESTADIO = { id: 1, nome: 'Estacionamento do estádio', endereco: 'Eixo Monumental', ativo: true };
const PRACA = { id: 2, nome: 'Praça do Riacho Fundo', ativo: true };
const ANTIGO = { id: 3, nome: 'Lugar antigo', ativo: false };
const CANCELADA = { id: 9, data: '2027-04-21', diaSemana: 3, tipo: 'CANCELADA', motivo: 'Evento na praça' };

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
  const fixture = TestBed.createComponent(Lugares);
  const el = fixture.nativeElement as HTMLElement;
  const backend = TestBed.inject(HttpTestingController);
  const assentar = async () => {
    await estabilizar(fixture);
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r));
    }
    await estabilizar(fixture);
  };
  const recarregar = async () => {
    (await pedido(backend, LUGARES)).flush([ESTADIO, PRACA, ANTIGO]);
    (await pedido(backend, MUDANCAS)).flush([CANCELADA]);
    await assentar();
  };
  await assentar();
  await recarregar();
  return { fixture, el, backend, assentar, recarregar };
}

function submeterForm(el: HTMLElement, botao: string): void {
  botaoPorTexto(el, botao).closest('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

describe('FI-S1 lugares e mudanças por data', () => {
  it('lista os lugares com "Ver no mapa" e as mudanças marcadas', async () => {
    const { el } = await abrir();
    expect(texto(el)).toContain('Estacionamento do estádio');
    expect(texto(el)).toContain('Lugar antigo');
    expect(texto(el)).toContain('(desativado)');
    const mapa = el.querySelector<HTMLAnchorElement>('a[href^="https://www.google.com/maps/"]')!;
    expect(mapa.href).toBe('https://www.google.com/maps/search/?api=1&query=Eixo%20Monumental');
    for (const parte of ['Quarta, 21/04/2027', 'Feira cancelada', 'Evento na praça']) {
      expect(texto(el)).toContain(parte);
    }
  });

  it('adiciona um lugar com endereço', async () => {
    const { el, backend, assentar, recarregar } = await abrir();
    digitar(el, 'Nome do novo lugar', ' Estacionamento de Samambaia ');
    digitar(el, 'Endereço do novo lugar (opcional)', 'QS 401');
    await assentar();
    submeterForm(el, 'Adicionar lugar');
    const req = await pedido(backend, LUGARES, 'POST');
    expect(req.request.body).toEqual({ nome: 'Estacionamento de Samambaia', endereco: 'QS 401' });
    req.flush({ id: 4, nome: 'Estacionamento de Samambaia', endereco: 'QS 401', ativo: true });
    await recarregar();
    expect(texto(el)).toContain('Lugar Estacionamento de Samambaia adicionado.');
  });

  it('lugar em uso não é desativado e o motivo aparece perto dele', async () => {
    const { el, backend, assentar } = await abrir();
    botaoPorTexto(el, 'Desativar lugar Praça do Riacho Fundo').click();
    const req = await pedido(backend, `${LUGARES}/2`, 'PUT');
    expect(req.request.body).toEqual({ nome: 'Praça do Riacho Fundo', endereco: '', ativo: false });
    req.flush(
      { codigo: 'LUGAR_EM_USO', detail: 'Este lugar está em uso num dia da feira ou numa mudança por data.' },
      { status: 409, statusText: 'Conflict' },
    );
    await assentar();
    expect(texto(el)).toContain('Este lugar está em uso num dia da feira');
  });

  it('marca uma data em outro lugar e pede o lugar antes de enviar', async () => {
    const { el, backend, assentar, recarregar } = await abrir();
    digitar(el, 'Data', '2099-04-22');
    el.querySelector<HTMLInputElement>('input[value="OUTRO_LOCAL"]')!.click();
    await assentar();
    // Só lugares ativos podem receber a feira.
    const opcoes = Array.from(el.querySelectorAll<HTMLOptionElement>('#lugar-da-mudanca option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(opcoes).toEqual(['Escolha o lugar', 'Estacionamento do estádio', 'Praça do Riacho Fundo']);
    submeterForm(el, 'Marcar mudança');
    await assentar();
    expect(texto(el)).toContain('Escolha o lugar desta data.');
    backend.expectNone(MUDANCAS);

    const select = el.querySelector<HTMLSelectElement>('#lugar-da-mudanca')!;
    select.value = '2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await assentar();
    submeterForm(el, 'Marcar mudança');
    const req = await pedido(backend, MUDANCAS, 'POST');
    expect(req.request.body).toEqual({ data: '2099-04-22', tipo: 'OUTRO_LOCAL', localId: 2 });
    req.flush({ id: 10, data: '2099-04-22', diaSemana: 3, tipo: 'OUTRO_LOCAL', localId: 2, localNome: 'Praça do Riacho Fundo' });
    await recarregar();
    expect(texto(el)).toContain('Feira de 22/04/2099 marcada em outro lugar.');
  });

  it('data passada é recusada na hora; erro do servidor na data aparece no campo', async () => {
    const { el, backend, assentar } = await abrir();
    digitar(el, 'Data', '2020-01-01');
    await assentar();
    submeterForm(el, 'Marcar mudança');
    await assentar();
    expect(texto(el)).toContain('Escolha hoje ou uma data futura.');
    backend.expectNone(MUDANCAS);

    digitar(el, 'Data', '2099-04-23');
    await assentar();
    submeterForm(el, 'Marcar mudança');
    const req = await pedido(backend, MUDANCAS, 'POST');
    expect(req.request.body).toEqual({ data: '2099-04-23', tipo: 'CANCELADA' });
    req.flush(
      { codigo: 'VALIDACAO', detail: 'Confira os campos e tente de novo.', campos: { data: 'Não há feira neste dia da semana.' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await assentar();
    expect(texto(el)).toContain('Não há feira neste dia da semana.');
  });

  it('FI-S4: cancelar uma data diz quantas reservas ela tinha', async () => {
    const { el, backend, recarregar } = await abrir();
    digitar(el, 'Data', '2099-04-23');
    submeterForm(el, 'Marcar mudança');
    const req = await pedido(backend, MUDANCAS, 'POST');
    expect(req.request.body).toEqual({ data: '2099-04-23', tipo: 'CANCELADA' });
    req.flush({ id: 11, data: '2099-04-23', diaSemana: 4, tipo: 'CANCELADA' });
    const contagem = await pedido(backend, '/api/v1/admin/reservas/contagem');
    expect(contagem.request.params.get('data')).toBe('2099-04-23');
    contagem.flush({ data: '2099-04-23', pendentes: 2, confirmadas: 1 });
    await recarregar();
    expect(texto(el)).toContain(
      'Feira de 23/04/2099 marcada como cancelada. Esta data tinha 3 reservas: o feirante e o cliente veem o aviso de feira cancelada.',
    );
  });

  it('apagar uma mudança pede confirmação', async () => {
    const { el, backend, assentar, recarregar } = await abrir();
    botaoPorTexto(el, 'Apagar mudança de Quarta, 21/04/2027').click();
    await assentar();
    const confirmar = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.trim() === 'Apagar mudança',
    )!;
    confirmar.click();
    (await pedido(backend, `${MUDANCAS}/9`, 'DELETE')).flush(null);
    await recarregar();
    expect(texto(el)).toContain('Mudança de 21/04/2027 apagada.');
  });
});
