import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { estabilizar, texto } from '../../../testing/ajudas';
import { DiretoriaLayout, textoDaMudanca } from './diretoria-layout';

/** SEG-02: aviso, em todas as telas da Diretoria, de que o destino do Pix ou o WhatsApp mudou nos últimos 7 dias. */

const RECENTES = '/api/v1/admin/configuracao/mudancas-recentes';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  return TestBed.inject(HttpTestingController);
}

describe('SEG-02 aviso de mudança no pagamento', () => {
  it('descreve um ou mais campos no fuso da associação', () => {
    expect(textoDaMudanca({ quando: '2026-12-14T13:32:00Z', campos: ['chavePix'] })).toBe(
      'A chave Pix mudou em 14/12/2026 às 10:32.',
    );
    expect(
      textoDaMudanca({ quando: '2026-12-14T13:32:00Z', campos: ['chavePix', 'pixNomeRecebedor', 'whatsappAssociacao'] }),
    ).toBe('A chave Pix, o nome do recebedor do Pix e o WhatsApp da associação mudaram em 14/12/2026 às 10:32.');
  });

  it('mostra a faixa quando há mudança recente e nada quando não há', async () => {
    const backend = preparar();
    const fixture = TestBed.createComponent(DiretoriaLayout);
    await estabilizar(fixture);
    backend.expectOne(RECENTES).flush([{ quando: '2026-12-14T13:32:00Z', campos: ['chavePix'] }]);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('A chave Pix mudou em 14/12/2026 às 10:32.');
    expect(texto(el)).toContain('Se ninguém da Diretoria combinou isso, troque as senhas');
    expect(el.querySelector('button[aria-label*="Fechar"]')).toBeNull();

    const vazio = TestBed.createComponent(DiretoriaLayout);
    await estabilizar(vazio);
    backend.expectOne(RECENTES).flush([]);
    await estabilizar(vazio);
    expect(texto(vazio.nativeElement as HTMLElement)).not.toContain('mudou em');
  });
});
