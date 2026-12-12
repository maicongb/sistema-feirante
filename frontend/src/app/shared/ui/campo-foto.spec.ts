import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { ConexaoService } from '../../core/conexao.service';
import { botaoPorTexto, estabilizar, texto } from '../../../testing/ajudas';
import { ReduzirFoto } from '../util/reduzir-foto';
import { CampoFoto, ComFoto, FOTO_GRANDE_DEMAIS, FOTO_NAO_E_FOTO, FOTO_NAO_ENVIADA } from './campo-foto';

@Component({
  imports: [CampoFoto],
  template: `
    <app-campo-foto
      rotulo="Foto do produto"
      [fotoId]="fotoId()"
      [carregar]="carregar"
      [enviar]="enviar"
      [apagar]="apagar"
      (trocou)="trocas.push($event)"
    />
  `,
})
class Hospede {
  readonly fotoId = signal<string | null>(null);
  readonly trocas: (string | null)[] = [];
  readonly envios: Blob[] = [];
  respostaDoEnvio = new Subject<ComFoto>();
  respostaDaRemocao = new Subject<ComFoto>();
  carregamentos = 0;
  readonly carregar = (): Observable<Blob> => {
    this.carregamentos++;
    return of(new Blob(['salva'], { type: 'image/jpeg' }));
  };
  readonly enviar = (foto: Blob): Observable<ComFoto> => {
    this.envios.push(foto);
    this.respostaDoEnvio = new Subject<ComFoto>();
    return this.respostaDoEnvio;
  };
  readonly apagar = (): Observable<ComFoto> => {
    this.respostaDaRemocao = new Subject<ComFoto>();
    return this.respostaDaRemocao;
  };
}

async function folga(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function abrir(reduzida: Blob | null = new Blob(['reduzida'], { type: 'image/jpeg' })) {
  const reduzir = vi.fn().mockResolvedValue(reduzida);
  TestBed.configureTestingModule({ providers: [{ provide: ReduzirFoto, useValue: { reduzir } }] });
  const conexao = TestBed.inject(ConexaoService);
  conexao.online.set(true);
  const fixture = TestBed.createComponent(Hospede);
  const el = fixture.nativeElement as HTMLElement;
  const hospede = fixture.componentInstance;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  const escolher = async (arquivo = new File(['x'.repeat(5000)], 'foto.jpg', { type: 'image/jpeg' })) => {
    const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
    campo.dispatchEvent(new Event('change'));
    await assentar();
  };
  return { fixture, el, hospede, assentar, escolher, reduzir, conexao };
}

const previa = (el: HTMLElement) => el.querySelector<HTMLImageElement>('img[alt="Prévia da foto"]');

describe('campo de foto (F2-S3)', () => {
  it('sem foto: "Sem foto." e "Escolher foto"; o campo pede só imagens', async () => {
    const { el, hospede } = await abrir();
    expect(texto(el)).toContain('Foto do produto');
    expect(texto(el)).toContain('Sem foto.');
    expect(botaoPorTexto(el, 'Escolher foto')).toBeTruthy();
    expect(el.querySelector('input[type="file"]')!.getAttribute('accept')).toBe('image/*');
    expect(texto(el)).not.toContain('Remover foto');
    expect(hospede.carregamentos).toBe(0);
  });

  it('com foto salva: mostra a prévia dela e "Remover foto"', async () => {
    const { el, hospede, assentar } = await abrir();
    hospede.fotoId.set('a1');
    await assentar();
    expect(hospede.carregamentos).toBe(1);
    expect(previa(el)?.src).toMatch(/^data:image\/jpeg;base64,/);
    expect(texto(el)).toContain('Remover foto');
  });

  it('escolher reduz no aparelho, mostra a prévia e salva a foto reduzida', async () => {
    const reduzida = new Blob(['reduzida'], { type: 'image/jpeg' });
    const { el, hospede, assentar, escolher, reduzir } = await abrir(reduzida);
    await escolher();
    expect(reduzir).toHaveBeenCalledTimes(1);
    expect(previa(el)).not.toBeNull();
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar();
    expect(hospede.envios).toEqual([reduzida]);
    hospede.respostaDoEnvio.next({ fotoId: 'nova' });
    hospede.respostaDoEnvio.complete();
    await assentar();
    expect(texto(el)).toContain('Foto salva.');
    expect(hospede.trocas).toEqual(['nova']);
    expect(texto(el)).toContain('Remover foto');
    // A tela devolve o fotoId novo: o campo não busca de novo a foto que já está na tela.
    hospede.fotoId.set('nova');
    await assentar();
    expect(hospede.carregamentos).toBe(0);
  });

  it('falha de rede: "Foto não enviada." e "Tentar de novo", a prévia fica e a foto salva não muda', async () => {
    const { el, hospede, assentar, escolher } = await abrir();
    hospede.fotoId.set('antiga');
    await assentar();
    await escolher();
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar();
    hospede.respostaDoEnvio.error(new HttpErrorResponse({ status: 0 }));
    await assentar();
    expect(texto(el)).toContain(FOTO_NAO_ENVIADA);
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(previa(el)).not.toBeNull();
    expect(hospede.trocas).toEqual([]);
    botaoPorTexto(el, 'Tentar de novo').click();
    await assentar();
    expect(hospede.envios).toHaveLength(2);
    hospede.respostaDoEnvio.next({ fotoId: 'nova' });
    hospede.respostaDoEnvio.complete();
    await assentar();
    expect(texto(el)).toContain('Foto salva.');
    expect(texto(el)).not.toContain(FOTO_NAO_ENVIADA);
    expect(hospede.trocas).toEqual(['nova']);
  });

  it('erro do servidor também deixa tentar de novo', async () => {
    const { el, hospede, assentar, escolher } = await abrir();
    await escolher();
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar();
    hospede.respostaDoEnvio.error(new HttpErrorResponse({ status: 503 }));
    await assentar();
    expect(texto(el)).toContain(FOTO_NAO_ENVIADA);
    expect(botaoPorTexto(el, 'Tentar de novo')).toBeTruthy();
  });

  it('arquivo que o aparelho não lê como imagem: avisa e não envia', async () => {
    const { el, hospede, escolher } = await abrir(null);
    await escolher(new File(['não sou foto'], 'texto.jpg', { type: 'image/jpeg' }));
    expect(texto(el)).toContain(FOTO_NAO_E_FOTO);
    expect(texto(el)).not.toContain('Salvar foto');
    expect(hospede.envios).toHaveLength(0);
  });

  it('o servidor recusa: mostra o motivo simples e descarta a escolhida', async () => {
    const { el, hospede, assentar, escolher } = await abrir();
    await escolher();
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar();
    hospede.respostaDoEnvio.error(
      new HttpErrorResponse({ status: 400, error: { detail: 'qualquer', codigo: 'FOTO_INVALIDA' } }),
    );
    await assentar();
    expect(texto(el)).toContain(FOTO_NAO_E_FOTO);
    expect(texto(el)).not.toContain('Tentar de novo');
    expect(texto(el)).toContain('Sem foto.');

    await escolher();
    botaoPorTexto(el, 'Salvar foto').click();
    await assentar();
    // 413 do nginx vem sem corpo da API.
    hospede.respostaDoEnvio.error(new HttpErrorResponse({ status: 413, error: '<html>413</html>' }));
    await assentar();
    expect(texto(el)).toContain(FOTO_GRANDE_DEMAIS);
  });

  it('sem conexão: "Salvar foto" fica desabilitado com a explicação e não envia', async () => {
    const { el, hospede, assentar, escolher, conexao } = await abrir();
    await escolher();
    conexao.online.set(false);
    await assentar();
    const salvar = botaoPorTexto(el, 'Salvar foto');
    expect(salvar.getAttribute('aria-disabled')).toBe('true');
    expect(texto(el)).toContain('Sem conexão. Para salvar a foto é preciso internet.');
    salvar.click();
    await assentar();
    expect(hospede.envios).toHaveLength(0);
  });

  it('remover apaga a foto e avisa a tela', async () => {
    const { el, hospede, assentar } = await abrir();
    hospede.fotoId.set('a1');
    await assentar();
    botaoPorTexto(el, 'Remover foto').click();
    await assentar();
    hospede.respostaDaRemocao.next({ fotoId: null });
    hospede.respostaDaRemocao.complete();
    await assentar();
    expect(texto(el)).toContain('Foto removida.');
    expect(texto(el)).toContain('Sem foto.');
    expect(hospede.trocas).toEqual([null]);
  });
});
