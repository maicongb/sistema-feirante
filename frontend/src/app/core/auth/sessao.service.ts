import { Injectable, inject, signal } from '@angular/core';
import { ArmazenamentoLocal, CHAVE_DONO_DA_FILA } from '../offline/armazenamento-local';

export type Perfil = 'FEIRANTE' | 'DIRETORIA';

export interface Sessao {
  accessToken: string;
  expiraEm: string;
  perfil: Perfil;
  /** Troca pendente do segredo: o PIN do feirante ou, na Diretoria, a senha (F2-S1). Mesmo nome do `/auth/me`. */
  deveTrocarPin: boolean;
  /**
   * SEG-03: última vez (ms) que o servidor aceitou o token. Sessão gravada antes desta versão vem sem o campo e
   * conta a partir de quando o app abriu.
   */
  confirmadaEm?: number;
}

const CHAVE = 'feira.sessao';

/**
 * SEG-03: o token do feirante vale 30 dias, mas um aparelho perdido não deve mostrar a banca, as reservas (com
 * telefones de clientes) e a cobrança por todo esse tempo sem nunca falar com o servidor. Passados 7 dias sem uma
 * resposta do servidor, o app pede para entrar de novo e apaga os dados guardados.
 */
export const LIMITE_SEM_SERVIDOR_MS = 7 * 24 * 60 * 60 * 1000;
/** Não regrava o localStorage a cada resposta: uma vez por minuto basta para contar dias. */
const INTERVALO_DE_CONFIRMACAO_MS = 60_000;
export const AVISO_SESSAO_ACABOU = 'Sua sessão acabou. Entre de novo.';
export const AVISO_MUITO_TEMPO_SEM_SERVIDOR = 'Faz mais de 7 dias que o app não fala com o servidor. Entre de novo.';

/**
 * Sessão do usuário. O token fica no armazenamento do navegador (ADR-3).
 * Nunca guarda PIN nem senha. O telefone (ou o e-mail da Diretoria) digitado fica só na memória,
 * entre o login e a troca do PIN ou da senha.
 */
@Injectable({ providedIn: 'root' })
export class SessaoService {
  // Declarado antes de `sessao`: ler() já pode precisar apagar os dados guardados.
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly limpezas: (() => void)[] = [];
  private readonly antesDeSairFns: ((token: string) => void)[] = [];
  readonly sessao = signal<Sessao | null>(this.ler());
  /** Aviso mostrado na tela de entrada (ex.: sessão expirada). Lido uma vez. */
  readonly aviso = signal<string | null>(null);
  /** Só em memória: usado no login silencioso depois de trocar o PIN. */
  telefoneDaEntrada: string | null = null;
  /** Só em memória: usado no login silencioso depois de a Diretoria trocar a senha (F2-S1). */
  emailDaEntrada: string | null = null;

  constructor() {
    // SEG-03: sem sessão de feirante válida ao abrir o app, nada do feirante fica no aparelho.
    if (this.sessao()?.perfil !== 'FEIRANTE') {
      this.apagarDadosDoAparelho();
    }
  }

  entrar(sessao: Sessao): void {
    this.aviso.set(null);
    this.gravar({ ...sessao, confirmadaEm: sessao.confirmadaEm ?? Date.now() });
  }

  /**
   * Serviços que guardam dados do feirante na memória (cobrança, comunicados) se registram aqui para esvaziar
   * quando a sessão acaba.
   */
  aoEncerrar(limpeza: () => void): void {
    this.limpezas.push(limpeza);
  }

  /**
   * Roda ao sair, ainda com o token válido na mão (o aviso no celular tira o aparelho da conta no servidor). Só roda
   * quando havia uma sessão de feirante.
   */
  antesDeSair(acao: (token: string) => void): void {
    this.antesDeSairFns.push(acao);
  }

  /** SEG-03: o servidor aceitou o token agora. Chamado pelo interceptor a cada resposta autenticada. */
  confirmar(): void {
    const atual = this.sessao();
    if (atual && Date.now() - (atual.confirmadaEm ?? 0) >= INTERVALO_DE_CONFIRMACAO_MS) {
      this.gravar({ ...atual, confirmadaEm: Date.now() });
    }
  }

  private gravar(sessao: Sessao): void {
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
    const atual = this.sessao();
    if (atual?.perfil === 'FEIRANTE') {
      for (const acao of this.antesDeSairFns) {
        try {
          acao(atual.accessToken);
        } catch {
          /* sair nunca falha por causa de um aviso */
        }
      }
    }
    this.sessao.set(null);
    this.telefoneDaEntrada = null;
    this.emailDaEntrada = null;
    try {
      localStorage.removeItem(CHAVE);
    } catch {
      /* ignorado */
    }
    this.apagarDadosDoAparelho();
  }

  /** 401, token vencido ou (SEG-03) muito tempo sem o servidor. Sair já apaga os dados do feirante. */
  expirar(aviso: string = AVISO_SESSAO_ACABOU): void {
    this.sair();
    this.aviso.set(aviso);
  }

  /**
   * Apaga da memória e do aparelho a banca, os produtos, as reservas, a cobrança, os comunicados e a carteirinha.
   * A fila e o dono dela ficam: são ações com ids, sem dados pessoais, e o mesmo feirante continua o envio ao
   * entrar de novo (outro feirante apaga tudo, seção 6.2).
   */
  private apagarDadosDoAparelho(): void {
    for (const limpeza of this.limpezas) {
      limpeza();
    }
    void this.armazenamento.limparDadosGuardados([CHAVE_DONO_DA_FILA]).catch(() => undefined);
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
    if (s.perfil === 'FEIRANTE' && Date.now() - (s.confirmadaEm ?? Date.now()) > LIMITE_SEM_SERVIDOR_MS) {
      this.expirar(AVISO_MUITO_TEMPO_SEM_SERVIDOR);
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
      return { ...s, confirmadaEm: s.confirmadaEm ?? Date.now() };
    } catch {
      return null;
    }
  }
}
