import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, digitar, estabilizar, texto } from '../../../testing/ajudas';
import { competenciaAtual, somarMeses } from '../../shared/util/data';
import { Cobrancas } from './cobranca/cobrancas';
import { ConfiguracaoCobrancaTela } from './cobranca/configuracao-cobranca';

const ADMIN = '/api/v1/admin';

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

function submeter(el: HTMLElement): void {
  el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

const configuracao = (extra: Record<string, unknown> = {}) => ({
  toleranciaDias: 15,
  limiteReservasPendentes: 3,
  ...extra,
});

describe('T-A8 configuração de cobrança (S6)', () => {
  async function abrir(backend: HttpTestingController, config = configuracao()) {
    const fixture = TestBed.createComponent(ConfiguracaoCobrancaTela);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}/configuracao`).flush(config);
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('nasce vazia: campos em branco, tolerância 15 e limite 3', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(campoPorRotulo(el, 'Valor padrão por box (R$)').value).toBe('');
    expect(campoPorRotulo(el, 'Dia do vencimento, no mês seguinte (1 a 28)').value).toBe('');
    // Cobrança pós-paga (PP-5): a dica diz o efeito do dia.
    expect(texto(el)).toContain('Com 10, a mensalidade de dezembro vence em 10 de janeiro.');
    expect(campoPorRotulo(el, 'Tolerância em dias').value).toBe('15');
    expect(campoPorRotulo(el, 'Limite de reservas pendentes por telefone e banca').value).toBe('3');
  });

  it('salva valor em reais, dia e Pix, e avisa', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    digitar(el, 'Valor padrão por box (R$)', '1.234,50');
    digitar(el, 'Dia do vencimento, no mês seguinte (1 a 28)', '10');
    digitar(el, 'Chave Pix da associação', ' associacao@exemplo.org ');
    await estabilizar(fixture);
    digitar(el, 'Sua senha, para confirmar', 'senha da diretoria');
    submeter(el);
    const req = backend.expectOne(`${ADMIN}/configuracao`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      valorPadraoBox: 1234.5,
      diaVencimento: 10,
      toleranciaDias: 15,
      chavePix: 'associacao@exemplo.org',
      limiteReservasPendentes: 3,
      regraCobranca: 'MENSAL_POR_BOX',
      senhaAtual: 'senha da diretoria',
    });
    req.flush(configuracao({ valorPadraoBox: 1234.5, diaVencimento: 10, chavePix: 'associacao@exemplo.org' }));
    await rodar(fixture);
    expect(texto(el)).toContain('Configuração salva');
    expect(campoPorRotulo(el, 'Valor padrão por box (R$)').value).toBe('1234,50');
    // Gravado: a senha some até a próxima mudança no pagamento.
    expect(texto(el)).not.toContain('Sua senha, para confirmar');
  });

  it('SEG-02: mudar a chave Pix pede a senha antes de chamar a API; mudar só o valor, não', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, configuracao({ chavePix: 'feira@associacao.org' }));
    expect(texto(el)).not.toContain('Sua senha, para confirmar');
    digitar(el, 'Chave Pix da associação', 'outra@associacao.org');
    await estabilizar(fixture);
    expect(texto(el)).toContain('Todas as contas da Diretoria vão ver um aviso');
    submeter(el);
    await rodar(fixture);
    backend.expectNone(`${ADMIN}/configuracao`);
    expect(texto(el)).toContain('Digite a sua senha para confirmar esta mudança.');

    digitar(el, 'Chave Pix da associação', 'feira@associacao.org');
    digitar(el, 'Valor padrão por box (R$)', '90');
    await estabilizar(fixture);
    expect(texto(el)).not.toContain('Sua senha, para confirmar');
    submeter(el);
    const req = backend.expectOne(`${ADMIN}/configuracao`);
    expect(req.request.body.senhaAtual).toBeUndefined();
    req.flush(configuracao({ chavePix: 'feira@associacao.org', valorPadraoBox: 90 }));
  });

  it('FI-S5: cobra por dia de feira com o valor por feira, sem caixa de arredondamento', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, configuracao({ valorPadraoBox: 130, diaVencimento: 10 }));
    expect(texto(el)).toContain('Como a mensalidade é calculada?');
    const porDia = [...el.querySelectorAll<HTMLInputElement>('input[name="regra"]')].find((i) => i.value === 'POR_DIA')!;
    porDia.click();
    porDia.dispatchEvent(new Event('change'));
    await estabilizar(fixture);
    expect(el.textContent).not.toContain('Valor padrão por box (R$)');

    submeter(el);
    await rodar(fixture);
    backend.expectNone(`${ADMIN}/configuracao`);
    expect(texto(el)).toContain('Informe o valor por feira para cobrar por dia de feira.');

    digitar(el, 'Valor por feira (R$)', '32,50');
    // Valor exato, sem arredondar (pedido do usuário em 13/12/2026): a caixa saiu da tela.
    expect(el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(texto(el)).not.toContain('Arredondar');
    submeter(el);
    const req = backend.expectOne(`${ADMIN}/configuracao`);
    expect(req.request.body).toEqual({
      valorPadraoBox: 130,
      diaVencimento: 10,
      toleranciaDias: 15,
      limiteReservasPendentes: 3,
      regraCobranca: 'POR_DIA',
      valorPorFeira: 32.5,
    });
    req.flush(
      configuracao({
        valorPadraoBox: 130,
        diaVencimento: 10,
        regraCobranca: 'POR_DIA',
        valorPorFeira: 32.5,
      }),
    );
    await rodar(fixture);
    expect(texto(el)).toContain('Configuração salva');
    expect(campoPorRotulo(el, 'Valor por feira (R$)').value).toBe('32,50');
  });

  it('FI-S5: por dia e por lugar abre com o valor salvo e explica o valor dos lugares', async () => {
    const backend = preparar();
    const { el } = await abrir(
      backend,
      configuracao({ regraCobranca: 'POR_DIA_E_LOCAL', valorPorFeira: 32.5 }),
    );
    const marcada = el.querySelector<HTMLInputElement>('input[name="regra"]:checked')!;
    expect(marcada.value).toBe('POR_DIA_E_LOCAL');
    expect(campoPorRotulo(el, 'Valor por feira (R$)').value).toBe('32,50');
    expect(texto(el)).toContain('O valor de cada lugar fica em Dias de feira, Lugares.');
  });

  it('recusa dia 29, tolerância 91 e valor zero sem chamar a API', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    digitar(el, 'Valor padrão por box (R$)', '0');
    digitar(el, 'Dia do vencimento, no mês seguinte (1 a 28)', '29');
    digitar(el, 'Tolerância em dias', '91');
    submeter(el);
    await rodar(fixture);
    backend.expectNone(`${ADMIN}/configuracao`);
    expect(texto(el)).toContain('O vencimento deve ser do dia 1 ao dia 28.');
    expect(texto(el)).toContain('A tolerância deve ser de 0 a 90 dias.');
    expect(texto(el)).toContain('Informe um valor maior que zero');
  });

  it('erro do servidor aparece no campo; sem rede mostra mensagem simples', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    digitar(el, 'WhatsApp da associação', '11987654321');
    await estabilizar(fixture);
    digitar(el, 'Sua senha, para confirmar', 'senha da diretoria');
    submeter(el);
    backend
      .expectOne(`${ADMIN}/configuracao`)
      .flush({ codigo: 'VALIDACAO', detail: 'x', campos: { whatsappAssociacao: 'WhatsApp inválido.' } }, { status: 400, statusText: 'Bad Request' });
    await rodar(fixture);
    expect(texto(el)).toContain('WhatsApp inválido.');

    submeter(el);
    backend.expectOne(`${ADMIN}/configuracao`).error(new ProgressEvent('error'), { status: 0 } as never);
    await rodar(fixture);
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
  });

  it('F2-S8: mostra nome e cidade do Pix, manda no PUT e diz que o Pix com valor está ligado', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(
      backend,
      configuracao({
        chavePix: 'feira@associacao.org',
        pixComValor: { ativo: false, tipoChave: 'EMAIL', chaveNoCodigo: 'feira@associacao.org', pendencias: ['SEM_NOME', 'SEM_CIDADE'] },
      }),
    );
    expect(texto(el)).toContain('Pix com valor: Desligado: falta o nome do recebedor e falta a cidade.');
    digitar(el, 'Nome do recebedor (como no banco)', '  Associação   dos Feirantes ');
    digitar(el, 'Cidade do recebedor', ' São Paulo ');
    await estabilizar(fixture);
    digitar(el, 'Sua senha, para confirmar', 'senha da diretoria');
    submeter(el);
    const req = backend.expectOne(`${ADMIN}/configuracao`);
    expect(req.request.body).toEqual({
      toleranciaDias: 15,
      limiteReservasPendentes: 3,
      chavePix: 'feira@associacao.org',
      pixNomeRecebedor: 'Associação dos Feirantes',
      pixCidade: 'São Paulo',
      regraCobranca: 'MENSAL_POR_BOX',
      senhaAtual: 'senha da diretoria',
    });
    req.flush(
      configuracao({
        chavePix: 'feira@associacao.org',
        pixNomeRecebedor: 'Associação dos Feirantes',
        pixCidade: 'São Paulo',
        pixComValor: { ativo: true, tipoChave: 'EMAIL', chaveNoCodigo: 'feira@associacao.org', pendencias: [] },
      }),
    );
    await rodar(fixture);
    expect(campoPorRotulo(el, 'Nome do recebedor (como no banco)').value).toBe('Associação dos Feirantes');
    expect(campoPorRotulo(el, 'Cidade do recebedor').value).toBe('São Paulo');
    expect(texto(el)).toContain('Pix com valor: Ligado. A chave vai no código como e-mail: feira@associacao.org.');
  });

  it('F2-S8: recusa nome longo e cidade com símbolo sem chamar a API', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    digitar(el, 'Nome do recebedor (como no banco)', 'a'.repeat(26));
    digitar(el, 'Cidade do recebedor', 'Brasília/DF');
    submeter(el);
    await rodar(fixture);
    backend.expectNone(`${ADMIN}/configuracao`);
    expect(texto(el)).toContain('O nome do recebedor pode ter até 25 caracteres.');
    expect(texto(el)).toContain('Use só letras, números, espaço, ponto ou hífen.');
  });
});

const lancamento = (extra: Record<string, unknown> = {}) => ({
  id: 1,
  associadoId: 7,
  associadoNome: 'Maria Feirante',
  tipo: 'MENSALIDADE',
  competencia: '2026-12',
  descricao: 'Mensalidade 12/2026',
  valor: 120,
  vencimento: '2026-12-10',
  estado: 'EM_ABERTO',
  vencido: false,
  criadoEm: '2026-12-01T12:00:00Z',
  ...extra,
});

const pagina = (content: unknown[]) => ({ content, page: 0, size: 20, totalElements: content.length });

describe('T-A9 cobranças (S6)', () => {
  async function abrir(backend: HttpTestingController, itens: unknown[] = [lancamento()], associadoId?: string) {
    const fixture = TestBed.createComponent(Cobrancas);
    if (associadoId) {
      fixture.componentRef.setInput('associadoId', associadoId);
    }
    await estabilizar(fixture);
    const req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    req.flush(pagina(itens));
    await rodar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('lista com selo de situação em texto: Em aberto, Vencido, Pago e Cancelado', async () => {
    const backend = preparar();
    const { el } = await abrir(backend, [
      lancamento({ id: 1 }),
      lancamento({ id: 2, vencido: true }),
      lancamento({ id: 3, estado: 'PAGO', pagoEm: '2026-12-09' }),
      lancamento({ id: 4, estado: 'CANCELADO' }),
    ]);
    const selos = Array.from(el.querySelectorAll('app-selo-lancamento')).map((s) => s.textContent?.trim());
    expect(selos).toEqual(['Em aberto', 'Vencido', 'Pago', 'Cancelado']);
    expect(texto(el)).toContain('R$ 120,00');
    expect(texto(el)).toContain('Vence em 10/12/2026');
  });

  it('tem o link Resumo do mês (F2-S7)', async () => {
    const backend = preparar();
    const { el } = await abrir(backend);
    expect(botaoPorTexto(el, 'Resumo do mês').getAttribute('href')).toBe('/diretoria/cobranca/resumo');
  });

  it('só lançamento em aberto tem Dar baixa e Cancelar; só o pago tem Estornar', async () => {
    const backend = preparar();
    const { el } = await abrir(backend, [lancamento({ id: 1 }), lancamento({ id: 3, estado: 'PAGO', pagoEm: '2026-12-09' })]);
    const botoes = Array.from(el.querySelectorAll('li')).map((li) =>
      Array.from(li.querySelectorAll('button')).map((b) => b.textContent?.replace(/\s+/g, ' ').trim().split(' ')[0]),
    );
    expect(botoes).toEqual([['Dar', 'Cancelar'], ['Estornar']]);
  });

  it('filtra por situação e por mês', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Vencidos').click();
    let req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    expect(req.request.params.get('estado')).toBe('VENCIDO');
    req.flush(pagina([]));
    await rodar(fixture);
    expect(texto(el)).toContain('Nenhum lançamento neste filtro');

    const mes = el.querySelector<HTMLInputElement>('#filtro-mes')!;
    mes.value = '2026-11';
    mes.dispatchEvent(new Event('change', { bubbles: true }));
    req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    expect(req.request.params.get('competencia')).toBe('2026-11');
    expect(req.request.params.get('estado')).toBe('VENCIDO');
    req.flush(pagina([]));
  });

  it('vindo da ficha, mostra só o associado e permite ver todos', async () => {
    const backend = preparar();
    const fixture = TestBed.createComponent(Cobrancas);
    fixture.componentRef.setInput('associadoId', '7');
    await estabilizar(fixture);
    const req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    expect(req.request.params.get('associadoId')).toBe('7');
    req.flush(pagina([lancamento()]));
    await rodar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Ver todos').click();
    const todos = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    expect(todos.request.params.has('associadoId')).toBe(false);
    todos.flush(pagina([]));
  });

  it('gerar mensalidades mostra a prévia e só gera depois de confirmar', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Gerar mensalidades').click();
    await estabilizar(fixture);
    const previa = backend.expectOne((r) => r.url === `${ADMIN}/mensalidades/previa`);
    // Cobrança pós-paga (PP-2): o diálogo abre no mês que já terminou e não oferece o mês que vem.
    expect(previa.request.params.get('competencia')).toBe(somarMeses(competenciaAtual(), -1));
    const opcoes = Array.from(el.querySelectorAll<HTMLOptionElement>('#mes-geracao option')).map((o) => o.value);
    expect(opcoes.length).toBe(13);
    expect(opcoes[0]).toBe(competenciaAtual());
    expect(opcoes).not.toContain(somarMeses(competenciaAtual(), 1));
    // UX-015: com a prévia carregando, o botão está desabilitado mas não diz "Gerando...".
    const botaoGerar = (): HTMLButtonElement =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('.dialogo button')).find((b) => b.textContent?.includes('Gerar'))!;
    expect(botaoGerar().disabled).toBe(true);
    expect(botaoGerar().textContent).not.toContain('Gerando');
    expect(botaoGerar().hasAttribute('aria-busy')).toBe(false);
    previa.flush({
      competencia: '2026-12',
      vencimento: '2027-01-10',
      associadosAbrangidos: 2,
      valorTotal: 300,
      jaGeradas: 1,
      ignoradasPorMotivo: [{ motivo: 'SUSPENSO', quantidade: 1 }],
      vencimentoJaPassou: false,
      mesAindaNaoTerminou: false,
    });
    await rodar(fixture);
    expect(botaoGerar().disabled).toBe(false);
    expect(texto(el)).toContain('Mensalidade 12/2026, vence em 10/01/2027.');
    expect(texto(el)).toContain('2 associados vão receber');
    expect(texto(el)).toContain('R$ 300,00');
    expect(texto(el)).toContain('1 suspensos: não recebem agora. Se algum usou a feira no mês, lance uma taxa.');
    expect(texto(el)).not.toContain('ainda não terminou');
    backend.expectNone(`${ADMIN}/mensalidades/geracao`);

    const confirmar = Array.from(el.querySelectorAll<HTMLButtonElement>('.dialogo button')).find((b) =>
      b.textContent?.includes('Gerar mensalidades'),
    )!;
    confirmar.click();
    confirmar.click();
    const geracao = backend.expectOne(`${ADMIN}/mensalidades/geracao`);
    expect(geracao.request.body.competencia).toMatch(/^\d{4}-\d{2}$/);
    geracao.flush({ criadas: 2, ignoradas: 2, ignoradasPorMotivo: [] });
    await rodar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`).flush(pagina([]));
    await rodar(fixture);
    expect(texto(el)).toContain('2 mensalidades criadas');
    expect(texto(el)).toContain('vence em 10/01/2027.');
  });

  it('cobrança pós-paga: gerar o mês atual avisa que ele ainda não terminou', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Gerar mensalidades').click();
    await estabilizar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/mensalidades/previa`).flush({
      competencia: '2026-12',
      vencimento: '2027-01-10',
      associadosAbrangidos: 1,
      valorTotal: 120,
      jaGeradas: 0,
      ignoradasPorMotivo: [],
      vencimentoJaPassou: false,
      mesAindaNaoTerminou: true,
    });
    await rodar(fixture);
    expect(texto(el)).toContain(
      'Dezembro ainda não terminou. Feira cancelada ou dia mudado depois de gerar não muda a mensalidade.',
    );
  });

  it('FI-S5: a prévia diz a regra e quem fica sem feira no mês; o lançamento mostra como a conta foi feita', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [
      lancamento({
        id: 1,
        itens: [{ descricao: 'Segundas · Local da feira (05, 12/04): 2 × R$ 32,50 = R$ 65,00', valor: 65 }],
      }),
      lancamento({ id: 2 }),
    ]);
    const detalhes = el.querySelectorAll('details');
    expect(detalhes.length).toBe(1);
    expect(detalhes[0].textContent).toContain('Como a conta foi feita');
    expect(detalhes[0].textContent).toContain('2 × R$ 32,50 = R$ 65,00');

    botaoPorTexto(el, 'Gerar mensalidades').click();
    await estabilizar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/mensalidades/previa`).flush({
      competencia: '2026-12',
      vencimento: '2026-12-10',
      associadosAbrangidos: 1,
      valorTotal: 65,
      jaGeradas: 0,
      regra: 'POR_DIA',
      ignoradasPorMotivo: [{ motivo: 'SEM_FEIRA_NO_MES', quantidade: 2 }],
    });
    await rodar(fixture);
    expect(texto(el)).toContain('Regra: por dia de feira.');
    expect(texto(el)).toContain('2 sem feira no mês: não recebem agora.');
  });

  it('S7: filtro "Pagamento informado" pede só os informados e mostra o selo com a data', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Pagamento informado').click();
    const req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`);
    expect(req.request.params.get('pagamentoInformado')).toBe('true');
    req.flush(pagina([lancamento({ id: 9, pagamentoInformadoEm: '2026-12-10T15:00:00Z' })]));
    await rodar(fixture);
    expect(el.querySelectorAll('app-selo-informado').length).toBe(1);
    expect(texto(el)).toContain('Informado em');
    expect(botaoPorTexto(el, 'Pagamento informado').getAttribute('aria-pressed')).toBe('true');
  });

  it('S7: estorno avisa que pode tornar o associado inadimplente e ocultar a banca', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [lancamento({ id: 3, estado: 'PAGO', pagoEm: '2026-12-09' })]);
    botaoPorTexto(el, 'Estornar').click();
    await estabilizar(fixture);
    expect(texto(el.querySelector('.dialogo')!)).toContain('Estornar pode marcar o associado como inadimplente e ocultar a banca.');
  });

  it('S7: prévia de competência já vencida avisa que pode tornar associados inadimplentes', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Gerar mensalidades').click();
    await estabilizar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/mensalidades/previa`).flush({
      competencia: '2026-11',
      vencimento: '2026-11-10',
      associadosAbrangidos: 1,
      valorTotal: 120,
      jaGeradas: 0,
      ignoradasPorMotivo: [],
      vencimentoJaPassou: true,
    });
    await rodar(fixture);
    expect(texto(el)).toContain('Esta competência já venceu. Os lançamentos nascem vencidos e podem tornar associados inadimplentes agora.');
  });

  it('configuração incompleta aparece como mensagem no diálogo, sem gerar', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Gerar mensalidades').click();
    await estabilizar(fixture);
    backend
      .expectOne((r) => r.url === `${ADMIN}/mensalidades/previa`)
      .flush(
        { codigo: 'CONFIGURACAO_INCOMPLETA', detail: 'Falta configurar o valor padrão e o dia do vencimento.' },
        { status: 422, statusText: 'Unprocessable' },
      );
    await rodar(fixture);
    expect(texto(el)).toContain('Falta configurar o valor padrão e o dia do vencimento.');
  });

  it('dar baixa envia data, forma e observação, uma vez só', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Dar baixa').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Maria Feirante: Mensalidade 12/2026, R$ 120,00');
    const data = el.querySelector<HTMLInputElement>('#baixa-data')!;
    data.value = '2026-12-09';
    data.dispatchEvent(new Event('change', { bubbles: true }));
    const forma = el.querySelector<HTMLSelectElement>('#baixa-forma')!;
    forma.value = 'DINHEIRO';
    forma.dispatchEvent(new Event('change', { bubbles: true }));
    digitar(el, 'Observação (opcional)', 'Pago na feira');
    const confirmar = botaoPorTexto(el.querySelector('.dialogo')!, 'Confirmar baixa');
    confirmar.click();
    confirmar.click();
    const req = backend.expectOne(`${ADMIN}/lancamentos/1/baixa`);
    expect(req.request.body).toEqual({ dataPagamento: '2026-12-09', forma: 'DINHEIRO', observacao: 'Pago na feira' });
    req.flush(lancamento({ estado: 'PAGO', pagoEm: '2026-12-09' }));
    await rodar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`).flush(pagina([lancamento({ estado: 'PAGO', pagoEm: '2026-12-09' })]));
    await rodar(fixture);
    expect(texto(el)).toContain('Baixa registrada.');
    expect(el.querySelector('.dialogo')).toBeNull();
  });

  it('lançamento já pago por outra pessoa mostra o erro do servidor no diálogo', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Dar baixa').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('.dialogo')!, 'Confirmar baixa').click();
    backend
      .expectOne(`${ADMIN}/lancamentos/1/baixa`)
      .flush({ codigo: 'LANCAMENTO_JA_PAGO', detail: 'Este lançamento já foi pago.' }, { status: 409, statusText: 'Conflict' });
    await rodar(fixture);
    expect(texto(el)).toContain('Este lançamento já foi pago.');
    expect(el.querySelector('.dialogo')).not.toBeNull();
  });

  it('data de pagamento no futuro é recusada na tela', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Dar baixa').click();
    await estabilizar(fixture);
    const data = el.querySelector<HTMLInputElement>('#baixa-data')!;
    data.value = '2099-01-01';
    data.dispatchEvent(new Event('change', { bubbles: true }));
    botaoPorTexto(el.querySelector('.dialogo')!, 'Confirmar baixa').click();
    await estabilizar(fixture);
    backend.expectNone(`${ADMIN}/lancamentos/1/baixa`);
    expect(texto(el)).toContain('não pode ser no futuro');
  });

  it('estornar e cancelar pedem confirmação com associado e valor, e chamam a API', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend, [
      lancamento({ id: 3, estado: 'PAGO', pagoEm: '2026-12-09' }),
      lancamento({ id: 4 }),
    ]);
    botaoPorTexto(el, 'Estornar').click();
    await estabilizar(fixture);
    expect(texto(el.querySelector('.dialogo')!)).toContain('Maria Feirante');
    expect(texto(el.querySelector('.dialogo')!)).toContain('R$ 120,00');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Estornar baixa').click();
    const estorno = backend.expectOne(`${ADMIN}/lancamentos/3/estorno`);
    expect(estorno.request.body).toEqual({});
    estorno.flush(lancamento({ id: 3 }));
    await rodar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`).flush(pagina([lancamento({ id: 3 }), lancamento({ id: 4 })]));
    await rodar(fixture);

    const cancelar = Array.from(el.querySelectorAll<HTMLButtonElement>('li button')).filter((b) => b.textContent?.includes('Cancelar'))[1];
    cancelar.click();
    await estabilizar(fixture);
    digitar(el, 'Motivo (opcional)', 'Lançado por engano');
    botaoPorTexto(el.querySelector('.dialogo')!, 'Cancelar lançamento').click();
    const cancel = backend.expectOne(`${ADMIN}/lancamentos/4/cancelamento`);
    expect(cancel.request.body).toEqual({ motivo: 'Lançado por engano' });
    cancel.flush(lancamento({ id: 4, estado: 'CANCELADO' }));
    await rodar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`).flush(pagina([]));
  });

  it('nova taxa valida os campos e envia o valor em reais', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Nova taxa').click();
    await estabilizar(fixture);
    backend
      .expectOne((r) => r.url === `${ADMIN}/associados`)
      .flush({ content: [{ id: 7, nome: 'Maria Feirante' }], page: 0, size: 50, totalElements: 1 });
    await rodar(fixture);
    botaoPorTexto(el.querySelector('.dialogo')!, 'Lançar taxa').click();
    await estabilizar(fixture);
    backend.expectNone(`${ADMIN}/lancamentos`);
    expect(texto(el)).toContain('Escolha o associado.');
    expect(texto(el)).toContain('Informe a descrição.');

    const select = el.querySelector<HTMLSelectElement>('#taxa-associado')!;
    select.value = '7';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    digitar(el, 'Descrição', 'Taxa de limpeza');
    digitar(el, 'Valor (R$)', '35,50');
    const venc = el.querySelector<HTMLInputElement>('#taxa-vencimento')!;
    venc.value = '2026-12-20';
    venc.dispatchEvent(new Event('change', { bubbles: true }));
    botaoPorTexto(el.querySelector('.dialogo')!, 'Lançar taxa').click();
    const req = backend.expectOne((r) => r.url === `${ADMIN}/lancamentos` && r.method === 'POST');
    expect(req.request.body).toEqual({ associadoId: 7, descricao: 'Taxa de limpeza', valor: 35.5, vencimento: '2026-12-20' });
    req.flush(lancamento({ id: 9, tipo: 'TAXA' }));
    await rodar(fixture);
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos` && r.method === 'GET').flush(pagina([]));
  });

  it('UX-018: com muitos associados, o campo de busca filtra os nomes e mantém o escolhido', async () => {
    const backend = preparar();
    const { fixture, el } = await abrir(backend);
    botaoPorTexto(el, 'Nova taxa').click();
    await estabilizar(fixture);
    const nomes = ['José Ângelo', 'Maria Souza', ...Array.from({ length: 18 }, (_, i) => `Feirante ${i + 1}`)];
    backend
      .expectOne((r) => r.url === `${ADMIN}/associados`)
      .flush({
        content: nomes.map((nome, i) => ({ id: i + 1, nome })),
        page: 0,
        size: 50,
        totalElements: nomes.length,
      });
    await rodar(fixture);
    const opcoes = () => Array.from(el.querySelectorAll<HTMLOptionElement>('#taxa-associado option')).map((o) => o.textContent?.trim());
    expect(opcoes().length).toBe(21);
    digitar(el, 'Procurar pelo nome', 'jose');
    await rodar(fixture);
    expect(opcoes()).toEqual(['Escolha o associado', 'José Ângelo']);
    expect(texto(el)).toContain('1 de 20 nomes');

    const select = el.querySelector<HTMLSelectElement>('#taxa-associado')!;
    select.value = '1';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    digitar(el, 'Procurar pelo nome', 'maria');
    await rodar(fixture);
    expect(opcoes()).toEqual(['Escolha o associado', 'José Ângelo', 'Maria Souza']);
    digitar(el, 'Procurar pelo nome', 'zzz');
    await rodar(fixture);
    expect(texto(el)).toContain('Nenhum nome encontrado.');
  });

  it('sem rede: a lista mostra a mensagem e tenta de novo', async () => {
    const backend = preparar();
    const fixture = TestBed.createComponent(Cobrancas);
    await estabilizar(fixture);
    backend
      .expectOne((r) => r.url === `${ADMIN}/lancamentos`)
      .error(new ProgressEvent('error'), { status: 0 } as never);
    await rodar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    botaoPorTexto(el, 'Tentar de novo').click();
    backend.expectOne((r) => r.url === `${ADMIN}/lancamentos`).flush(pagina([]));
  });

  describe('comprovante (F2-S4)', () => {
    it('selo "Com comprovante" e o print ampliado no diálogo de baixa', async () => {
      const backend = preparar();
      const { fixture, el } = await abrir(backend, [
        lancamento({ id: 1, comprovanteId: 'c1', pagamentoInformadoEm: '2026-12-10T12:00:00Z' }),
        lancamento({ id: 2 }),
      ]);
      const selos = el.querySelectorAll('app-selo-comprovante');
      expect(selos.length).toBe(1);
      expect(selos[0].textContent).toContain('Com comprovante');
      expect(texto(el)).not.toContain('Ver comprovante');

      botaoPorTexto(el, 'Dar baixa').click();
      await rodar(fixture);
      const dialogo = el.querySelector<HTMLElement>('.dialogo')!;
      expect(texto(dialogo)).toContain('Carregando o comprovante...');
      backend.expectOne(`${ADMIN}/lancamentos/1/comprovante`).flush(new Blob(['print'], { type: 'image/jpeg' }));
      // O FileReader do jsdom termina num tempo que varia com a carga da máquina:
      // espera a imagem aparecer (até ~2 s) em vez de contar rodadas fixas.
      let img: HTMLImageElement | null = null;
      for (let i = 0; i < 40 && !img; i++) {
        await rodar(fixture);
        img = dialogo.querySelector<HTMLImageElement>('img[alt="Comprovante do pagamento"]');
        if (!img) await new Promise((r) => setTimeout(r, 50));
      }
      expect(img).not.toBeNull();
      expect(img!.src).toMatch(/^data:image\/jpeg;base64,/);
    });

    it('baixa sem comprovante não busca imagem', async () => {
      const backend = preparar();
      const { fixture, el } = await abrir(backend);
      botaoPorTexto(el, 'Dar baixa').click();
      await rodar(fixture);
      expect(el.querySelector('app-comprovante-da-diretoria')).toBeNull();
      backend.expectNone(`${ADMIN}/lancamentos/1/comprovante`);
    });

    it('pago e cancelado com comprovante: "Ver comprovante" abre e fecha o print no cartão', async () => {
      const backend = preparar();
      const { fixture, el } = await abrir(backend, [
        lancamento({ id: 3, estado: 'PAGO', pagoEm: '2026-12-09', comprovanteId: 'c3' }),
        lancamento({ id: 4, estado: 'CANCELADO', comprovanteId: 'c4' }),
        lancamento({ id: 5, estado: 'PAGO', pagoEm: '2026-12-09' }),
      ]);
      const itens = el.querySelectorAll('li');
      expect(texto(itens[0] as HTMLElement)).toContain('Ver comprovante');
      expect(texto(itens[1] as HTMLElement)).toContain('Ver comprovante');
      expect(texto(itens[2] as HTMLElement)).not.toContain('Ver comprovante');

      const ver = botaoPorTexto(itens[0] as HTMLElement, 'Ver comprovante');
      expect(ver.hasAttribute('aria-expanded')).toBe(false);
      ver.click();
      await rodar(fixture);
      backend.expectOne(`${ADMIN}/lancamentos/3/comprovante`).error(new ProgressEvent('error'), {
        status: 404,
        statusText: 'Not Found',
      } as never);
      await rodar(fixture);
      expect(texto(itens[0] as HTMLElement)).toContain('O comprovante não está mais disponível.');
      botaoPorTexto(itens[0] as HTMLElement, 'Fechar comprovante').click();
      await rodar(fixture);
      expect(el.querySelector('app-comprovante-da-diretoria')).toBeNull();
    });
  });
});
