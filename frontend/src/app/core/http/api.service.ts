import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

const BASE = '/api/v1';

export interface LoginFeiranteResposta {
  accessToken: string;
  expiraEm: string;
  deveTrocarPin: boolean;
}

export interface LoginDiretoriaResposta {
  accessToken: string;
  expiraEm: string;
}

export type StatusAssociado = 'ativo' | 'inadimplente' | 'suspenso';

export interface Carteirinha {
  nome: string;
  telefone: string;
  status: StatusAssociado;
  boxes: { numero: string; setor: string }[];
  atualizadoEm: string;
}

export interface AssociadoResumo {
  id: number;
  nome: string;
  telefone: string;
  status: StatusAssociado;
  criadoEm: string;
}

export interface Pagina<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface AssociadoCriado extends AssociadoResumo {
  pinGerado?: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  loginFeirante(telefone: string, pin: string): Observable<LoginFeiranteResposta> {
    return this.http.post<LoginFeiranteResposta>(`${BASE}/auth/feirante/login`, { telefone, pin });
  }

  loginDiretoria(email: string, senha: string): Observable<LoginDiretoriaResposta> {
    return this.http.post<LoginDiretoriaResposta>(`${BASE}/auth/diretoria/login`, { email, senha });
  }

  trocarPin(pinAtual: string, pinNovo: string): Observable<void> {
    return this.http.put<void>(`${BASE}/auth/pin`, { pinAtual, pinNovo });
  }

  carteirinha(): Observable<Carteirinha> {
    return this.http.get<Carteirinha>(`${BASE}/feirante/carteirinha`);
  }

  associados(page: number, size: number): Observable<Pagina<AssociadoResumo>> {
    return this.http.get<Pagina<AssociadoResumo>>(`${BASE}/admin/associados`, { params: { page, size } });
  }

  cadastrarAssociado(nome: string, telefone: string, pinInicial?: string): Observable<AssociadoCriado> {
    const corpo: Record<string, string> = { nome, telefone };
    if (pinInicial) {
      corpo['pinInicial'] = pinInicial;
    }
    return this.http.post<AssociadoCriado>(`${BASE}/admin/associados`, corpo);
  }

  /** 200 com `pinGerado` quando o sistema gera, 204 (corpo vazio) quando a Diretoria informa. */
  redefinirPin(id: number, pinNovo?: string): Observable<{ pinGerado?: string } | null> {
    return this.http.put<{ pinGerado?: string } | null>(
      `${BASE}/admin/associados/${id}/pin`,
      pinNovo ? { pinNovo } : {},
    );
  }
}
