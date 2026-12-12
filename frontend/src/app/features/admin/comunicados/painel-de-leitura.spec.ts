import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { FORA_DO_APP, O_QUE_E_LIDO, PainelDeLeitura, linkParaChamar, mensagemParaChamar } from './painel-de-leitura';

const URL = '/api/v1/admin/comunicados/7/leitura';

const painel = (extra: Record<string, unknown> = {}) => ({
  comunicadoId: 7,
  titulo: 'Reunião de sexta',
  situacao: 'VIGENTE',
  lidos: 34,
  total: 36,
  naoLeram: [
    { associadoId: 2, nome: 'Ana Souza', telefone: '+5561987654321' },
    { associadoId: 3, nome: 'Bia Rocha', telefone: '+556132345678' },
  ],
  ...extra,
});

async function rodar(fixture: ComponentFixture<unknown>): Promise<void> {
  await estabilizar(fixture);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture);
}

async function abrir(resposta: object | { status: number; corpo: object } = painel()) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(PainelDeLeitura);
  fixture.componentRef.setInput('comunicadoId', 7);
  await estabilizar(fixture);
  const el = fixture.nativeElement as HTMLElement;
  expect(texto(el)).toContain('Carregando...');
  const pedido = backend.expectOne(URL);
  expect(pedido.request.method).toBe('GET');
  if ('status' in resposta) {
    pedido.flush(resposta.corpo, { status: resposta.status, statusText: 'erro' });
  } else {
    pedido.flush(resposta);
  }
  await rodar(fixture);
  return { backend, fixture, el };
}

describe('F2-S10 painel de leitura (US-52)', () => {
  it('mostra "Lido por N de M", o que é "lido" e quem não abriu, com telefone e WhatsApp', async () => {
    const { el } = await abrir();
    expect(texto(el)).toContain('Lido por 34 de 36 associados');
    expect(texto(el)).toContain(O_QUE_E_LIDO);
    expect(texto(el)).toContain('Ainda não abriram (2):');
    const pessoas = Array.from(el.querySelectorAll<HTMLElement>('li.pessoa'));
    expect(pessoas.map((p) => p.querySelector('.nome')?.textContent)).toEqual(['Ana Souza', 'Bia Rocha']);
    expect(texto(pessoas[0])).toContain('(61) 98765-4321');
    expect(texto(pessoas[1])).toContain('(61) 3234-5678');
    const link = pessoas[0].querySelector<HTMLAnchorElement>('a')!;
    expect(link.getAttribute('aria-label')).toBe('Chamar Ana Souza no WhatsApp');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(link.href).toBe(linkParaChamar({ associadoId: 2, nome: 'Ana Souza', telefone: '+5561987654321' }, 'Reunião de sexta'));
    expect(link.href.startsWith('https://wa.me/5561987654321?text=')).toBe(true);
    expect(texto(el)).not.toContain(FORA_DO_APP);
  });

  it('a mensagem pronta tem o primeiro nome e o título, sem o texto do comunicado (C-6)', () => {
    expect(mensagemParaChamar('  Ana   Souza ', 'Reunião de sexta')).toBe(
      'Olá, Ana! A Diretoria publicou o comunicado “Reunião de sexta” no app da feira. Quando puder, abra em Comunicados.',
    );
    const link = linkParaChamar({ associadoId: 1, nome: 'Zé', telefone: '+5561987654321' }, 'Feira & festa');
    expect(decodeURIComponent(link.split('?text=')[1])).toContain('“Feira & festa”');
  });

  it('com todos lidos, diz isso e não mostra lista', async () => {
    const { el } = await abrir(painel({ lidos: 36, naoLeram: [] }));
    expect(texto(el)).toContain('Lido por 36 de 36 associados');
    expect(texto(el)).toContain('Todos os associados já abriram este comunicado.');
    expect(el.querySelector('ul')).toBeNull();
  });

  it.each(['VENCIDO', 'RETIRADO'])('comunicado %s mostra a lista sem WhatsApp e explica (C-3)', async (situacao) => {
    const { el } = await abrir(painel({ situacao }));
    expect(texto(el)).toContain(FORA_DO_APP);
    expect(el.querySelectorAll('li.pessoa').length).toBe(2);
    expect(el.querySelector('a')).toBeNull();
  });

  it('erro mostra a mensagem e "Tentar de novo" pede de novo', async () => {
    const { backend, fixture, el } = await abrir({
      status: 404,
      corpo: { codigo: 'COMUNICADO_NAO_ENCONTRADO', detail: 'Comunicado não encontrado.' },
    });
    expect(texto(el)).toContain('Este comunicado não existe mais.');
    botaoPorTexto(el, 'Tentar de novo').click();
    await estabilizar(fixture);
    backend.expectOne(URL).flush(painel());
    await rodar(fixture);
    expect(texto(el)).toContain('Lido por 34 de 36 associados');
  });

  it('"Atualizar" lê de novo e mostra o número novo', async () => {
    const { backend, fixture, el } = await abrir();
    botaoPorTexto(el, 'Atualizar').click();
    await estabilizar(fixture);
    backend.expectOne(URL).flush(painel({ lidos: 35, naoLeram: [painel().naoLeram[1]] }));
    await rodar(fixture);
    expect(texto(el)).toContain('Lido por 35 de 36 associados');
    expect(texto(el)).toContain('Ainda não abriram (1):');
    backend.verify();
  });
});
