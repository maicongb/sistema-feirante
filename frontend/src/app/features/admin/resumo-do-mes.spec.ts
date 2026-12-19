import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConexaoService } from '../../core/conexao.service';
import { ResumoDoMes } from '../../core/http/api.service';
import { botaoPorTexto, campoPorRotulo, estabilizar, texto } from '../../../testing/ajudas';
import { competenciaAtual, somarMeses } from '../../shared/util/data';
import { SalvarArquivo } from '../../shared/util/documento';
import { ResumoDoMesTela } from './cobranca/resumo-do-mes';

const RESUMO = '/api/v1/admin/resumo-do-mes';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  return TestBed.inject(HttpTestingController);
}

async function rodar(fixture: ComponentFixture<unknown>): Promise<void> {
  await estabilizar(fixture);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture);
}

const zero = { quantidade: 0, total: 0 };

function resumo(extra: Partial<ResumoDoMes> = {}): ResumoDoMes {
  return {
    competencia: competenciaAtual(),
    previsto: { quantidade: 3, total: 1330 },
    recebido: { quantidade: 2, total: 130 },
    emAberto: { quantidade: 1, total: 1200 },
    vencido: { quantidade: 1, total: 1200 },
    cancelado: { quantidade: 1, total: 100 },
    recebidoPorForma: [
      { forma: 'PIX', quantidade: 2, total: 130 },
      { forma: 'DINHEIRO', ...zero },
      { forma: 'BOLETO', ...zero },
      { forma: 'OUTRO', ...zero },
    ],
    recebidoPorReferencia: [
      { referencia: '2026-11', quantidade: 1, total: 100 },
      { referencia: null, quantidade: 1, total: 30 },
    ],
    inadimplentesESuspensos: [
      { id: 7, nome: 'Álvaro Souza', status: 'suspenso', inadimplenteDesde: null, emAberto: 0 },
      { id: 3, nome: 'Bruno Reis', status: 'inadimplente', inadimplenteDesde: '2026-11-25', emAberto: 1200 },
    ],
    ...extra,
  };
}

function valorDe(el: HTMLElement, rotulo: string): string {
  const dt = Array.from(el.querySelectorAll('dt')).find((d) => d.textContent?.trim() === rotulo);
  if (!dt) {
    throw new Error(`Total "${rotulo}" não encontrado`);
  }
  return (dt.nextElementSibling?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('T-A15 resumo do mês (F2-S7)', () => {
  async function abrir(backend: HttpTestingController, dados = resumo()) {
    const fixture = TestBed.createComponent(ResumoDoMesTela);
    await estabilizar(fixture);
    const req = backend.expectOne((r) => r.url === RESUMO);
    expect(req.request.params.get('competencia')).toBe(competenciaAtual());
    req.flush(dados);
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('abre no mês corrente com os totais em texto, sem gráfico', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(campoPorRotulo(el, 'Mês').value).toBe(competenciaAtual());
    const [ano, mes] = competenciaAtual().split('-');
    expect(texto(el)).toContain(
      `Recebido: o dinheiro que entrou em ${mes}/${ano}, pela data do pagamento, de qualquer mês de serviço. ` +
        `Em aberto e cancelados: o que vence em ${mes}/${ano}.`,
    );
    expect(valorDe(el, 'Previsto')).toBe('R$ 1.330,00 (3 lançamentos)');
    expect(valorDe(el, 'Recebido')).toBe('R$ 130,00 (2 lançamentos)');
    expect(valorDe(el, 'Em aberto')).toBe('R$ 1.200,00 (1 lançamento)');
    expect(valorDe(el, 'Dos quais vencido')).toBe('R$ 1.200,00 (1 lançamento)');
    expect(valorDe(el, 'Cancelados')).toBe('R$ 100,00 (1 lançamento)');
    expect(el.querySelector('canvas, svg[role="img"]')).toBeNull();
  });

  it('mostra o recebido por forma, com as quatro formas', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(texto(el)).toContain('Recebido por forma de pagamento');
    expect(valorDe(el, 'Pix')).toBe('R$ 130,00 (2 lançamentos)');
    expect(valorDe(el, 'Dinheiro')).toBe('R$ 0,00 (0 lançamentos)');
    expect(valorDe(el, 'Boleto')).toBe('R$ 0,00 (0 lançamentos)');
    expect(valorDe(el, 'Outro')).toBe('R$ 0,00 (0 lançamentos)');
  });

  it('mostra o recebido por mês de referência, com as taxas à parte', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(texto(el)).toContain('Recebido por mês de referência');
    expect(valorDe(el, 'Referente a 11/2026')).toBe('R$ 100,00 (1 lançamento)');
    expect(valorDe(el, 'Taxas')).toBe('R$ 30,00 (1 lançamento)');
  });

  it('sem recebido no mês, não mostra o recebido por mês de referência', async () => {
    const backend = preparar();
    const { el } = await abrir(backend, resumo({ recebidoPorReferencia: [] }));
    expect(texto(el)).not.toContain('Recebido por mês de referência');
  });

  it('lista inadimplentes e suspensos com selo, em aberto e link para a ficha, sem telefone', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    const itens = Array.from(el.querySelectorAll('.lista li'));
    expect(itens).toHaveLength(2);
    expect(itens[0].querySelector('a')!.getAttribute('href')).toBe('/diretoria/associados/7');
    expect(itens[0].querySelector('app-badge-status')!.textContent).toContain('SUSPENSO');
    expect(texto(itens[1] as HTMLElement)).toContain('Bruno Reis');
    expect(texto(itens[1] as HTMLElement)).toContain('INADIMPLENTE');
    expect(texto(itens[1] as HTMLElement)).toContain('Em aberto: R$ 1.200,00');
    expect(texto(itens[1] as HTMLElement)).toContain('Inadimplente desde 25/11/2026');
  });

  it('sem ninguém em atenção, diz isso', async () => {
    const backend = preparar();
    const { el } = await abrir(backend, resumo({ inadimplentesESuspensos: [] }));
    expect(texto(el)).toContain('Ninguém inadimplente ou suspenso hoje.');
  });

  it('troca de mês e pede o resumo do mês escolhido', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    const anterior = somarMeses(competenciaAtual(), -1);
    const seletor = campoPorRotulo(el, 'Mês') as unknown as HTMLSelectElement;
    expect(seletor.options).toHaveLength(14);
    seletor.value = anterior;
    seletor.dispatchEvent(new Event('change'));
    await estabilizar(fixture);
    const req = backend.expectOne((r) => r.url === RESUMO);
    expect(req.request.params.get('competencia')).toBe(anterior);
    req.flush(resumo({ competencia: anterior, recebido: { quantidade: 1, total: 50 } }));
    await rodar(fixture);
    expect(valorDe(el, 'Recebido')).toBe('R$ 50,00 (1 lançamento)');
  });

  it('mês sem lançamento: avisa e ainda oferece a planilha', async () => {
    const backend = preparar();
    const { el } = await abrir(
      backend,
      resumo({
        previsto: zero,
        recebido: zero,
        emAberto: zero,
        vencido: zero,
        cancelado: zero,
        recebidoPorForma: [],
        recebidoPorReferencia: [],
        inadimplentesESuspensos: [],
      }),
    );
    expect(texto(el)).toContain('Nenhum lançamento neste mês.');
    expect(el.querySelector('dl')).toBeNull();
    expect(botaoPorTexto(el, 'Baixar planilha')).toBeTruthy();
  });

  it('erro ao carregar mostra a mensagem e Tentar de novo pede outra vez', async () => {
    const backend = preparar();
    const fixture = TestBed.createComponent(ResumoDoMesTela);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    backend.expectOne((r) => r.url === RESUMO).flush({}, { status: 500, statusText: 'Erro' });
    await rodar(fixture);
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    botaoPorTexto(el, 'Tentar de novo').click();
    await estabilizar(fixture);
    backend.expectOne((r) => r.url === RESUMO).flush(resumo());
    await rodar(fixture);
    expect(valorDe(el, 'Previsto')).toBe('R$ 1.330,00 (3 lançamentos)');
  });

  it('sem rede não chama a API e diz que precisa de internet', async () => {
    const backend = preparar();
    TestBed.inject(ConexaoService).online.set(false);
    const fixture = TestBed.createComponent(ResumoDoMesTela);
    await rodar(fixture);
    backend.expectNone((r) => r.url === RESUMO);
    expect(texto(fixture.nativeElement as HTMLElement)).toContain('Sem conexão. Tente novamente.');
  });

  it('Baixar planilha salva cobranca-AAAA-MM.csv e avisa sobre a privacidade', async () => {
    const backend = preparar();
    const salvar = vi.spyOn(TestBed.inject(SalvarArquivo), 'salvar').mockImplementation(() => undefined);
    const { fixture, el } = await abrir(backend);
    expect(texto(el)).toContain(
      'A planilha tem nomes e valores dos associados. Guarde e envie só para quem precisa, como o contador.',
    );
    botaoPorTexto(el, 'Baixar planilha').click();
    await estabilizar(fixture);
    const req = backend.expectOne((r) => r.url === `${RESUMO}/planilha`);
    expect(req.request.params.get('competencia')).toBe(competenciaAtual());
    expect(req.request.responseType).toBe('blob');
    const csv = new Blob(['﻿"Nome"'], { type: 'text/csv' });
    req.flush(csv);
    await rodar(fixture);
    expect(salvar).toHaveBeenCalledWith(csv, `cobranca-${competenciaAtual()}.csv`);
  });

  it('sem rede, Baixar planilha avisa e não chama a API', async () => {
    const backend = preparar();
    const salvar = vi.spyOn(TestBed.inject(SalvarArquivo), 'salvar').mockImplementation(() => undefined);
    const { fixture, el } = await abrir(backend);
    TestBed.inject(ConexaoService).online.set(false);
    botaoPorTexto(el, 'Baixar planilha').click();
    await rodar(fixture);
    backend.expectNone((r) => r.url === `${RESUMO}/planilha`);
    expect(salvar).not.toHaveBeenCalled();
    expect(texto(el)).toContain('Sem conexão. Para baixar a planilha é preciso internet.');
  });
});
