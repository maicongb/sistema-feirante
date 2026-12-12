import { Injectable, signal } from '@angular/core';

export type Perfil = 'FEIRANTE' | 'DIRETORIA';

export interface Sessao {
  accessToken: string;
  expiraEm: string;
  perfil: Perfil;
  /** Troca pendente do segredo: o PIN do feirante ou, na Diretoria, a senha (F2-S1). Mesmo nome do `/auth/me`. */
  deveTrocarPin: boolean;
}

const CHAVE = 'feira.sessao';

/**
 * Sessão do usuário. O token fica no armazenamento do navegador (ADR-3).
 * Nunca guarda PIN nem senha. O telefone (ou o e-mail da Diretoria) digitado fica só na memória,
 * entre o login e a troca do PIN ou da senha.
 */
@Injectable({ providedIn: 'root' })
export class SessaoService {
  readonly sessao = signal<Sessao | null>(this.ler());
  /** Aviso mostrado na tela de entrada (ex.: sessão expirada). Lido uma vez. */
  readonly aviso = signal<string | null>(null);
  /** Só em memória: usado no login silencioso depois de trocar o PIN. */
  telefoneDaEntrada: string | null = null;
  /** Só em memória: usado no login silencioso depois de a Diretoria trocar a senha (F2-S1). */
  emailDaEntrada: string | null = null;

  entrar(sessao: Sessao): void {
    this.aviso.set(null);
    this.sessao.set(sessao);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(sessao));
    } catch {
      /* armazenamento indisponível: a sessão vale só até recarregar */
    }
  }

  atualizar(parcial: Partial<Sessao>): void {
    const atual = this.sessao();
    if (atual) {
      this.entrar({ ...atual, ...parcial });
    }
  }

  sair(): void {
    this.sessao.set(null);
    this.telefoneDaEntrada = null;
    this.emailDaEntrada = null;
    try {
      localStorage.removeItem(CHAVE);
    } catch {
      /* ignorado */
    }
  }

  expirar(): void {
    this.sair();
    this.aviso.set('Sua sessão acabou. Entre de novo.');
  }

  /** Associado do feirante, lido do token (claim `associadoId`). Serve para separar os dados do aparelho. */
  associadoId(): number | null {
    const token = this.sessao()?.accessToken;
    if (!token) {
      return null;
    }
    try {
      const corpo = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const valor = (JSON.parse(atob(corpo)) as { associadoId?: unknown }).associadoId;
      return typeof valor === 'number' ? valor : null;
    } catch {
      return null;
    }
  }

  /** Sessão válida do perfil pedido, ou null. Token vencido limpa a sessão. */
  valida(perfil: Perfil): Sessao | null {
    const s = this.sessao();
    if (!s) {
      return null;
    }
    if (Date.parse(s.expiraEm) <= Date.now()) {
      this.expirar();
      return null;
    }
    return s.perfil === perfil ? s : null;
  }

  private ler(): Sessao | null {
    try {
      const bruto = localStorage.getItem(CHAVE);
      if (!bruto) {
        return null;
      }
      const s = JSON.parse(bruto) as Sessao;
      if (!s.accessToken || Date.parse(s.expiraEm) <= Date.now()) {
        localStorage.removeItem(CHAVE);
        return null;
      }
      return s;
    } catch {
      return null;
    }
  }
}
