import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { estabilizar } from '../testing/ajudas';
import { FluxoAssociado } from './features/admin/associados/fluxo-associado';
import { ListaAssociados } from './features/admin/associados/lista-associados';
import { NovoAssociado } from './features/admin/associados/novo-associado';
import { DetalheAssociado } from './features/admin/associados/detalhe-associado';
import { DiasNaFeira } from './features/admin/associados/dias-na-feira';
import { PinGerado } from './features/admin/associados/pin-gerado';
import { Contas } from './features/admin/contas/contas';
import { FluxoContas } from './features/admin/contas/fluxo-contas';
import { NovaConta } from './features/admin/contas/nova-conta';
import { SenhaGerada } from './features/admin/contas/senha-gerada';
import { TrocarSenha } from './features/admin/minha-conta/trocar-senha';
import { SessaoService } from './core/auth/sessao.service';
import { SetoresEBoxes } from './features/admin/estrutura/setores-e-boxes';
import { DiasDeFeira } from './features/admin/feira/dias-de-feira';
import { Lugares } from './features/admin/feira/lugares';
import { EntrarDiretoria } from './features/admin/entrar/entrar-diretoria';
import { Carteirinha } from './features/feirante/carteirinha/carteirinha';
import { EntrarFeirante } from './features/feirante/entrar/entrar-feirante';
import { TrocarPin } from './features/feirante/trocar-pin/trocar-pin';
import { Categorias } from './features/admin/categorias/categorias';
import { Cobrancas } from './features/admin/cobranca/cobrancas';
import { ConfiguracaoCobrancaTela } from './features/admin/cobranca/configuracao-cobranca';
import { FeiranteLayout } from './features/feirante/feirante-layout';
import { MinhaBanca } from './features/feirante/banca/minha-banca';
import { CartazFeirante } from './features/feirante/banca/cartaz-feirante';
import { CartazesDiretoria } from './features/admin/cartazes/cartazes-diretoria';
import { MeusProdutos } from './features/feirante/produtos/meus-produtos';
import { Produto } from './features/feirante/produtos/produto';
import { BancaPublica } from './features/vitrine/banca-publica';
import { Vitrine } from './features/vitrine/vitrine';
import { AcompanharReserva } from './features/vitrine/acompanhar-reserva';
import { MinhasReservas } from './features/vitrine/minhas-reservas';
import { daReservaCriada, gravarNoHistorico } from './core/historico/historico-do-cliente';
import { Reservar } from './features/vitrine/reservar';
import { Reserva } from './features/feirante/reservas/reserva';
import { Reservas } from './features/feirante/reservas/reservas';
import { Mensalidades } from './features/feirante/mensalidades/mensalidades';
import { FaixaCobranca } from './features/feirante/mensalidades/faixa-cobranca';
import { CobrancaFeirante } from './features/feirante/mensalidades/cobranca-feirante';
import { ComunicadosDiretoria } from './features/admin/comunicados/comunicados-diretoria';
import { PainelDeLeitura } from './features/admin/comunicados/painel-de-leitura';
import { Comunicados } from './features/feirante/comunicados/comunicados';
import { ComunicadosFeirante } from './features/feirante/comunicados/comunicados-feirante';
import { FaixaComunicados } from './features/feirante/comunicados/faixa-comunicados';
import { Pendencias } from './features/feirante/pendencias/pendencias';
import { FaixaConexao } from './shared/ui/faixa-conexao';
import { FaixaPwa } from './shared/ui/faixa-pwa';
import { PwaService } from './core/pwa/pwa.service';
import { FilaDeEnvio } from './core/offline/fila-de-envio';
import { botaoPorTexto } from '../testing/ajudas';
import { ComunicadoDoFeirante } from './core/http/api.service';

/**
 * INV-6 e INV-9 (docs/ux-tokens.md, seção 9): auditoria automática de acessibilidade (axe) nas
 * telas da fatia, sem violações críticas. O contraste é conferido nos tokens (tokens-ux.spec.ts),
 * porque o jsdom não calcula cores renderizadas.
 */
async function auditar(
  componente: Type<unknown>,
  antes?: (b: HttpTestingController) => void,
  entradas: Record<string, unknown> = {},
  depois?: (el: HTMLElement, f: { detectChanges(): void; whenStable(): Promise<unknown> }) => Promise<void> | void,
  semear?: () => void,
) {
  localStorage.clear();
  semear?.();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fluxo = TestBed.inject(FluxoAssociado);
  fluxo.pinGerado.set({ nome: 'Maria', pin: '483915', contexto: 'cadastro' });
  const fixture = TestBed.createComponent(componente);
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  document.documentElement.lang = 'pt-BR';
  document.body.appendChild(fixture.nativeElement);
  await estabilizar(fixture);
  antes?.(TestBed.inject(HttpTestingController));
  await estabilizar(fixture);
  await new Promise((r) => setTimeout(r));
  await estabilizar(fixture);
  if (depois) {
    await depois(fixture.nativeElement as HTMLElement, fixture);
    await estabilizar(fixture);
  }
  const resultado = await axe.run(fixture.nativeElement as HTMLElement, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  fixture.nativeElement.remove();
  return resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html).join(' | ')}`);
}

const painelLeitura = (extra: Record<string, unknown> = {}) => ({
  comunicadoId: 7,
  titulo: 'Reunião de sexta',
  situacao: 'VIGENTE',
  lidos: 1,
  total: 3,
  naoLeram: [
    { associadoId: 2, nome: 'Ana Souza', telefone: '+5561987654321' },
    { associadoId: 3, nome: 'Bia Rocha', telefone: '+5561912345678' },
  ],
  ...extra,
});

const associado = {
  id: 1,
  nome: 'Ana',
  telefone: '+5511987654321',
  status: 'ativo',
  criadoEm: new Date().toISOString(),
  valorEmAberto: 240,
  valorVencido: 120,
  emAtraso: true,
};

describe('acessibilidade (axe)', () => {
  it('T-F1 login do feirante', async () => expect(await auditar(EntrarFeirante)).toEqual([]));
  it('T-F2 trocar PIN', async () => expect(await auditar(TrocarPin)).toEqual([]));
  it('T-F3 carteirinha', async () =>
    expect(
      await auditar(Carteirinha, (b) =>
        b.expectOne('/api/v1/feirante/carteirinha').flush({
          nome: 'Maria Feirante',
          telefone: '+5511987654321',
          status: 'ativo',
          boxes: [{ numero: '12', setor: 'Hortifrúti' }],
          atualizadoEm: new Date().toISOString(),
        }),
      ),
    ).toEqual([]));
  describe('S9: pendências e faixa de conexão', () => {
    const acaoFalhou = {
      id: 1, tipo: 'reserva', metodo: 'POST', rota: '/y', reservaId: 9, acaoReserva: 'confirmacao',
      estado: 'falhou', tentativas: 1, proximaTentativa: 0, ultimoErro: 'Esta reserva expirou.', associadoId: 7,
    } as const;
    const acaoPendente = {
      id: 2, tipo: 'disponibilidade', metodo: 'PUT', rota: '/x', corpo: { disponivel: false }, produtoId: 5,
      estado: 'pendente', tentativas: 0, proximaTentativa: Date.now() + 90_000, associadoId: 7,
    } as const;
    it('T-F11 pendências vazia', async () => expect(await auditar(Pendencias)).toEqual([]));
    it('T-F11 pendências com falha e pendente', async () =>
      expect(
        await auditar(Pendencias, () => TestBed.inject(FilaDeEnvio).acoes.set([acaoFalhou, acaoPendente])),
      ).toEqual([]));
    it('T-F11 pendências com o diálogo de descarte aberto', async () =>
      expect(
        await auditar(Pendencias, () => TestBed.inject(FilaDeEnvio).acoes.set([acaoFalhou]), {}, (el) => {
          Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Descartar'))!.click();
        }),
      ).toEqual([]));
    it('avisos do PWA: versão nova e convite de instalação', async () =>
      expect(
        await auditar(FaixaPwa, () => {
          const pwa = TestBed.inject(PwaService);
          pwa.versaoNova.set(true);
          pwa.podeInstalar.set(true);
        }),
      ).toEqual([]));
    it('faixa de conexão com falha', async () =>
      expect(
        await auditar(FaixaConexao, () => TestBed.inject(FilaDeEnvio).acoes.set([acaoFalhou]), { comPendencias: true }),
      ).toEqual([]));
  });
  it('T-A1 login da Diretoria', async () => expect(await auditar(EntrarDiretoria)).toEqual([]));
  it('T-A2 lista de associados', async () =>
    expect(
      await auditar(ListaAssociados, (b) =>
        b.expectOne('/api/v1/admin/associados?page=0&size=20').flush({
          content: [associado, { ...associado, id: 2, nome: 'Zeca', status: 'suspenso' }],
          page: 0,
          size: 20,
          totalElements: 2,
        }),
      ),
    ).toEqual([]));
  it('T-A3 novo associado', async () => expect(await auditar(NovoAssociado)).toEqual([]));
  it('tela de PIN gerado', async () => expect(await auditar(PinGerado)).toEqual([]));
  it('T-A11 minha conta com troca pendente (F2-S1)', async () =>
    expect(
      await auditar(TrocarSenha, () =>
        TestBed.inject(SessaoService).entrar({
          accessToken: 't',
          expiraEm: new Date(Date.now() + 1e7).toISOString(),
          perfil: 'DIRETORIA',
          deveTrocarPin: true,
        }),
      ),
    ).toEqual([]));
  it('T-A12 contas da Diretoria (F2-S1)', async () =>
    expect(
      await auditar(Contas, (b) =>
        b.expectOne('/api/v1/admin/contas').flush([
          { id: 1, nome: 'Ana', email: 'ana@associacao.org', ativa: true, deveTrocarSenha: false, criadaEm: associado.criadoEm, voce: true },
          { id: 2, nome: 'Bruna', email: 'bruna@associacao.org', ativa: true, deveTrocarSenha: true, criadaEm: associado.criadoEm, voce: false },
          { id: 3, nome: 'Caio', email: 'caio@associacao.org', ativa: false, deveTrocarSenha: false, criadaEm: associado.criadoEm, voce: false },
        ]),
      ),
    ).toEqual([]));
  it('T-A12 contas com o diálogo de desativação aberto (F2-S1)', async () =>
    expect(
      await auditar(
        Contas,
        (b) =>
          b.expectOne('/api/v1/admin/contas').flush([
            { id: 1, nome: 'Ana', email: 'ana@associacao.org', ativa: true, deveTrocarSenha: false, criadaEm: associado.criadoEm, voce: true },
            { id: 2, nome: 'Bruna', email: 'bruna@associacao.org', ativa: true, deveTrocarSenha: false, criadaEm: associado.criadoEm, voce: false },
          ]),
        {},
        (el) => botaoPorTexto(el, 'Desativar').click(),
      ),
    ).toEqual([]));
  it('T-A12 nova conta, com a senha digitada (F2-S1)', async () =>
    expect(await auditar(NovaConta, undefined, {}, (el) => botaoPorTexto(el, 'Digitar senha').click())).toEqual([]));
  it('T-A13 senha gerada (F2-S1)', async () =>
    expect(
      await auditar(SenhaGerada, () =>
        TestBed.inject(FluxoContas).senhaGerada.set({
          nome: 'Bruna',
          email: 'bruna@associacao.org',
          senha: 'abcd-efgh-jkmn',
          contexto: 'cadastro',
        }),
      ),
    ).toEqual([]));
  it('T-A4 ficha do associado (S2)', async () =>
    expect(
      await auditar(DetalheAssociado, (b) => {
        b.expectOne('/api/v1/admin/associados/1').flush({
          ...associado,
          status: 'suspenso',
          atualizadoEm: associado.criadoEm,
          boxes: [{ id: 3, numero: '12', setor: 'Hortifrúti', desde: '2026-12-01' }],
        });
        b.expectOne('/api/v1/admin/associados/1/historico-status').flush([
          { id: 1, statusAnterior: 'ativo', statusNovo: 'suspenso', origem: 'DIRETORIA', autorId: 1, criadoEm: associado.criadoEm },
        ]);
        b.expectOne('/api/v1/admin/boxes?livres=true').flush([{ id: 4, numero: '13', setorId: 1, setor: 'Hortifrúti' }]);
      }, { id: '1' }),
    ).toEqual([]));
  it('FI-S3 dias na feira, na ficha do associado', async () =>
    expect(
      await auditar(DiasNaFeira, (b) => {
        b.expectOne('/api/v1/admin/associados/1/participacoes').flush([
          { id: 2, diaSemana: 1, inicio: '2020-01-06', fim: '2020-06-29', diaAtivo: true, localId: 1, local: 'Samambaia' },
          { id: 5, diaSemana: 4, inicio: '2026-12-01', diaAtivo: true, localId: 1, local: 'Samambaia' },
        ]);
        b.expectOne('/api/v1/admin/associados/1/ausencias').flush([{ id: 9, data: '2099-04-23', diaSemana: 4 }]);
        b.expectOne('/api/v1/admin/feira/dias').flush([
          { diaSemana: 1, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 1 },
          { diaSemana: 4, abertura: '07:00', fechamento: '13:00', ativo: true, localId: 1 },
        ]);
        b.expectOne('/api/v1/admin/lugares').flush([{ id: 1, nome: 'Samambaia', ativo: true }]);
      }, { associadoId: 1 }),
    ).toEqual([]));
  it('T-A5 setores e boxes (S2)', async () =>
    expect(
      await auditar(SetoresEBoxes, (b) => {
        const local = { localId: 1, local: 'Samambaia' };
        b.expectOne('/api/v1/admin/setores').flush([{ id: 1, nome: 'Hortifrúti', ordem: 0, ...local }]);
        b.expectOne('/api/v1/admin/boxes').flush([
          { id: 3, numero: '12', setorId: 1, setor: 'Hortifrúti', ...local, titular: { id: 1, nome: 'Ana' } },
          { id: 4, numero: '13', setorId: 1, setor: 'Hortifrúti', ...local },
        ]);
        b.expectOne('/api/v1/admin/lugares').flush([
          { id: 1, nome: 'Samambaia', ativo: true },
          { id: 2, nome: 'Estádio', ativo: true },
        ]);
      }),
    ).toEqual([]));
  it('T-A6 dias de feira (S2)', async () =>
    expect(
      await auditar(DiasDeFeira, (b) => {
        b.expectOne('/api/v1/admin/feira/dias').flush([{ diaSemana: 6, abertura: '06:00', fechamento: '13:00', ativo: true, localId: 1 }]);
        b.expectOne('/api/v1/admin/lugares').flush([{ id: 1, nome: 'Praça do Riacho Fundo', ativo: true }]);
      }),
    ).toEqual([]));
  it('FI-S1 lugares e mudanças por data', async () =>
    expect(
      await auditar(Lugares, (b) => {
        b.expectOne('/api/v1/admin/lugares').flush([
          { id: 1, nome: 'Praça do Riacho Fundo', endereco: 'QN 7', ativo: true },
          { id: 2, nome: 'Lugar antigo', ativo: false },
        ]);
        b.expectOne('/api/v1/admin/feira/excecoes').flush([
          { id: 9, data: '2027-04-21', diaSemana: 3, tipo: 'CANCELADA' },
          { id: 10, data: '2027-04-22', diaSemana: 4, tipo: 'OUTRO_LOCAL', localId: 1, localNome: 'Praça do Riacho Fundo' },
        ]);
      }),
    ).toEqual([]));
  it('T-A7 categorias (S3)', async () =>
    expect(
      await auditar(Categorias, (b) =>
        b.expectOne('/api/v1/admin/categorias').flush([{ id: 1, nome: 'Hortifrúti', ordem: 0, ativa: true, produtosAtivos: 2 }]),
      ),
    ).toEqual([]));
  it('T-A8 configuração de cobrança (S6)', async () =>
    expect(
      await auditar(ConfiguracaoCobrancaTela, (b) =>
        b.expectOne('/api/v1/admin/configuracao').flush({
          valorPadraoBox: 120,
          diaVencimento: 10,
          toleranciaDias: 15,
          chavePix: 'associacao@exemplo.org',
          limiteReservasPendentes: 3,
        }),
      ),
    ).toEqual([]));
  it('T-A9 cobranças (S6)', async () =>
    expect(
      await auditar(Cobrancas, (b) =>
        b.expectOne('/api/v1/admin/lancamentos?page=0&size=20').flush({
          content: [
            { id: 1, associadoId: 1, associadoNome: 'Ana', tipo: 'MENSALIDADE', competencia: '2026-12', descricao: 'Mensalidade 12/2026', valor: 120, vencimento: '2026-12-10', estado: 'EM_ABERTO', vencido: true, criadoEm: new Date().toISOString() },
            { id: 2, associadoId: 1, associadoNome: 'Ana', tipo: 'TAXA', descricao: 'Taxa de limpeza', valor: 35, vencimento: '2026-12-20', estado: 'PAGO', vencido: false, pagoEm: '2026-12-11', forma: 'PIX', criadoEm: new Date().toISOString(), comprovanteId: 'c2' },
          ],
          page: 0,
          size: 20,
          totalElements: 2,
        }),
      ),
    ).toEqual([]));
  it('T-F9 mensalidades (S7)', async () =>
    expect(
      await auditar(Mensalidades, (b) => {
        b.expectOne('/api/v1/feirante/situacao').flush({
          status: 'inadimplente',
          inadimplenteDesde: '2026-12-01',
          diasToleranciaRestantes: 5,
          visivelNaVitrine: true,
          totalEmAberto: 120,
          totalVencido: 120,
        });
        b.expectOne('/api/v1/feirante/lancamentos').flush([
          { id: 1, tipo: 'MENSALIDADE', competencia: '2026-11', descricao: 'Mensalidade 11/2026', valor: 120, vencimento: '2026-12-01', estado: 'EM_ABERTO', vencido: true, pagamentoInformadoEm: '2026-12-10T12:00:00Z', mensagemSugerida: 'Olá!', comprovanteId: 'c1' },
          { id: 2, tipo: 'MENSALIDADE', competencia: '2026-10', descricao: 'Mensalidade 10/2026', valor: 120, vencimento: '2026-11-01', estado: 'PAGO', vencido: false, pagoEm: '2026-11-02' },
        ]);
        b.expectOne('/api/v1/feirante/pagamento').flush({ chavePix: 'associacao@pix.org', whatsappAssociacao: '+5511911112222' });
      }),
    ).toEqual([]));
  it('faixa de cobrança (S7)', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    TestBed.inject(CobrancaFeirante).situacao.set({ status: 'inadimplente', diasToleranciaRestantes: 3, visivelNaVitrine: true, totalEmAberto: 120, totalVencido: 120 });
    const fixture = TestBed.createComponent(FaixaCobranca);
    document.documentElement.lang = 'pt-BR';
    document.body.appendChild(fixture.nativeElement);
    await estabilizar(fixture);
    const r = await axe.run(fixture.nativeElement as HTMLElement, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    fixture.nativeElement.remove();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
  it('T-C1 vitrine (S3)', async () =>
    expect(
      await auditar(Vitrine, (b) => {
        b.expectOne('/api/v1/public/feira').flush({
          dias: [{ diaSemana: 6, abertura: '06:00', fechamento: '12:00' }],
          proximaFeira: { data: '2026-12-12', diaSemana: 6, abertura: '06:00', fechamento: '12:00' },
        });
        b.expectOne('/api/v1/public/categorias').flush([{ id: 1, nome: 'Hortifrúti' }]);
        b.expectOne('/api/v1/public/bancas?page=0&size=20').flush({
          content: [{ id: 5, nome: 'Banca da Maria', boxes: [{ numero: '12', setor: 'Hortifrúti' }] }],
          page: 0,
          size: 20,
          totalElements: 1,
        });
      }),
    ).toEqual([]));
  it('T-C1 vitrine com busca (S3)', async () =>
    expect(
      await auditar(
        Vitrine,
        (b) => {
          b.expectOne('/api/v1/public/feira').flush({ dias: [] });
          b.expectOne('/api/v1/public/categorias').flush([{ id: 1, nome: 'Hortifrúti' }]);
          b.expectOne('/api/v1/public/bancas?page=0&size=20&q=tomate').flush({ content: [], page: 0, size: 20, totalElements: 0 });
          b.expectOne('/api/v1/public/produtos?page=0&size=20&q=tomate').flush({
            content: [{ id: 9, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true, banca: { id: 5, nome: 'Banca da Maria' } }],
            page: 0,
            size: 20,
            totalElements: 1,
          });
        },
        { q: 'tomate' },
      ),
    ).toEqual([]));
  it('T-C2 página da banca (S3)', async () =>
    expect(
      await auditar(
        BancaPublica,
        (b) =>
          b.expectOne('/api/v1/public/bancas/5').flush({
            id: 5,
            nome: 'Banca da Maria',
            descricao: 'Verduras',
            whatsappComercial: '+5511988887777',
            boxes: [{ numero: '12', setor: 'Hortifrúti' }],
            produtos: [
              { id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
              { id: 2, nome: 'Couve', categoria: 'Hortifrúti', disponivel: false },
            ],
          }),
        { id: '5' },
      ),
    ).toEqual([]));
  it('T-C2 página da banca com fotos (F2-S3)', async () =>
    expect(
      await auditar(
        BancaPublica,
        (b) =>
          b.expectOne('/api/v1/public/bancas/5').flush({
            id: 5,
            nome: 'Banca da Maria',
            boxes: [],
            fotoId: 'b-1',
            produtos: [
              { id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true, fotoId: 'p-1' },
              { id: 2, nome: 'Couve', categoria: 'Hortifrúti', disponivel: false },
            ],
          }),
        { id: '5' },
      ),
    ).toEqual([]));
  it('T-F4 minha banca com foto (F2-S3)', async () =>
    expect(
      await auditar(
        MinhaBanca,
        (b) =>
          b.expectOne('/api/v1/feirante/banca').flush({
            id: 3,
            nome: 'Banca de Maria',
            visivelNaVitrine: true,
            primeiraAbertura: false,
            fotoId: 'f-1',
          }),
        {},
        async (_el, f) => {
          const backend = TestBed.inject(HttpTestingController);
          for (let i = 0; i < 20; i++) {
            const achados = backend.match('/api/v1/feirante/banca/foto');
            if (achados.length) {
              achados[0].flush(new Blob(['x'], { type: 'image/jpeg' }));
              break;
            }
            await new Promise((r) => setTimeout(r));
            f.detectChanges();
          }
          await new Promise((r) => setTimeout(r, 20));
          f.detectChanges();
          await f.whenStable();
        },
      ),
    ).toEqual([]));
  it('T-F4 minha banca (S3)', async () =>
    expect(
      await auditar(MinhaBanca, (b) =>
        b.expectOne('/api/v1/feirante/banca').flush({
          id: 3,
          nome: 'Banca de Maria',
          visivelNaVitrine: false,
          motivoOculta: 'SUSPENSO',
          primeiraAbertura: true,
        }),
      ),
    ).toEqual([]));
  it('T-F13 cartaz da banca (F2-S2)', async () =>
    expect(
      await auditar(CartazFeirante, (b) =>
        b.expectOne('/api/v1/feirante/banca/cartaz').flush({
          bancaId: 3,
          nome: 'Banca de Maria',
          boxes: [
            { numero: 'A-3', setor: 'Verduras', local: 'Estádio' },
            { numero: '12', setor: 'Setor B', local: 'Samambaia' },
          ],
          folhas: [
            { local: 'Estádio', dias: [{ diaSemana: 1 }], boxes: [{ numero: 'A-3', setor: 'Verduras', local: 'Estádio' }] },
            { local: 'Samambaia', dias: [{ diaSemana: 4 }], boxes: [{ numero: '12', setor: 'Setor B', local: 'Samambaia' }] },
          ],
          visivelNaVitrine: false,
        }),
      ),
    ).toEqual([]));
  it('T-A14 cartazes das bancas (F2-S2)', async () =>
    expect(
      await auditar(CartazesDiretoria, (b) =>
        b.expectOne('/api/v1/admin/cartazes').flush([
          {
            bancaId: 3,
            nome: 'Banca de Maria',
            boxes: [{ numero: 'A-3', setor: 'Verduras', local: 'Estádio' }],
            folhas: [
              { local: 'Estádio', dias: [{ diaSemana: 1 }], boxes: [{ numero: 'A-3', setor: 'Verduras', local: 'Estádio' }] },
              { local: 'Samambaia', dias: [{ diaSemana: 4 }], boxes: [] },
            ],
            visivelNaVitrine: true,
          },
          { bancaId: 4, nome: 'Banca do Beto', boxes: [], folhas: [{ dias: [], boxes: [] }], visivelNaVitrine: false },
        ]),
      ),
    ).toEqual([]));
  it('T-F5 meus produtos (S3)', async () =>
    expect(
      await auditar(MeusProdutos, (b) =>
        b.expectOne('/api/v1/feirante/produtos').flush([
          { id: 1, nome: 'Alface', categoriaId: 1, categoria: 'Hortifrúti', disponivel: true },
          { id: 2, nome: 'Couve', categoriaId: 1, categoria: 'Hortifrúti', precoInfo: 'R$ 3,00', disponivel: false },
        ]),
      ),
    ).toEqual([]));
  it('T-F6 produto (S3)', async () =>
    expect(
      await auditar(Produto, (b) => b.expectOne('/api/v1/public/categorias').flush([{ id: 1, nome: 'Hortifrúti' }])),
    ).toEqual([]));
  it('T-C3 reservar (S4)', async () =>
    expect(
      await auditar(
        Reservar,
        (b) => {
          b.expectOne('/api/v1/public/bancas/5').flush({
            id: 5,
            nome: 'Banca da Maria',
            boxes: [],
            aceitaReserva: true,
            produtos: [
              { id: 1, nome: 'Alface', categoria: 'Hortifrúti', disponivel: true },
              { id: 3, nome: 'Tomate', categoria: 'Hortifrúti', disponivel: true },
            ],
          });
          b.expectOne('/api/v1/public/feira').flush({ dias: [] });
        },
        { id: '5' },
      ),
    ).toEqual([]));
  it('T-C4 acompanhar a reserva (F2-S9)', async () =>
    expect(
      await auditar(
        AcompanharReserva,
        (b) =>
          b.expectOne('/api/v1/public/reservas/R7K2M9XP').flush({
            codigo: 'R7K2M9XP',
            estado: 'CONFIRMADA',
            banca: { id: 5, nome: 'Banca da Maria' },
            diaFeira: '2026-12-12',
            retiradaHorario: '09:30',
            itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
            disponivelAte: new Date(Date.now() + 86_400_000).toISOString(),
          }),
        { codigo: 'R7K2M9XP' },
      ),
    ).toEqual([]));
  it('Minhas reservas (histórico do cliente)', async () =>
    expect(
      await auditar(
        MinhasReservas,
        (b) => b.match(() => true).forEach((r) => r.error(new ProgressEvent('error'))),
        {},
        undefined,
        () => {
          for (const [codigo, estado] of [['R7K2M9XP', 'PENDENTE'], ['Q4W8E2RT', 'CONCLUIDA']] as const) {
            gravarNoHistorico({
              ...daReservaCriada(
                {
                  codigo,
                  estado,
                  diaFeira: '2027-01-10',
                  retiradaHorario: '19:30',
                  itens: [{ nome: 'Tomate', quantidade: '2 kg', subtotal: 16 }],
                  somaDosItens: 16,
                  local: { nome: 'Estacionamento de Samambaia' },
                  boxes: [{ numero: '12', setor: 'Hortifrúti' }],
                },
                { id: 5, nome: 'Banca da Maria' },
              ),
              pagamentoRecebido: estado === 'CONCLUIDA' || undefined,
            });
          }
        },
      ),
    ).toEqual([]));
  it('Minhas reservas com o diálogo de limpar aberto', async () =>
    expect(
      await auditar(
        MinhasReservas,
        (b) => b.match(() => true).forEach((r) => r.error(new ProgressEvent('error'))),
        {},
        (el) => botaoPorTexto(el, 'Limpar o histórico').click(),
        () =>
          gravarNoHistorico(
            daReservaCriada(
              { codigo: 'R7K2M9XP', estado: 'PENDENTE', diaFeira: '2027-01-10', retiradaHorario: '19:30', itens: [] },
              { id: 5, nome: 'Banca da Maria' },
            ),
          ),
      ),
    ).toEqual([]));
  it('Minhas reservas vazia', async () => expect(await auditar(MinhasReservas)).toEqual([]));
  it('T-C4 reserva não encontrada (F2-S9)', async () =>
    expect(
      await auditar(
        AcompanharReserva,
        (b) =>
          b
            .expectOne('/api/v1/public/reservas/ZZZZZZZZ')
            .flush({ codigo: 'RESERVA_NAO_ENCONTRADA' }, { status: 404, statusText: 'Not Found' }),
        { codigo: 'ZZZZZZZZ' },
      ),
    ).toEqual([]));
  it('T-F7 reservas (S4)', async () =>
    expect(
      await auditar(Reservas, (b) =>
        b.expectOne('/api/v1/feirante/reservas').flush([
          {
            id: 1,
            codigo: 'R7K2M9XP',
            estado: 'PENDENTE',
            diaFeira: '2026-12-12',
            retiradaHorario: '09:30',
            clienteNome: 'Joana',
            itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
            criadoEm: '2026-12-11T10:00:00Z',
            fechamentoEm: '2026-12-12T15:00:00Z',
          },
        ]),
      ),
    ).toEqual([]));
  it('T-F8 reserva (S4)', async () =>
    expect(
      await auditar(
        Reserva,
        (b) =>
          b.expectOne('/api/v1/feirante/reservas/1').flush({
            id: 1,
            codigo: 'R7K2M9XP',
            estado: 'PENDENTE',
            diaFeira: '2026-12-12',
            retiradaHorario: '09:30',
            clienteNome: 'Joana',
            clienteTelefone: '+5511977778888',
            itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
            criadoEm: '2026-12-11T10:00:00Z',
            fechamentoEm: '2026-12-12T15:00:00Z',
          }),
        { id: '1' },
      ),
    ).toEqual([]));
  it('navegação do feirante (S3)', async () => expect(await auditar(FeiranteLayout)).toEqual([]));
});

const comunicado = (id: number, extra: Partial<ComunicadoDoFeirante> = {}): ComunicadoDoFeirante => ({
  id,
  titulo: `Comunicado ${id}`,
  texto: 'Texto do comunicado.\nSegunda linha.',
  visibilidade: 'INTERNO',
  publicadoEm: '2026-12-10T15:00:00Z',
  validoAte: null,
  lido: false,
  ...extra,
});

const itemAdmin = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  titulo: `Comunicado ${id}`,
  texto: 'Texto do comunicado.',
  visibilidade: 'INTERNO',
  publicadoEm: '2026-12-10T15:00:00Z',
  validoAte: null,
  situacao: 'VIGENTE',
  leituras: 3,
  totalAssociados: 10,
  ...extra,
});

const paginaAdmin = (content: unknown[]) => ({ content, page: 0, size: 20, totalElements: content.length });

async function auditarFaixaDeComunicados(n: number): Promise<string[]> {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  TestBed.inject(ComunicadosFeirante).lista.set(Array.from({ length: n }, (_, i) => comunicado(i + 1)));
  const fixture = TestBed.createComponent(FaixaComunicados);
  document.documentElement.lang = 'pt-BR';
  document.body.appendChild(fixture.nativeElement);
  await estabilizar(fixture);
  const r = await axe.run(fixture.nativeElement as HTMLElement, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  fixture.nativeElement.remove();
  return r.violations.map((v) => v.id);
}

describe('acessibilidade (axe): comunicados (S8)', () => {
  it('T-F10 com não lidos', async () =>
    expect(await auditar(Comunicados, (b) => b.expectOne('/api/v1/feirante/comunicados').flush([comunicado(1), comunicado(2, { lido: true, visibilidade: 'PUBLICO', validoAte: '2026-12-20' })]))).toEqual([]));
  it('T-F10 tudo lido', async () =>
    expect(await auditar(Comunicados, (b) => b.expectOne('/api/v1/feirante/comunicados').flush([comunicado(1, { lido: true })]))).toEqual([]));
  it('T-F10 vazia', async () =>
    expect(await auditar(Comunicados, (b) => b.expectOne('/api/v1/feirante/comunicados').flush([]))).toEqual([]));
  it('T-F10 com um cartão expandido', async () =>
    expect(
      await auditar(
        Comunicados,
        (b) => b.expectOne('/api/v1/feirante/comunicados').flush([comunicado(1), comunicado(2, { lido: true })]),
        {},
        async (el) => {
          botaoPorTexto(el, 'Ler').click();
        },
      ),
    ).toEqual([]));
  it('faixa de novos no singular', async () => expect(await auditarFaixaDeComunicados(1)).toEqual([]));
  it('faixa de novos no plural', async () => expect(await auditarFaixaDeComunicados(3)).toEqual([]));

  const abrirVitrineComAvisos = (n: number) =>
    auditar(
      Vitrine,
      (b) => {
        b.expectOne('/api/v1/public/feira').flush({ dias: [], proximaFeira: null });
        b.expectOne('/api/v1/public/categorias').flush([]);
        b.expectOne('/api/v1/public/comunicados').flush(
          Array.from({ length: n }, (_, i) => ({ id: i + 1, titulo: `Aviso ${i + 1}`, texto: 'Texto do aviso.', publicadoEm: '2026-12-10T15:00:00Z' })),
        );
        b.expectOne('/api/v1/public/bancas?page=0&size=20').flush({ content: [], page: 0, size: 20, totalElements: 0 });
      },
      {},
      async (el) => {
        el.querySelector<HTMLElement>('.aviso button')?.click();
        Array.from(el.querySelectorAll<HTMLElement>('button')).find((x) => x.textContent?.includes('Mostrar mais'))?.click();
      },
    );
  it('T-C1 vitrine com avisos recolhidos e expandidos, com "mostrar mais"', async () =>
    expect(await abrirVitrineComAvisos(7)).toEqual([]));

  it('T-A10 lista', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) =>
        b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([itemAdmin(1), itemAdmin(2, { situacao: 'VENCIDO', visibilidade: 'PUBLICO', validoAte: '2026-12-01' }), itemAdmin(3, { situacao: 'RETIRADO' })])),
      ),
    ).toEqual([]));
  it('T-A10 formulário em branco', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) => b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([])), {}, (el) => {
        botaoPorTexto(el, 'Novo comunicado').click();
      }),
    ).toEqual([]));
  it('T-A10 formulário com erro e com o aviso de público', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) => b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([])), {}, async (el, f) => {
        botaoPorTexto(el, 'Novo comunicado').click();
        f.detectChanges();
        await f.whenStable();
        el.querySelector<HTMLInputElement>('input[value="PUBLICO"]')!.click();
        f.detectChanges();
        el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }),
    ).toEqual([]));
  it('T-A10 diálogo de retirar', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) => b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([itemAdmin(1)])), {}, (el) => {
        botaoPorTexto(el, 'Retirar').click();
      }),
    ).toEqual([]));
  it('F2-S10 painel de leitura com quem não leu', async () =>
    expect(
      await auditar(PainelDeLeitura, (b) => b.expectOne('/api/v1/admin/comunicados/7/leitura').flush(painelLeitura()), {
        comunicadoId: 7,
      }),
    ).toEqual([]));
  it('F2-S10 painel de leitura de comunicado vencido, todos leram', async () =>
    expect(
      await auditar(
        PainelDeLeitura,
        (b) =>
          b.expectOne('/api/v1/admin/comunicados/7/leitura').flush(painelLeitura({ situacao: 'VENCIDO', lidos: 2, naoLeram: [] })),
        { comunicadoId: 7 },
      ),
    ).toEqual([]));
  it('F2-S10 T-A10 com o painel de leitura aberto', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) => b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([itemAdmin(1)])), {}, async (el, f) => {
        botaoPorTexto(el, 'Ver quem não leu').click();
        f.detectChanges();
        await f.whenStable();
        TestBed.inject(HttpTestingController).expectOne('/api/v1/admin/comunicados/1/leitura').flush(painelLeitura({ comunicadoId: 1 }));
        f.detectChanges();
        await f.whenStable();
      }),
    ).toEqual([]));
  it('T-A10 diálogo de mudar para público', async () =>
    expect(
      await auditar(ComunicadosDiretoria, (b) => b.expectOne('/api/v1/admin/comunicados?page=0&size=20').flush(paginaAdmin([itemAdmin(1)])), {}, async (el, f) => {
        botaoPorTexto(el, 'Editar').click();
        f.detectChanges();
        await f.whenStable();
        el.querySelector<HTMLInputElement>('input[value="PUBLICO"]')!.click();
        f.detectChanges();
        el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }),
    ).toEqual([]));
});

