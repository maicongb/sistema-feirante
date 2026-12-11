import { HttpErrorResponse } from '@angular/common/http';

/** Erro da API já traduzido para português simples (INV-9). */
export interface ErroApi {
  status: number;
  codigo?: string;
  mensagem: string;
  campos?: Record<string, string>;
  semConexao: boolean;
}

export const MENSAGEM_SEM_CONEXAO = 'Sem conexão. Tente novamente.';
export const MENSAGEM_SEM_CONEXAO_LOGIN = 'Sem conexão. Para entrar é preciso internet.';

export function paraErroApi(erro: unknown): ErroApi {
  if (erro instanceof HttpErrorResponse) {
    // 0: a rede caiu. 504: o Service Worker não alcançou o servidor e não tinha cópia guardada.
    if (erro.status === 0 || erro.status === 504) {
      return { status: 0, mensagem: MENSAGEM_SEM_CONEXAO, semConexao: true };
    }
    const corpo = (erro.error ?? {}) as { detail?: string; codigo?: string; campos?: Record<string, string> };
    return {
      status: erro.status,
      codigo: corpo.codigo,
      campos: corpo.campos,
      mensagem: mensagemPadrao(erro.status, corpo.detail),
      semConexao: false,
    };
  }
  if (erro instanceof Error && erro.name === 'TimeoutError') {
    return { status: 0, mensagem: MENSAGEM_SEM_CONEXAO, semConexao: true };
  }
  return { status: -1, mensagem: 'Algo deu errado. Tente de novo em instantes.', semConexao: false };
}

function mensagemPadrao(status: number, detalhe?: string): string {
  if (status === 429) {
    return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  }
  if (status >= 500) {
    return 'Algo deu errado. Tente de novo em instantes.';
  }
  return detalhe ?? 'Não foi possível concluir. Tente de novo.';
}
