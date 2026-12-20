import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { DadosDePagamento, LancamentoDoFeirante, SituacaoCobranca } from '../../../core/http/api.service';
import { ArmazenamentoLocal } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { ReduzirFoto } from '../../../shared/util/reduzir-foto';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { CobrancaFeirante } from './cobranca-feirante';
import { AVISO_DO_COMPROVANTE } from './comprovante-do-lancamento';
import { Mensalidades } from './mensalidades';

function tokenDe(associadoId: number): string {
  const corpo = btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '');
  return `cabecalho.${corpo}.assinatura`;
}

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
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

const SITUACAO: SituacaoCobranca = {
  status: 'inadimplente',
  inadimplenteDesde: '2026-12-01',
  diasToleranciaRestantes: 5,
  visivelNaVitrine: true,
  totalEmAberto: 150,
  totalVencido: 120,
};

const lanc = (id: number, extra: Partial<LancamentoDoFeirante> = {}): LancamentoDoFeirante => ({
  id,
  tipo: 'MENSALIDADE',
  competencia: '2026-11',
  descricao: 'Mensalidade 11/2026',
  valor: 120,
  vencimento: '2026-12-01',
  estado: 'EM_ABERTO',
  vencido: true,
  mensagemSugerida: 'Olá! Sou Maria. Estou informando o pagamento.',
  ...extra,
});

const PIX: DadosDePagamento = { chavePix: 'associacao@pix.org', whatsappAssociacao: '+5511911112222' };

async function abrir(extras: Provider[] = []) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ...extras],
  });
  TestBed.inject(SessaoService).entrar({
    accessToken: tokenDe(7),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  const armazenamento = TestBed.inject(ArmazenamentoLocal);
  await armazenamento.limparTudo();
  const fixture = TestBed.createComponent(Mensalidades);
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  const backend = TestBed.inject(HttpTestingController);
  const carregar = async (situacao = SITUACAO, lancamentos: LancamentoDoFeirante[] = [], pagamento = PIX) => {
    (await pedido(backend, '/api/v1/feirante/situacao')).flush(situacao);
    (await pedido(backend, '/api/v1/feirante/lancamentos')).flush(lancamentos);
    (await pedido(backend, '/api/v1/feirante/pagamento')).flush(pagamento);
    await assentar();
  };
  return {
    el,
    assentar,
    backend,
    carregar,
    armazenamento,
    conexao: TestBed.inject(ConexaoService),
    fila: TestBed.inject(FilaDeEnvio),
    cobranca: TestBed.inject(CobrancaFeirante),
  };
}

function clicarSemNavegar(el: HTMLElement): void {
  el.addEventListener('click', (e) => e.preventDefault());
  el.click();
}

describe('T-F9 mensalidades', () => {
  it('lista com selo em texto e ícone, e "pagamento informado" não esconde o vencido', async () => {
    const { el, carregar } = await abrir();
    await carregar(SITUACAO, [
      lanc(1, { pagamentoInformadoEm: '2026-12-10T12:00:00Z' }),
      lanc(2, { estado: 'PAGO', vencido: false, pagoEm: '2026-11-05', descricao: 'Mensalidade 10/2026', mensagemSugerida: undefined }),
    ]);
    const t = texto(el);
    expect(t).toContain('Mensalidade 11/2026');
    expect(t).toContain('R$ 120,00');
    expect(t).toContain('Vencido');
    expect(t).toContain('Pagamento informado');
    expect(t).toContain('Pago');
    expect(t).toContain('INADIMPLENTE');
    expect(t).toContain('Em aberto: R$ 150,00');
    expect(el.querySelectorAll('app-selo-lancamento app-icone').length).toBe(2);
    // Só o lançamento em aberto oferece "Informar pagamento".
    expect(el.querySelectorAll('a[href^="https://wa.me/"]').length).toBe(1);
    expect(t).toContain('Seu prazo continua contando até ela dar a baixa');
  });

  it('sem lançamentos mostra o estado vazio, e sem chave Pix avisa para falar com a Diretoria', async () => {
    const { el, carregar } = await abrir();
    await carregar({ ...SITUACAO, status: 'ativo', totalEmAberto: 0, totalVencido: 0 }, [], {});
    expect(texto(el)).toContain('Nenhuma mensalidade ainda.');
    expect(texto(el)).toContain('A Diretoria ainda não cadastrou a chave Pix. Fale com ela.');
    expect(texto(el)).not.toContain('Copiar chave Pix');
  });

  it('copia a chave e só então diz "Chave copiada"', async () => {
    const { el, carregar, assentar } = await abrir();
    const gravar = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: gravar }, configurable: true });
    await carregar(SITUACAO, [lanc(1)]);
    expect(texto(el)).not.toContain('Chave copiada');
    botaoPorTexto(el, 'Copiar chave Pix').click();
    await assentar();
    expect(gravar).toHaveBeenCalledWith('associacao@pix.org');
    expect(texto(el)).toContain('Chave copiada');
  });

  it('sem permissão do aparelho, não diz copiada e mostra a chave para selecionar', async () => {
    const { el, carregar, assentar } = await abrir();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) },
      configurable: true,
    });
    await carregar(SITUACAO, [lanc(1)]);
    botaoPorTexto(el, 'Copiar chave Pix').click();
    await assentar();
    expect(texto(el)).not.toContain('Chave copiada');
    expect(texto(el)).toContain('Toque e segure a chave acima para copiar');
    expect(el.querySelector('.chave')?.textContent).toContain('associacao@pix.org');
  });

  it('informar abre o WhatsApp com a mensagem pronta e registra; nunca diz "Enviado" antes do servidor', async () => {
    const { el, carregar, assentar, backend, fila } = await abrir();
    await fila.iniciar(7);
    await carregar(SITUACAO, [lanc(1)]);
    const link = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
    expect(link.getAttribute('href')).toBe(
      `https://wa.me/5511911112222?text=${encodeURIComponent('Olá! Sou Maria. Estou informando o pagamento.')}`,
    );
    expect(link.getAttribute('target')).toBe('_blank');
    clicarSemNavegar(link);
    await assentar();
    const envio = await pedido(backend, '/api/v1/feirante/lancamentos/1/pagamento-informado', 'POST');
    expect(texto(el)).not.toContain('Enviado');
    envio.flush({ informadoEm: '2026-12-11T15:00:00Z', whatsappAssociacao: '+5511911112222', mensagemSugerida: 'x' });
    await assentar();
    expect(texto(el)).toContain('Informado em');
    expect(texto(el)).toContain('Pagamento informado');
    // O lançamento continua em aberto: só a Diretoria dá a baixa.
    expect(texto(el)).toContain('Vencido');
    expect(texto(el)).not.toContain('Pago ');
  });

  it('sem rede, o aviso entra na fila com "Pendente de envio"', async () => {
    const { el, carregar, assentar, backend, fila, conexao } = await abrir();
    await fila.iniciar(7);
    await carregar(SITUACAO, [lanc(1)]);
    conexao.online.set(false);
    clicarSemNavegar(el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!);
    await assentar();
    expect(texto(el)).toContain('Pendente de envio');
    expect(backend.match('/api/v1/feirante/lancamentos/1/pagamento-informado').length).toBe(0);
    expect(fila.acoes().length).toBe(1);
  });

  it('409 vira "Falhou" com o motivo e "Descartar"', async () => {
    const { el, carregar, assentar, backend, fila } = await abrir();
    await fila.iniciar(7);
    await carregar(SITUACAO, [lanc(1)]);
    clicarSemNavegar(el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!);
    await assentar();
    (await pedido(backend, '/api/v1/feirante/lancamentos/1/pagamento-informado', 'POST')).flush(
      { detail: 'Esta cobrança já foi paga. Não precisa informar.', codigo: 'LANCAMENTO_JA_PAGO' },
      { status: 409, statusText: 'Conflict' },
    );
    await assentar();
    expect(texto(el)).toContain('Falhou');
    expect(texto(el)).toContain('Esta cobrança já foi paga. Não precisa informar.');
    botaoPorTexto(el, 'Descartar').click();
    await assentar();
    expect(texto(el)).not.toContain('Falhou');
  });

  it('sem WhatsApp configurado, o botão ainda marca o lançamento e explica', async () => {
    const { el, carregar, assentar, backend, fila } = await abrir();
    await fila.iniciar(7);
    await carregar(SITUACAO, [lanc(1)], { chavePix: 'associacao@pix.org' });
    expect(el.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    expect(texto(el)).toContain('A associação ainda não cadastrou o WhatsApp');
    botaoPorTexto(el, 'Informar pagamento').click();
    await assentar();
    await pedido(backend, '/api/v1/feirante/lancamentos/1/pagamento-informado', 'POST');
  });

  it('sem rede, abre a cópia guardada no aparelho com "Atualizado em", e o logout a apaga', async () => {
    const { el, assentar, backend, armazenamento, cobranca } = await abrir();
    await armazenamento.gravarDado('cobranca', {
      associadoId: 7,
      valor: { situacao: SITUACAO, lancamentos: [lanc(1)], pagamento: PIX },
      gravadoEm: Date.now(),
    });
    (await pedido(backend, '/api/v1/feirante/situacao')).error(new ProgressEvent('error'));
    (await pedido(backend, '/api/v1/feirante/lancamentos')).error(new ProgressEvent('error'));
    (await pedido(backend, '/api/v1/feirante/pagamento')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('Atualizado em');
    expect(texto(el)).toContain('Mensalidade 11/2026');
    expect(texto(el)).toContain('associacao@pix.org');
    cobranca.limpar();
    await assentar();
    expect(cobranca.situacao()).toBeNull();
    expect(cobranca.pagamento()).toBeNull();
  });

  it('cópia de outro feirante não é mostrada', async () => {
    const { el, assentar, backend, armazenamento } = await abrir();
    await armazenamento.gravarDado('cobranca', {
      associadoId: 99,
      valor: { situacao: SITUACAO, lancamentos: [lanc(1)], pagamento: PIX },
      gravadoEm: Date.now(),
    });
    (await pedido(backend, '/api/v1/feirante/situacao')).error(new ProgressEvent('error'));
    (await pedido(backend, '/api/v1/feirante/lancamentos')).error(new ProgressEvent('error'));
    (await pedido(backend, '/api/v1/feirante/pagamento')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    expect(texto(el)).not.toContain('associacao@pix.org');
  });

  describe('Pix com valor (F2-S8)', () => {
    const CODIGO = '00020126420014br.gov.bcb.pix0120feira@associacao.org5204000053039865406120.005802BR5910Associacao6008Brasilia62090505LANC16304ABCD';

    it('só nas cobranças em aberto com código; copia e só então confirma, sem informar pagamento', async () => {
      const { el, carregar, assentar, backend } = await abrir();
      const gravar = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: gravar }, configurable: true });
      await carregar(SITUACAO, [
        lanc(1, { pixCopiaECola: CODIGO }),
        lanc(2, { estado: 'PAGO', vencido: false, pagoEm: '2026-11-05', mensagemSugerida: undefined }),
        lanc(3),
      ]);
      const botoes = Array.from(el.querySelectorAll('button')).filter((b) => b.textContent?.includes('Copiar Pix com valor'));
      expect(botoes.length).toBe(1);
      expect(texto(el)).not.toContain('Pix com valor copiado');

      botoes[0].click();
      await assentar();
      expect(gravar).toHaveBeenCalledWith(CODIGO);
      expect(texto(el)).toContain('Pix com valor copiado. No app do banco, escolha Pix Copia e Cola e cole.');
      expect(texto(el)).not.toContain('Chave copiada');
      expect(backend.match((r) => r.method === 'POST').length).toBe(0);
    });

    it('sem permissão do aparelho, não diz copiado e mostra o código para selecionar', async () => {
      const { el, carregar, assentar } = await abrir();
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) },
        configurable: true,
      });
      await carregar(SITUACAO, [lanc(1, { pixCopiaECola: CODIGO })]);
      expect(el.querySelector('.codigo-pix')).toBeNull();
      botaoPorTexto(el, 'Copiar Pix com valor').click();
      await assentar();
      expect(texto(el)).not.toContain('Pix com valor copiado');
      expect(texto(el)).toContain('Não foi possível copiar. Toque e segure o código abaixo para copiar.');
      expect(el.querySelector('.codigo-pix')?.textContent).toContain(CODIGO);
    });

    it('com Pix com valor na tela, o botão da chave diz que copia só a chave', async () => {
      const { el, carregar } = await abrir();
      await carregar(SITUACAO, [lanc(1, { pixCopiaECola: CODIGO })]);
      expect(texto(el)).toContain('Copiar só a chave Pix');
      expect(texto(el)).toContain('Copiar Pix com valor');
    });

    it('sem código (configuração incompleta), a chave continua e o botão novo não aparece', async () => {
      const { el, carregar } = await abrir();
      await carregar(SITUACAO, [lanc(1)]);
      expect(texto(el)).toContain('Copiar chave Pix');
      expect(texto(el)).not.toContain('Copiar Pix com valor');
    });
  });

  describe('comprovante (F2-S4)', () => {
    it('só nas cobranças em aberto, fechado até pedir, com o aviso de privacidade e o selo', async () => {
      const { el, assentar, backend, carregar } = await abrir();
      await carregar(SITUACAO, [
        lanc(1),
        lanc(2, { comprovanteId: 'c2', descricao: 'Taxa de limpeza', tipo: 'TAXA' }),
        lanc(3, { estado: 'PAGO', vencido: false, pagoEm: '2026-11-05', comprovanteId: 'c3', mensagemSugerida: undefined }),
      ]);
      const t = texto(el);
      expect(el.querySelectorAll('app-comprovante-do-lancamento').length).toBe(2);
      expect(t).toContain('Anexar comprovante (opcional)');
      expect(t).toContain('Ver ou trocar comprovante');
      expect(el.querySelectorAll('app-selo-comprovante').length).toBe(2);
      expect(t).toContain('Comprovante enviado');
      expect(t).not.toContain(AVISO_DO_COMPROVANTE);
      expect(el.querySelector('app-campo-foto')).toBeNull();
      const anexar = botaoPorTexto(el, 'Anexar comprovante (opcional)');
      expect(anexar.getAttribute('aria-expanded')).toBe('false');
      expect(anexar.textContent).toContain('de Mensalidade 11/2026');

      botaoPorTexto(el, 'Ver ou trocar comprovante').click();
      await assentar();
      expect(texto(el)).toContain(AVISO_DO_COMPROVANTE);
      (await pedido(backend, '/api/v1/feirante/lancamentos/2/comprovante')).flush(
        new Blob(['print'], { type: 'image/jpeg' }),
      );
      await assentar();
      expect(el.querySelector('img[alt="Prévia do comprovante"]')).not.toBeNull();
      expect(texto(el)).toContain('Remover comprovante');
    });

    it('enviar o print marca o informe e mostra o selo; o WhatsApp continua ao alcance', async () => {
      const reduzida = new Blob(['reduzida'], { type: 'image/jpeg' });
      const reduzir = vi.fn().mockResolvedValue(reduzida);
      const { el, assentar, backend, carregar, conexao, cobranca } = await abrir([
        { provide: ReduzirFoto, useValue: { reduzir } },
      ]);
      conexao.online.set(true);
      await carregar(SITUACAO, [lanc(1)]);
      botaoPorTexto(el, 'Anexar comprovante (opcional)').click();
      await assentar();
      expect(texto(el)).toContain('Sem comprovante.');
      const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(campo, 'files', {
        value: [new File(['x'.repeat(5000)], 'print.png', { type: 'image/png' })],
        configurable: true,
      });
      campo.dispatchEvent(new Event('change'));
      await assentar();
      botaoPorTexto(el, 'Enviar comprovante').click();
      await assentar();
      const envio = await pedido(backend, '/api/v1/feirante/lancamentos/1/comprovante', 'PUT');
      expect(envio.request.body).toBe(reduzida);
      expect(envio.request.headers.get('Content-Type')).toBe('image/jpeg');
      envio.flush({ comprovanteId: 'c1', informadoEm: '2026-12-12T13:00:00Z' });
      await assentar();

      const t = texto(el);
      expect(t).toContain('Comprovante enviado.');
      expect(el.querySelector('app-selo-comprovante')).not.toBeNull();
      expect(t).toContain('Pagamento informado');
      expect(t).toContain('Ver ou trocar comprovante');
      expect(t).toContain('Enviar no WhatsApp de novo');
      expect(cobranca.lancamentos()![0].comprovanteId).toBe('c1');
      backend.expectNone('/api/v1/feirante/lancamentos/1/comprovante');
    });

    it('sem rede: "Enviar comprovante" fica desabilitado e nada sobe', async () => {
      const reduzir = vi.fn().mockResolvedValue(new Blob(['reduzida'], { type: 'image/jpeg' }));
      const { el, assentar, backend, carregar, conexao } = await abrir([{ provide: ReduzirFoto, useValue: { reduzir } }]);
      conexao.online.set(true);
      await carregar(SITUACAO, [lanc(1)]);
      botaoPorTexto(el, 'Anexar comprovante (opcional)').click();
      await assentar();
      const campo = el.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(campo, 'files', {
        value: [new File(['x'], 'print.jpg', { type: 'image/jpeg' })],
        configurable: true,
      });
      campo.dispatchEvent(new Event('change'));
      await assentar();
      conexao.online.set(false);
      await assentar();
      const enviar = botaoPorTexto(el, 'Enviar comprovante');
      expect(enviar.getAttribute('aria-disabled')).toBe('true');
      expect(texto(el)).toContain('Sem conexão. Para enviar o comprovante é preciso internet.');
      enviar.click();
      await assentar();
      backend.expectNone((r) => r.method === 'PUT');
    });
  });
});

describe('FI-S5 conta detalhada', () => {
  it('mostra como a conta foi feita, fechado até pedir; sem itens não mostra nada', async () => {
    const { el, carregar } = await abrir();
    await carregar(SITUACAO, [
      lanc(1, {
        valor: 162.5,
        itens: [
          { descricao: 'Quintas · Samambaia (01, 08, 15, 22, 29/04): 5 × R$ 32,50 = R$ 162,50', valor: 162.5 },
          { descricao: 'Feira de 21/04 cancelada: não cobrada', valor: null },
        ],
      }),
      lanc(2, { descricao: 'Mensalidade 10/2026' }),
    ]);
    const detalhes = el.querySelectorAll('details');
    expect(detalhes.length).toBe(1);
    expect(detalhes[0].open).toBe(false);
    expect(detalhes[0].querySelector('summary')!.textContent?.trim()).toBe('Como a conta foi feita');
    const linhas = Array.from(detalhes[0].querySelectorAll('li')).map((li) => li.textContent?.trim());
    expect(linhas).toEqual([
      'Quintas · Samambaia (01, 08, 15, 22, 29/04): 5 × R$ 32,50 = R$ 162,50',
      'Feira de 21/04 cancelada: não cobrada',
    ]);
  });
});
