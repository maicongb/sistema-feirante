import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { ArmazenamentoLocal, CHAVE_PRODUTOS, CHAVE_RESERVAS } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { FaixaConexao } from '../../../shared/ui/faixa-conexao';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { Pendencias } from './pendencias';

const tokenDe = (associadoId: number) =>
  `c.${btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '')}.a`;

async function preparar(associadoId = 7) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  TestBed.inject(SessaoService).entrar({
    accessToken: tokenDe(associadoId),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  const fila = TestBed.inject(FilaDeEnvio);
  const armazenamento = TestBed.inject(ArmazenamentoLocal);
  await fila.iniciar(associadoId);
  return { fila, armazenamento, backend: TestBed.inject(HttpTestingController), conexao: TestBed.inject(ConexaoService) };
}

/** Põe ações direto na fila do aparelho, sem passar pelo envio. */
async function colocar(fila: FilaDeEnvio, armazenamento: ArmazenamentoLocal, acoes: Parameters<ArmazenamentoLocal['adicionarNaFila']>[0][]) {
  const salvas = [];
  for (const a of acoes) {
    salvas.push(await armazenamento.adicionarNaFila(a));
  }
  fila.acoes.set(salvas);
}

const base = { proximaTentativa: Date.now() + 120_000, tentativas: 1, associadoId: 7 } as const;

describe('T-F11 pendências (S9, US-38)', () => {
  it('sem ação na fila diz que tudo foi enviado e avisa que o envio só acontece com o app aberto', async () => {
    await preparar();
    const fixture = TestBed.createComponent(Pendencias);
    await estabilizar(fixture);
    const t = texto(fixture.nativeElement);
    expect(t).toContain('Nenhuma pendência. Tudo foi enviado.');
    expect(t).toContain('O envio só acontece com o app aberto');
  });

  it('lista a fila em ordem, com descrição legível, selo em texto e ícone e o motivo da falha', async () => {
    const { fila, armazenamento } = await preparar();
    await armazenamento.gravarDado(CHAVE_PRODUTOS, {
      associadoId: 7,
      gravadoEm: Date.now(),
      valor: [{ id: 5, nome: 'Tomate', categoriaId: 1, categoria: 'x', disponivel: true }],
    });
    await armazenamento.gravarDado(CHAVE_RESERVAS, {
      associadoId: 7,
      gravadoEm: Date.now(),
      valor: [{ id: 9, codigo: 'R-ABC123', estado: 'PENDENTE', clienteNome: 'Maria Cliente', clienteTelefone: '+5511999999999' }],
    });
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'disponibilidade', metodo: 'PUT', rota: '/x', corpo: { disponivel: false }, produtoId: 5, estado: 'pendente' },
      { ...base, tipo: 'reserva', metodo: 'POST', rota: '/y', reservaId: 9, acaoReserva: 'confirmacao', estado: 'falhou', ultimoErro: 'Esta reserva expirou.' },
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 3, estado: 'pendente' },
    ]);
    const fixture = TestBed.createComponent(Pendencias);
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r, 20));
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const itens = Array.from(el.querySelectorAll('ol li')).map((li) => texto(li as HTMLElement));
    expect(itens).toHaveLength(3);
    expect(itens[0]).toContain('Marcar “Tomate” como indisponível');
    expect(itens[0]).toContain('Pendente de envio');
    expect(itens[1]).toContain('Confirmar a reserva R-ABC123');
    expect(itens[1]).toContain('Falhou');
    expect(itens[1]).toContain('Esta reserva expirou.');
    expect(itens[2]).toContain('Marcar um comunicado como lido');
    expect(el.querySelectorAll('app-selo-fila svg').length).toBe(3);
    // LGPD: nada do cliente na descrição.
    expect(texto(el)).not.toContain('Maria Cliente');
    expect(texto(el)).not.toContain('99999');
  });

  it('"Tentar de novo" volta a ação a pendente e envia', async () => {
    const { fila, armazenamento, backend } = await preparar();
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'reserva', metodo: 'POST', rota: '/y', reservaId: 9, acaoReserva: 'confirmacao', estado: 'falhou', ultimoErro: 'Esta reserva expirou.' },
    ]);
    const fixture = TestBed.createComponent(Pendencias);
    await estabilizar(fixture);
    botaoPorTexto(fixture.nativeElement, 'Tentar de novo').click();
    await new Promise((r) => setTimeout(r, 10));
    const req = backend.expectOne('/api/v1/feirante/reservas/9/confirmacao');
    req.flush({ id: 9, codigo: 'R-1', estado: 'CONFIRMADA', diaFeira: '2026-12-12', retiradaHorario: '08:00', itens: [], criadoEm: '', fechamentoEm: '' });
    await new Promise((r) => setTimeout(r, 10));
    await estabilizar(fixture);
    expect(fila.acoes()).toHaveLength(0);
    expect(texto(fixture.nativeElement)).toContain('Nenhuma pendência');
  });

  it('"Descartar" pede confirmação com a consequência e só remove ao confirmar', async () => {
    const { fila, armazenamento } = await preparar();
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'reserva', metodo: 'POST', rota: '/y', reservaId: 9, acaoReserva: 'recusa', estado: 'falhou', ultimoErro: 'Esta reserva expirou.' },
    ]);
    const fixture = TestBed.createComponent(Pendencias);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Descartar').click();
    await estabilizar(fixture);
    expect(el.querySelector('[role="dialog"]')).not.toBeNull();
    expect(texto(el)).toContain('o cliente não é avisado por aqui');
    botaoPorTexto(el.querySelector('[role="dialog"]') as HTMLElement, 'Voltar').click();
    await estabilizar(fixture);
    expect(fila.acoes()).toHaveLength(1);
    botaoPorTexto(el, 'Descartar').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]') as HTMLElement, 'Descartar').click();
    await new Promise((r) => setTimeout(r, 10));
    await estabilizar(fixture);
    expect(fila.acoes()).toHaveLength(0);
    expect(await armazenamento.listarFila()).toHaveLength(0);
  });

  it('com a sessão acabada (401) a fila fica pausada, sem perder nada, e a tela pede para entrar de novo', async () => {
    const { fila, armazenamento } = await preparar();
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'pagamento', metodo: 'POST', rota: '/p', lancamentoId: 4, estado: 'pendente' },
    ]);
    fila.pausada.set(true);
    const fixture = TestBed.createComponent(Pendencias);
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).toContain('Entre de novo para enviar as ações.');
    expect(texto(fixture.nativeElement)).toContain('Avisar o pagamento de uma cobrança');
    expect(fila.acoes()).toHaveLength(1);
  });
});

describe('faixa de conexão estendida (S9)', () => {
  async function faixa(comPendencias = true) {
    const ctx = await preparar();
    const fixture = TestBed.createComponent(FaixaConexao);
    fixture.componentRef.setInput('comPendencias', comPendencias);
    await estabilizar(fixture);
    return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('com conexão e uma falha: "1 ação falhou." com o link; com várias, no plural; some ao resolver', async () => {
    const { fila, armazenamento, fixture, el } = await faixa();
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 3, estado: 'falhou', ultimoErro: 'x' },
    ]);
    await estabilizar(fixture);
    expect(texto(el)).toContain('1 ação falhou.');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/pendencias');
    expect(el.getAttribute('role')).toBe('status');
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 3, estado: 'falhou', ultimoErro: 'x' },
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 4, estado: 'falhou', ultimoErro: 'x' },
    ]);
    await estabilizar(fixture);
    expect(texto(el)).toContain('2 ações falharam.');
    await fila.descartarAcao(fila.acoes()[0].id);
    await fila.descartarAcao(fila.acoes()[0].id);
    await estabilizar(fixture);
    expect(texto(el)).not.toContain('falhou');
  });

  it('sem conexão e com ação aguardando mostra o link para as pendências', async () => {
    const { fila, armazenamento, fixture, el, conexao } = await faixa();
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 3, estado: 'pendente' },
    ]);
    (conexao as unknown as { online: { set(v: boolean): void } }).online.set(false);
    await estabilizar(fixture);
    expect(texto(el)).toContain('1 aguardando · Ver pendências');
  });

  it('fora do layout do feirante (vitrine) não mostra link de pendências', async () => {
    const { fila, armazenamento, fixture, el } = await faixa(false);
    await colocar(fila, armazenamento, [
      { ...base, tipo: 'leitura', metodo: 'POST', rota: '/z', comunicadoId: 3, estado: 'falhou', ultimoErro: 'x' },
    ]);
    await estabilizar(fixture);
    expect(el.querySelector('a')).toBeNull();
  });
});
