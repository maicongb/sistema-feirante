import { Injectable } from '@angular/core';

/** Lado maior da foto que o aparelho envia (F2-S3, seção 6.1). */
export const LADO_MAXIMO_DA_FOTO = 1280;
/** Tamanho que o aparelho procura atingir antes de enviar (o servidor aceita até 1 MB). */
export const BYTES_MAXIMOS_DA_FOTO = 300 * 1024;
/** Qualidades JPEG tentadas em ordem, até a foto caber em {@link BYTES_MAXIMOS_DA_FOTO}. */
export const QUALIDADES_DA_FOTO = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35] as const;

export interface Medidas {
  largura: number;
  altura: number;
}

/** Reduz mantendo a proporção até o lado maior caber em `ladoMaximo`. Nunca aumenta. */
export function medidasReduzidas(largura: number, altura: number, ladoMaximo = LADO_MAXIMO_DA_FOTO): Medidas {
  const maior = Math.max(largura, altura);
  if (maior <= ladoMaximo) {
    return { largura, altura };
  }
  const escala = ladoMaximo / maior;
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

/**
 * Codifica com qualidades cada vez menores até caber no limite. Se nenhuma couber, devolve a menor que conseguiu
 * (o servidor ainda aceita até 1 MB). Devolve null se o navegador não codificou nada.
 */
export async function codificarNoLimite(
  codificar: (qualidade: number) => Promise<Blob | null>,
  limite = BYTES_MAXIMOS_DA_FOTO,
): Promise<Blob | null> {
  let menor: Blob | null = null;
  for (const qualidade of QUALIDADES_DA_FOTO) {
    const foto = await codificar(qualidade);
    if (!foto) {
      continue;
    }
    if (foto.size <= limite) {
      return foto;
    }
    if (!menor || foto.size < menor.size) {
      menor = foto;
    }
  }
  return menor;
}

type Desenhavel = ImageBitmap | HTMLImageElement;

/**
 * Reduz a foto escolhida no aparelho antes de enviar: aplica a orientação da câmera, limita o lado maior a 1280 px e
 * grava em JPEG de até 300 KB, sem os metadados do arquivo original (EXIF). Devolve null quando o aparelho não
 * consegue ler o arquivo como imagem: aí não é uma foto que dê para enviar.
 */
@Injectable({ providedIn: 'root' })
export class ReduzirFoto {
  async reduzir(arquivo: Blob): Promise<Blob | null> {
    const imagem = await this.abrir(arquivo);
    if (!imagem) {
      return null;
    }
    try {
      const original = this.medidasDe(imagem);
      if (!original.largura || !original.altura) {
        return null;
      }
      const { largura, altura } = medidasReduzidas(original.largura, original.altura);
      const tela = document.createElement('canvas');
      tela.width = largura;
      tela.height = altura;
      const contexto = tela.getContext('2d');
      if (!contexto) {
        return null;
      }
      // Fundo branco: um PNG transparente vira JPEG sem fundo preto.
      contexto.fillStyle = '#ffffff';
      contexto.fillRect(0, 0, largura, altura);
      contexto.imageSmoothingQuality = 'high';
      contexto.drawImage(imagem, 0, 0, largura, altura);
      return await codificarNoLimite(
        (qualidade) => new Promise<Blob | null>((resolver) => tela.toBlob(resolver, 'image/jpeg', qualidade)),
      );
    } finally {
      if ('close' in imagem) {
        imagem.close();
      }
    }
  }

  private medidasDe(imagem: Desenhavel): Medidas {
    return 'naturalWidth' in imagem
      ? { largura: imagem.naturalWidth, altura: imagem.naturalHeight }
      : { largura: imagem.width, altura: imagem.height };
  }

  /** `createImageBitmap` com a orientação da câmera; sem ele, a leitura comum (data URL, que a CSP já permite). */
  private async abrir(arquivo: Blob): Promise<Desenhavel | null> {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
      } catch {
        /* aparelho antigo ou arquivo que não é imagem: tenta a leitura comum */
      }
    }
    try {
      const endereco = await lerComoDataUrl(arquivo);
      const imagem = new Image();
      imagem.decoding = 'async';
      imagem.src = endereco;
      await imagem.decode();
      return imagem;
    } catch {
      return null;
    }
  }
}

export function lerComoDataUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}
