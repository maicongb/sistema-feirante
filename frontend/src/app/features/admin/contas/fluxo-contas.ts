import { Injectable, signal } from '@angular/core';

export interface SenhaParaMostrar {
  nome: string;
  email: string;
  senha: string;
  contexto: 'cadastro' | 'redefinicao';
}

/**
 * Estado em memória entre as telas de contas (F2-S1). A senha gerada vive só aqui, nunca em URL, histórico
 * nem armazenamento, e é apagada ao sair da tela de senha gerada (T-A13), como o PIN gerado da S1.
 */
@Injectable({ providedIn: 'root' })
export class FluxoContas {
  readonly senhaGerada = signal<SenhaParaMostrar | null>(null);
  readonly aviso = signal<string | null>(null);

  limparSenha(): void {
    this.senhaGerada.set(null);
  }
}
