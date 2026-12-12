import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConexaoService } from '../../core/conexao.service';
import { ComunicadoPublico } from '../../core/http/api.service';
import { SalvarArquivo, formatarTamanho } from '../../shared/util/documento';
import { botaoPorTexto, estabilizar, texto } from '../../../testing/ajudas';
import { AvisosDaFeira } from './avisos-da-feira';

const aviso = (id: number, extra: Partial<ComunicadoPublico> = {}): ComunicadoPublico => ({
  id,
  titulo: `Aviso ${id}`,
  texto: `Texto ${id}`,
  publicadoEm: '2026-12-10T15:00:00Z',
  validoAte: null,
  ...extra,
});

async function assentar(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
  }
  await estabilizar(fixture);
}

async function abrir(avisos: ComunicadoPublico[]) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  const backend = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(AvisosDaFeira);
  await estabilizar(fixture);
  backend.expectOne('/api/v1/public/comunicados').flush(avisos);
  await assentar(fixture);
  const salvar = vi.spyOn(TestBed.inject(SalvarArquivo), 'salvar').mockImplementation(() => undefined);
  return { backend, fixture, salvar, el: fixture.nativeElement as HTMLElement };
}

describe('avisos da feira: documento em PDF (F2-S6)', () => {
  it('o aviso com PDF mostra "Baixar documento (PDF, ...)" e baixa pela rota pública; o sem PDF não mostra', async () => {
    const { backend, fixture, salvar, el } = await abrir([aviso(1, { documentoTamanhoBytes: 870_400 }), aviso(2)]);
    const itens = el.querySelectorAll<HTMLElement>('li.aviso');
    expect(texto(itens[0])).toContain('Baixar documento (PDF, 850 KB)');
    expect(texto(itens[1])).not.toContain('Baixar documento');

    botaoPorTexto(itens[0], 'Baixar documento').click();
    const pedido = backend.expectOne('/api/v1/public/comunicados/1/documento');
    expect(pedido.request.responseType).toBe('blob');
    const pdf = new Blob(['%PDF-1.4 %%EOF'], { type: 'application/pdf' });
    pedido.flush(pdf);
    await assentar(fixture);
    expect(salvar).toHaveBeenCalledWith(pdf, 'comunicado-1.pdf');
  });

  it('sem rede, avisa e não pede; 404 vira "O documento não está mais disponível."', async () => {
    const { backend, fixture, salvar, el } = await abrir([aviso(1, { documentoTamanhoBytes: 2048 })]);
    const conexao = TestBed.inject(ConexaoService);
    conexao.online.set(false);
    botaoPorTexto(el, 'Baixar documento').click();
    await assentar(fixture);
    expect(texto(el)).toContain('Sem conexão. Para baixar o documento é preciso internet.');
    backend.expectNone('/api/v1/public/comunicados/1/documento');

    conexao.online.set(true);
    botaoPorTexto(el, 'Baixar documento').click();
    backend
      .expectOne('/api/v1/public/comunicados/1/documento')
      .flush(new Blob(['{}']), { status: 404, statusText: 'Not Found' });
    await assentar(fixture);
    expect(texto(el)).toContain('O documento não está mais disponível.');
    expect(salvar).not.toHaveBeenCalled();
  });
});

describe('tamanho do documento (P-2)', () => {
  it('KB abaixo de 1 MB e MB com uma casa decimal a partir dele', () => {
    expect(formatarTamanho(100)).toBe('1 KB');
    expect(formatarTamanho(870_400)).toBe('850 KB');
    expect(formatarTamanho(1_048_576)).toBe('1,0 MB');
    expect(formatarTamanho(1_258_291)).toBe('1,2 MB');
    expect(formatarTamanho(5_242_880)).toBe('5,0 MB');
  });
});
