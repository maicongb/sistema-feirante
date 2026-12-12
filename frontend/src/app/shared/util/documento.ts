import { Injectable } from '@angular/core';
import { ErroApi, paraErroApi } from '../../core/http/erro-api';

/** Documento do mural (F2-S6, DF-10): só PDF, até 5 MB, como no servidor. */
export const LIMITE_DO_DOCUMENTO = 5_242_880;
export const DOCUMENTO_NAO_E_PDF = 'Esse arquivo não é um PDF. Escolha um arquivo PDF.';
export const DOCUMENTO_GRANDE_DEMAIS = 'O documento passa de 5 MB. Escolha um PDF menor.';
export const DOCUMENTO_SEM_CONEXAO = 'Sem conexão. Para baixar o documento é preciso internet.';
export const DOCUMENTO_INDISPONIVEL = 'O documento não está mais disponível.';

const KB = 1024;
const MB = 1024 * 1024;

/** Tamanho para pessoas (P-2): "850 KB" abaixo de 1 MB, "1,2 MB" a partir dele. */
export function formatarTamanho(bytes: number): string {
  if (bytes < MB) {
    return `${Math.max(1, Math.round(bytes / KB))} KB`;
  }
  return `${(bytes / MB).toFixed(1).replace('.', ',')} MB`;
}

/** Nome do arquivo baixado (C-1): nunca o nome original, que não é guardado. */
export function nomeDoDocumento(comunicadoId: number): string {
  return `comunicado-${comunicadoId}.pdf`;
}

/**
 * Confere no aparelho o que dá para conferir antes de subir (C-11): o tamanho e o começo "%PDF-". O servidor repete a
 * conferência e olha também o fim do arquivo. Devolve a mensagem de erro, ou nulo quando pode subir.
 */
export async function conferirPdf(arquivo: Blob): Promise<string | null> {
  if (arquivo.size > LIMITE_DO_DOCUMENTO) {
    return DOCUMENTO_GRANDE_DEMAIS;
  }
  if (arquivo.size < 5) {
    return DOCUMENTO_NAO_E_PDF;
  }
  const inicio = await lerBytes(arquivo.slice(0, 5));
  return String.fromCharCode(...inicio) === '%PDF-' ? null : DOCUMENTO_NAO_E_PDF;
}

function lerBytes(parte: Blob): Promise<Uint8Array> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(new Uint8Array(leitor.result as ArrayBuffer));
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsArrayBuffer(parte);
  });
}

/** Mensagem de um download que falhou: sem rede, documento que saiu (retirado, vencido ou trocado) ou outro erro. */
export function mensagemDoDownload(erro: unknown): string {
  const e: ErroApi = paraErroApi(erro);
  if (e.semConexao) {
    return DOCUMENTO_SEM_CONEXAO;
  }
  return e.status === 404 ? DOCUMENTO_INDISPONIVEL : e.mensagem;
}

/**
 * Entrega o PDF como download (P-1, DF-10): o app nunca abre o documento dentro dele. Num serviço para os testes de tela
 * trocarem, porque o jsdom não cria endereço de Blob.
 */
@Injectable({ providedIn: 'root' })
export class SalvarArquivo {
  salvar(arquivo: Blob, nome: string): void {
    const endereco = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = endereco;
    link.download = nome;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
  }
}
