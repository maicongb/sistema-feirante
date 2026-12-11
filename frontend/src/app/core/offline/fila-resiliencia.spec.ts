import { writeFileSync } from 'node:fs';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, delay, of, throwError } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';
import { authInterceptor } from '../http/auth.interceptor';
import { FilaDeEnvio } from './fila-de-envio';

/**
 * S9 (RNF-RES-02, 04, 05, 06; US-38): medição da fila sob rede intermitente, com relógio falso e aleatório com semente.
 *
 * O servidor é simulado em memória com a semântica real de cada ação (valor absoluto, máquina de estados,
 * primeiro aviso, primeira leitura). A rede alterna entre blocos sem conexão (uns avisados pelo navegador, outros
 * "online" sem rede útil) e blocos com conexão em que 10% das chamadas falham (rede, 503 ou tempo esgotado) e 5%
 * aplicam a ação mas perdem a resposta. 3% das ações são rejeitadas de verdade pelo servidor (409), e essas ficam
 * fora da taxa (devem falhar na hora, com o motivo, e sem nova tentativa).
 *
 * Meta: ≥ 99% das ações elegíveis concluídas sem ninguém tocar em nada, 0 efeitos duplicados, ordem preservada.
 * A semente de cada rodada é impressa para reproduzir qualquer falha.
 */

const PASSO_MS = 2_000;
const MIN = 60_000;
const SEMENTES = Array.from({ length: 20 }, (_, i) => 1000 + i * 7919);
const ACOES_POR_SEMENTE = 500;
const ARRIVAL_MS = 60 * MIN;
const ESCOAMENTO_MS = 40 * MIN;
const DONO = 7;

function mulberry32(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Bloco {
  ate: number;
  online: boolean;
  /** Sem conexão e o navegador avisou (evento `offline`/`online`). */
  avisado: boolean;
}

type Plano =
  | { em: number; tipo: 'disponibilidade'; id: number; valor: boolean }
  | { em: number; tipo: 'reserva'; id: number; acao: 'confirmacao' | 'recusa'; legitima409: boolean }
  | { em: number; tipo: 'pagamento'; id: number }
  | { em: number; tipo: 'leitura'; id: number };

class Servidor {
  produtos = new Map<number, boolean>();
  reservas = new Map<number, string>();
  pagamentos = new Set<number>();
  leituras = new Set<number>();
  /** Respostas de sucesso efetivamente entregues ao aparelho, por ação única (reserva, pagamento, leitura). */
  entregues = new Map<string, number>();
  recebidas = 0;
}

function resultadoDaRodada(semente: number) {
  const rand = mulberry32(semente);
  const servidor = new Servidor();

  // Rede: blocos alternados.
  const blocos: Bloco[] = [];
  let t = 0;
  while (t < ARRIVAL_MS + 5 * MIN) {
    const online = blocos.length % 2 === 0;
    const duracao = online ? 20_000 + rand() * 100_000 : 10_000 + rand() * 170_000;
    t += duracao;
    blocos.push({ ate: t, online, avisado: !online && rand() < 0.5 });
  }
  // Escoamento final: conexão estável (só as falhas aleatórias de 10% continuam).
  blocos.push({ ate: Infinity, online: true, avisado: false });

  // Ações.
  const plano: Plano[] = [];
  let reserva = 0;
  let pagamento = 0;
  let leitura = 0;
  for (let i = 0; i < ACOES_POR_SEMENTE; i++) {
    const em = Math.floor(rand() * ARRIVAL_MS);
    const sorte = rand();
    if (sorte < 0.5) {
      plano.push({ em, tipo: 'disponibilidade', id: 1 + Math.floor(rand() * 40), valor: rand() < 0.5 });
    } else if (sorte < 0.7) {
      const legitima409 = rand() < 0.15;
      reserva++;
      if (legitima409) {
        servidor.reservas.set(reserva, 'EXPIRADA');
      } else {
        servidor.reservas.set(reserva, 'PENDENTE');
      }
      plano.push({ em, tipo: 'reserva', id: reserva, acao: rand() < 0.5 ? 'confirmacao' : 'recusa', legitima409 });
    } else if (sorte < 0.85) {
      plano.push({ em, tipo: 'pagamento', id: ++pagamento });
    } else {
      plano.push({ em, tipo: 'leitura', id: ++leitura });
    }
  }
  plano.sort((a, b) => a.em - b.em);
  return { rand, servidor, blocos, plano };
}

describe('fila sob rede intermitente (RNF-RES-05)', () => {
  let origem = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    origem = new Date('2026-12-12T10:00:00Z').getTime();
    vi.setSystemTime(origem);
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function rodar(semente: number) {
    const { rand, servidor, blocos, plano } = resultadoDaRodada(semente);
    const agora = () => Date.now() - origem;
    const bloco = () => blocos.find((b) => agora() < b.ate)!;
    const rede = () => bloco().online;

    const chaveUnica = (tipo: string, id: number) => `${tipo}:${id}`;
    const entregar = (chave: string) => servidor.entregues.set(chave, (servidor.entregues.get(chave) ?? 0) + 1);

    function erroDeRede(url: string): Observable<never> {
      // 50%: o aparelho recebe o erro na hora; 50%: a chamada fica pendurada até o tempo limite.
      return rand() < 0.5 ? throwError(() => new HttpErrorResponse({ status: 0, url })) : NEVER;
    }

    const simulador: HttpInterceptorFn = (req) => {
      servidor.recebidas++;
      if (!rede()) {
        return erroDeRede(req.url);
      }
      if (rand() < 0.1) {
        const tipo = rand();
        if (tipo < 0.4) return throwError(() => new HttpErrorResponse({ status: 0, url: req.url }));
        if (tipo < 0.7) return throwError(() => new HttpErrorResponse({ status: 503, url: req.url }));
        return NEVER;
      }
      const url = req.url;
      let corpo: unknown = null;
      let chave: string | null = null;
      const produto = /\/produtos\/(\d+)\/disponibilidade$/.exec(url);
      const reserva = /\/reservas\/(\d+)\/(confirmacao|recusa)$/.exec(url);
      const pagamento = /\/lancamentos\/(\d+)\/pagamento-informado$/.exec(url);
      const comunicado = /\/comunicados\/(\d+)\/leitura$/.exec(url);
      if (produto) {
        const id = Number(produto[1]);
        const disponivel = (req.body as { disponivel: boolean }).disponivel;
        servidor.produtos.set(id, disponivel);
        corpo = { id, nome: 'p', categoriaId: 1, categoria: 'c', disponivel };
      } else if (reserva) {
        const id = Number(reserva[1]);
        const alvo = reserva[2] === 'confirmacao' ? 'CONFIRMADA' : 'RECUSADA';
        const atual = servidor.reservas.get(id) ?? 'PENDENTE';
        if (atual === 'EXPIRADA') {
          return throwError(
            () => new HttpErrorResponse({ status: 409, url, error: { codigo: 'RESERVA_EXPIRADA', detail: 'Esta reserva expirou.' } }),
          );
        }
        if (atual !== 'PENDENTE' && atual !== alvo) {
          return throwError(() => new HttpErrorResponse({ status: 409, url, error: { codigo: 'RESERVA_ESTADO_INCOMPATIVEL', detail: 'Esta reserva já foi respondida.' } }));
        }
        servidor.reservas.set(id, alvo);
        corpo = { id, codigo: `R${id}`, estado: alvo, diaFeira: '2026-12-12', retiradaHorario: '08:00', itens: [], criadoEm: '', fechamentoEm: '' };
        chave = chaveUnica('reserva', id);
      } else if (pagamento) {
        const id = Number(pagamento[1]);
        servidor.pagamentos.add(id);
        corpo = { informadoEm: '2026-12-12T10:00:00Z', mensagemSugerida: '' };
        chave = chaveUnica('pagamento', id);
      } else if (comunicado) {
        const id = Number(comunicado[1]);
        servidor.leituras.add(id);
        chave = chaveUnica('leitura', id);
      }
      // 5%: o servidor aplicou, mas a resposta se perdeu no caminho.
      if (rand() < 0.05) {
        return rand() < 0.5 ? throwError(() => new HttpErrorResponse({ status: 0, url })) : NEVER;
      }
      if (chave) {
        entregar(chave);
      }
      const resposta = new HttpResponse({ status: corpo === null ? 204 : 200, body: corpo });
      return of(resposta).pipe(delay(200));
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor, simulador]))],
    });
    // A conferência de saúde do ConexaoService usa fetch: responde conforme a rede simulada.
    vi.stubGlobal('fetch', () =>
      rede() && rand() >= 0.1 ? Promise.resolve(new Response(null, { status: 204 })) : Promise.reject(new TypeError('sem rede')),
    );
    const token = `c.${btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId: DONO })).replace(/=+$/, '')}.a`;
    TestBed.inject(SessaoService).entrar({
      accessToken: token,
      expiraEm: new Date(origem + 1e9).toISOString(),
      perfil: 'FEIRANTE',
      deveTrocarPin: false,
    });
    const fila = TestBed.inject(FilaDeEnvio);
    await fila.iniciar(DONO);

    let proximo = 0;
    let blocoAnterior = bloco();
    const fim = ARRIVAL_MS + ESCOAMENTO_MS;
    for (let t = 0; t < fim; t += PASSO_MS) {
      // Mudança de bloco: o navegador avisa uma parte das quedas e das voltas.
      const atual = bloco();
      if (atual !== blocoAnterior) {
        if (!atual.online && atual.avisado) {
          window.dispatchEvent(new Event('offline'));
        } else if (atual.online && blocoAnterior.avisado) {
          window.dispatchEvent(new Event('online'));
        }
        blocoAnterior = atual;
      }
      while (proximo < plano.length && plano[proximo].em <= t) {
        const p = plano[proximo++];
        if (p.tipo === 'disponibilidade') void fila.alternar(p.id, p.valor);
        else if (p.tipo === 'reserva') void fila.responderReserva(p.id, p.acao);
        else if (p.tipo === 'pagamento') void fila.informarPagamento(p.id);
        else void fila.marcarComunicadoLido(p.id);
      }
      await vi.advanceTimersByTimeAsync(PASSO_MS);
      TestBed.tick();
    }
    await vi.advanceTimersByTimeAsync(5_000);

    // ----- Resultado -----
    const naFila = fila.acoes();
    const elegiveis = plano.filter((p) => !(p.tipo === 'reserva' && p.legitima409));
    const pendentesElegiveis = naFila.filter((a) => {
      if (a.tipo === 'reserva') {
        return !plano.some((p) => p.tipo === 'reserva' && p.id === a.reservaId && p.legitima409);
      }
      return true;
    });
    const concluidas = elegiveis.length - pendentesElegiveis.length;

    // 409 legítimo: falha na hora, com o motivo, sem nova tentativa.
    const legitimas = plano.filter((p): p is Extract<Plano, { tipo: 'reserva' }> => p.tipo === 'reserva' && p.legitima409);
    const legitimasBemTratadas = legitimas.every((p) => {
      const a = naFila.find((x) => x.tipo === 'reserva' && x.reservaId === p.id);
      return a !== undefined && a.estado === 'falhou' && a.ultimoErro === 'Esta reserva expirou.';
    });

    // Ordem: o último valor pedido de cada produto é o que o servidor guarda (só para produtos sem ação restante).
    const ultimos = new Map<number, boolean>();
    for (const p of plano) if (p.tipo === 'disponibilidade') ultimos.set(p.id, p.valor);
    const comPendencia = new Set(naFila.filter((a) => a.tipo === 'disponibilidade').map((a) => (a as { produtoId: number }).produtoId));
    let divergencias = 0;
    for (const [id, valor] of ultimos) {
      if (!comPendencia.has(id) && servidor.produtos.get(id) !== valor) divergencias++;
    }
    const duplicados = [...servidor.entregues.values()].filter((n) => n > 1).length;
    return {
      semente,
      elegiveis: elegiveis.length,
      concluidas,
      taxa: concluidas / elegiveis.length,
      duplicados,
      divergencias,
      legitimasBemTratadas,
      falhasPorTentativas: naFila.filter((a) => a.estado === 'falhou').length - legitimas.length,
      requisicoes: servidor.recebidas,
    };
  }

  it(`${SEMENTES.length} sementes × ${ACOES_POR_SEMENTE} ações: ≥ 99% concluídas, 0 duplicadas, ordem preservada, 409 falha na hora`, async () => {
    const resultados = [];
    for (const semente of SEMENTES) {
      resultados.push(await rodar(semente));
    }
    const total = resultados.reduce((s, r) => s + r.elegiveis, 0);
    const feitas = resultados.reduce((s, r) => s + r.concluidas, 0);
    console.warn(
      `[RNF-RES-05] elegíveis=${total} concluídas=${feitas} taxa=${((feitas / total) * 100).toFixed(2)}% ` +
        `duplicados=${resultados.reduce((s, r) => s + r.duplicados, 0)} ` +
        `piorSemente=${resultados.reduce((p, r) => (r.taxa < p.taxa ? r : p)).semente} ` +
        `requisicoes=${resultados.reduce((s, r) => s + r.requisicoes, 0)} falhasPorTentativas=${resultados.reduce((s, r) => s + r.falhasPorTentativas, 0)}`,
    );
    // Com RESILIENCIA_RELATORIO=caminho, grava o resultado de cada semente (o console do vitest não mostra teste que passa).
    const destino = process.env['RESILIENCIA_RELATORIO'];
    if (destino) {
      writeFileSync(destino, JSON.stringify({ total, feitas, taxa: feitas / total, resultados }, null, 2));
    }
    for (const r of resultados) {
      expect(r.taxa, `semente ${r.semente}: ${JSON.stringify(r)}`).toBeGreaterThanOrEqual(0.99);
      expect(r.duplicados, `semente ${r.semente}`).toBe(0);
      expect(r.divergencias, `semente ${r.semente}`).toBe(0);
      expect(r.legitimasBemTratadas, `semente ${r.semente}: 409 deve falhar na hora, com o motivo`).toBe(true);
    }
  }, 600_000);

  it('queda de 45 minutos sem aviso do navegador: nada se perde nem vira "Falhou"; tudo conclui quando a rede volta', async () => {
    TestBed.resetTestingModule();
    let rede = false;
    const aplicadas: string[] = [];
    const simulador: HttpInterceptorFn = (req) => {
      if (!rede) {
        return throwError(() => new HttpErrorResponse({ status: 0, url: req.url }));
      }
      aplicadas.push(`${req.method} ${req.url}`);
      const m = /produtos\/(\d+)\//.exec(req.url);
      return of(
        new HttpResponse({ status: 200, body: { id: Number(m?.[1]), nome: 'p', categoriaId: 1, categoria: 'c', disponivel: true } }),
      ).pipe(delay(100));
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor, simulador]))],
    });
    vi.stubGlobal('fetch', () => (rede ? Promise.resolve(new Response(null, { status: 204 })) : Promise.reject(new TypeError('sem rede'))));
    const token = `c.${btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId: DONO })).replace(/=+$/, '')}.a`;
    TestBed.inject(SessaoService).entrar({ accessToken: token, expiraEm: new Date(origem + 1e9).toISOString(), perfil: 'FEIRANTE', deveTrocarPin: false });
    const fila = TestBed.inject(FilaDeEnvio);
    await fila.iniciar(DONO);

    void fila.alternar(1, true);
    void fila.alternar(2, false);
    void fila.responderReserva(3, 'confirmacao');
    for (let t = 0; t < 45 * MIN; t += PASSO_MS) {
      await vi.advanceTimersByTimeAsync(PASSO_MS);
      TestBed.tick();
    }
    expect(fila.acoes()).toHaveLength(3);
    expect(fila.acoes().every((a) => a.estado === 'pendente')).toBe(true);

    rede = true;
    window.dispatchEvent(new Event('online'));
    for (let t = 0; t < 2 * MIN; t += PASSO_MS) {
      await vi.advanceTimersByTimeAsync(PASSO_MS);
      TestBed.tick();
    }
    expect(fila.acoes()).toHaveLength(0);
    // Ordem FIFO preservada na chegada ao servidor.
    expect(aplicadas.map((a) => a.replace(/^\w+ \/api\/v1\/feirante\//, ''))).toEqual([
      'produtos/1/disponibilidade',
      'produtos/2/disponibilidade',
      'reservas/3/confirmacao',
    ]);
  });
});
