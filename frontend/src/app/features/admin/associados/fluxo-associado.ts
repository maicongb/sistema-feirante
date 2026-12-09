import { Injectable, signal } from '@angular/core';

export interface PinParaMostrar {
  nome: string;
  pin: string;
  contexto: 'cadastro' | 'redefinicao';
}

/**
 * Estado em memória entre telas da Diretoria. O PIN gerado vive só aqui (nunca em URL, histórico
 * nem armazenamento) e é apagado ao sair da tela de PIN gerado.
 */
@Injectable({ providedIn: 'root' })
export class FluxoAssociado {
  readonly pinGerado = signal<PinParaMostrar | null>(null);
  readonly aviso = signal<string | null>(null);

  limparPin(): void {
    this.pinGerado.set(null);
  }
}
