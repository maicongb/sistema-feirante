import { Injectable } from '@angular/core';
import type { AcaoDeReserva } from '../http/api.service';

interface AcaoBase {
  /** Gerado pelo aparelho, em ordem de chegada. */
  id: number;
  rota: string;
  estado: 'pendente' | 'falhou';
  tentativas: number;
  /** Momento (ms) da próxima tentativa automática. */
  proximaTentativa: number;
  ultimoErro?: string;
  associadoId: number;
}

/** Alternar a disponibilidade de um produto (S3). Valor absoluto: repetir dá o mesmo resultado. */
export interface AcaoDisponibilidade extends AcaoBase {
  tipo: 'disponibilidade';
  metodo: 'PUT';
  corpo: { disponivel: boolean };
  produtoId: number;
}

/** Confirmar, recusar ou concluir uma reserva (S4). Repetir a ação já aplicada não muda nada. */
export interface AcaoReserva extends AcaoBase {
  tipo: 'reserva';
  metodo: 'POST';
  reservaId: number;
  acaoReserva: AcaoDeReserva;
}

/** "Informar pagamento" (S7). Repetir não muda nada: o servidor guarda a data do primeiro aviso. */
export interface AcaoPagamento extends AcaoBase {
  tipo: 'pagamento';
  metodo: 'POST';
  lancamentoId: number;
}

/** Marcar um comunicado como lido (S8). Repetir não muda nada: o servidor guarda a primeira leitura. */
export interface AcaoLeitura extends AcaoBase {
  tipo: 'leitura';
  metodo: 'POST';
  comunicadoId: number;
}

/** Ação de escrita guardada no aparelho até o servidor confirmar (Arquitetura 5.3). */
export type AcaoNaFila = AcaoDisponibilidade | AcaoReserva | AcaoPagamento | AcaoLeitura;

type SemId<T> = T extends unknown ? Omit<T, 'id'> : never;

/** Cópia da banca e dos produtos do feirante, para ver e alternar sem rede. */
export interface DadoGuardado<T> {
  associadoId: number;
  valor: T;
  /** Momento (ms) em que veio do servidor. */
  gravadoEm: number;
}

/** Chaves dos dados do feirante no aparelho. */
export const CHAVE_BANCA = 'banca';
export const CHAVE_PRODUTOS = 'produtos';
export const CHAVE_RESERVAS = 'reservas';
/** Situação, lançamentos e chave Pix do feirante (S7). */
export const CHAVE_COBRANCA = 'cobranca';
/** Lista de comunicados do feirante (S8). */
export const CHAVE_COMUNICADOS = 'comunicados';
/** Dados da carteirinha do feirante (S9, US-37). */
export const CHAVE_CARTEIRINHA = 'carteirinha';
/** Foto da carteirinha (F2-S5): a miniatura em data URL, com o id dela. Sai com o resto ao sair do app. */
export const CHAVE_FOTO_CARTEIRINHA = 'carteirinha-foto';

/** Dono da fila (F2): fica no aparelho quando a sessão acaba, para só ele continuar o envio (SEG-03). */
export const CHAVE_DONO_DA_FILA = 'dono';

const BANCO = 'feira';
const VERSAO = 1;
const DADOS = 'dados';
const FILA = 'fila';

/**
 * Banca, produtos e fila do feirante no IndexedDB, com a API nativa (sem biblioteca, regra anti-bloat).
 * Sem IndexedDB (navegador antigo, modo restrito, testes), guarda em memória: o app funciona, só não
 * sobrevive a recarregar a página.
 */
@Injectable({ providedIn: 'root' })
export class ArmazenamentoLocal {
  private banco: Promise<IDBDatabase | null> | null = null;
  private readonly memoriaDados = new Map<string, unknown>();
  private readonly memoriaFila = new Map<number, AcaoNaFila>();

  async lerDado<T>(chave: string): Promise<DadoGuardado<T> | null> {
    const db = await this.abrir();
    if (!db) {
      return (this.memoriaDados.get(chave) as DadoGuardado<T> | undefined) ?? null;
    }
    return (await pedir<DadoGuardado<T> | undefined>(db.transaction(DADOS).objectStore(DADOS).get(chave))) ?? null;
  }

  async gravarDado<T>(chave: string, dado: DadoGuardado<T>): Promise<void> {
    const db = await this.abrir();
    if (!db) {
      this.memoriaDados.set(chave, dado);
      return;
    }
    await pedir(db.transaction(DADOS, 'readwrite').objectStore(DADOS).put(dado, chave));
  }

  async apagarDado(chave: string): Promise<void> {
    const db = await this.abrir();
    if (!db) {
      this.memoriaDados.delete(chave);
      return;
    }
    await pedir(db.transaction(DADOS, 'readwrite').objectStore(DADOS).delete(chave));
  }

  /** Ações em ordem de chegada (FIFO). */
  async listarFila(): Promise<AcaoNaFila[]> {
    const db = await this.abrir();
    if (!db) {
      return [...this.memoriaFila.values()].sort((a, b) => a.id - b.id);
    }
    const todas = await pedir<AcaoNaFila[]>(db.transaction(FILA).objectStore(FILA).getAll());
    return todas.sort((a, b) => a.id - b.id);
  }

  async adicionarNaFila(acao: SemId<AcaoNaFila>): Promise<AcaoNaFila> {
    const db = await this.abrir();
    if (!db) {
      const id = Math.max(0, ...this.memoriaFila.keys()) + 1;
      const nova = { ...acao, id } as AcaoNaFila;
      this.memoriaFila.set(id, nova);
      return nova;
    }
    const id = await pedir<IDBValidKey>(db.transaction(FILA, 'readwrite').objectStore(FILA).add(acao));
    return { ...acao, id: Number(id) } as AcaoNaFila;
  }

  async atualizarNaFila(acao: AcaoNaFila): Promise<void> {
    const db = await this.abrir();
    if (!db) {
      this.memoriaFila.set(acao.id, acao);
      return;
    }
    await pedir(db.transaction(FILA, 'readwrite').objectStore(FILA).put(acao));
  }

  async removerDaFila(id: number): Promise<void> {
    const db = await this.abrir();
    if (!db) {
      this.memoriaFila.delete(id);
      return;
    }
    await pedir(db.transaction(FILA, 'readwrite').objectStore(FILA).delete(id));
  }

  /**
   * SEG-03: a sessão acabou (401, token vencido ou muito tempo sem falar com o servidor). Apaga a banca, os produtos,
   * as reservas (com telefones de clientes), a cobrança, os comunicados e a carteirinha com a foto. Ficam só a fila
   * (ações com ids, sem dados pessoais) e o dono dela, para o mesmo feirante continuar o envio depois de entrar.
   */
  async limparDadosGuardados(manter: readonly string[]): Promise<void> {
    for (const chave of [...this.memoriaDados.keys()]) {
      if (!manter.includes(chave)) {
        this.memoriaDados.delete(chave);
      }
    }
    const db = await this.abrir();
    if (!db) {
      return;
    }
    const t = db.transaction(DADOS, 'readwrite');
    const loja = t.objectStore(DADOS);
    const leitura = loja.getAllKeys();
    // Apaga dentro do próprio onsuccess: a transação segue ativa ali em qualquer navegador.
    leitura.onsuccess = () => {
      for (const chave of leitura.result) {
        if (!manter.includes(String(chave))) {
          loja.delete(chave);
        }
      }
    };
    await new Promise<void>((ok, falha) => {
      t.oncomplete = () => ok();
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error);
    });
  }

  /** Sair do app, ou entrar com outro feirante: nada do anterior fica no aparelho (seção 6.5). */
  async limparTudo(): Promise<void> {
    this.memoriaDados.clear();
    this.memoriaFila.clear();
    const db = await this.abrir();
    if (!db) {
      return;
    }
    const t = db.transaction([DADOS, FILA], 'readwrite');
    t.objectStore(DADOS).clear();
    t.objectStore(FILA).clear();
    await new Promise<void>((ok, falha) => {
      t.oncomplete = () => ok();
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error);
    });
  }

  private abrir(): Promise<IDBDatabase | null> {
    if (!this.banco) {
      this.banco = new Promise((ok) => {
        if (typeof indexedDB === 'undefined') {
          ok(null);
          return;
        }
        try {
          const pedido = indexedDB.open(BANCO, VERSAO);
          pedido.onupgradeneeded = () => {
            const db = pedido.result;
            if (!db.objectStoreNames.contains(DADOS)) {
              db.createObjectStore(DADOS);
            }
            if (!db.objectStoreNames.contains(FILA)) {
              db.createObjectStore(FILA, { keyPath: 'id', autoIncrement: true });
            }
          };
          pedido.onsuccess = () => ok(pedido.result);
          pedido.onerror = () => ok(null);
          pedido.onblocked = () => ok(null);
        } catch {
          ok(null);
        }
      });
    }
    return this.banco;
  }
}

function pedir<T>(r: IDBRequest): Promise<T> {
  return new Promise((ok, falha) => {
    r.onsuccess = () => ok(r.result as T);
    r.onerror = () => falha(r.error);
  });
}
