import { Injectable } from '@angular/core';

/** Ação de escrita guardada no aparelho até o servidor confirmar (Arquitetura 5.3). */
export interface AcaoNaFila {
  /** Gerado pelo aparelho, em ordem de chegada. */
  id: number;
  tipo: 'disponibilidade';
  metodo: 'PUT';
  rota: string;
  corpo: { disponivel: boolean };
  produtoId: number;
  estado: 'pendente' | 'falhou';
  tentativas: number;
  /** Momento (ms) da próxima tentativa automática. */
  proximaTentativa: number;
  ultimoErro?: string;
  associadoId: number;
}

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

  /** Ações em ordem de chegada (FIFO). */
  async listarFila(): Promise<AcaoNaFila[]> {
    const db = await this.abrir();
    if (!db) {
      return [...this.memoriaFila.values()].sort((a, b) => a.id - b.id);
    }
    const todas = await pedir<AcaoNaFila[]>(db.transaction(FILA).objectStore(FILA).getAll());
    return todas.sort((a, b) => a.id - b.id);
  }

  async adicionarNaFila(acao: Omit<AcaoNaFila, 'id'>): Promise<AcaoNaFila> {
    const db = await this.abrir();
    if (!db) {
      const id = Math.max(0, ...this.memoriaFila.keys()) + 1;
      const nova = { ...acao, id };
      this.memoriaFila.set(id, nova);
      return nova;
    }
    const id = await pedir<IDBValidKey>(db.transaction(FILA, 'readwrite').objectStore(FILA).add(acao));
    return { ...acao, id: Number(id) };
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
