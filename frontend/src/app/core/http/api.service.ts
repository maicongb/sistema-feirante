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

export interface BoxDoAssociado {
  id: number;
  numero: string;
  setor: string;
  /** Data (aaaa-mm-dd) em que o vínculo começou. */
  desde: string;
}

export interface AssociadoDetalhe extends AssociadoResumo {
  atualizadoEm: string;
  boxes: BoxDoAssociado[];
}

export interface MudancaDeStatus {
  id: number;
  /** Ausente na primeira mudança registrada pelo sistema. */
  statusAnterior?: StatusAssociado;
  statusNovo: StatusAssociado;
  origem: 'DIRETORIA' | 'SISTEMA';
  autorId?: number;
  motivo?: string;
  criadoEm: string;
}

export interface Setor {
  id: number;
  nome: string;
  ordem: number;
}

export interface Box {
  id: number;
  numero: string;
  setorId: number;
  setor: string;
  /** Só vem quando o box está vinculado. */
  titular?: { id: number; nome: string };
}

/** 1 = segunda ... 7 = domingo (ISO). Horários em "HH:mm". */
export interface DiaDeFeira {
  diaSemana: number;
  abertura: string;
  fechamento: string;
  ativo: boolean;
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

  associado(id: number): Observable<AssociadoDetalhe> {
    return this.http.get<AssociadoDetalhe>(`${BASE}/admin/associados/${id}`);
  }

  editarAssociado(id: number, nome: string, telefone: string): Observable<AssociadoDetalhe> {
    return this.http.put<AssociadoDetalhe>(`${BASE}/admin/associados/${id}`, { nome, telefone });
  }

  mudarStatus(id: number, status: 'ativo' | 'suspenso', motivo?: string): Observable<AssociadoDetalhe> {
    return this.http.patch<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/status`, motivo ? { status, motivo } : { status });
  }

  historicoDeStatus(id: number): Observable<MudancaDeStatus[]> {
    return this.http.get<MudancaDeStatus[]>(`${BASE}/admin/associados/${id}/historico-status`);
  }

  setores(): Observable<Setor[]> {
    return this.http.get<Setor[]>(`${BASE}/admin/setores`);
  }

  criarSetor(nome: string): Observable<Setor> {
    return this.http.post<Setor>(`${BASE}/admin/setores`, { nome });
  }

  editarSetor(id: number, nome: string, ordem: number): Observable<Setor> {
    return this.http.put<Setor>(`${BASE}/admin/setores/${id}`, { nome, ordem });
  }

  removerSetor(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/setores/${id}`);
  }

  boxes(livres = false): Observable<Box[]> {
    return this.http.get<Box[]>(`${BASE}/admin/boxes`, livres ? { params: { livres: true } } : {});
  }

  criarBox(numero: string, setorId: number): Observable<Box> {
    return this.http.post<Box>(`${BASE}/admin/boxes`, { numero, setorId });
  }

  editarBox(id: number, numero: string, setorId: number): Observable<Box> {
    return this.http.put<Box>(`${BASE}/admin/boxes/${id}`, { numero, setorId });
  }

  vincularBox(boxId: number, associadoId: number): Observable<Box> {
    return this.http.post<Box>(`${BASE}/admin/boxes/${boxId}/vinculo`, { associadoId });
  }

  desvincularBox(boxId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/boxes/${boxId}/vinculo`);
  }

  diasDeFeira(): Observable<DiaDeFeira[]> {
    return this.http.get<DiaDeFeira[]>(`${BASE}/admin/feira/dias`);
  }

  salvarDiasDeFeira(dias: DiaDeFeira[]): Observable<DiaDeFeira[]> {
    return this.http.put<DiaDeFeira[]>(`${BASE}/admin/feira/dias`, dias);
  }
}
