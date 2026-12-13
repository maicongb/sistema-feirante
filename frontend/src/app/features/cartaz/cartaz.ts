import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import qrcode from 'qrcode-generator';
import { CartazDaBanca } from '../../core/http/api.service';

/** Margem branca em volta do QR, em módulos, como pede o padrão (zona de silêncio). */
export const MARGEM_QR = 4;

/** Endereço completo da página pública da banca, a partir do domínio por onde o sistema foi aberto (P-1). */
export function enderecoDaBanca(origem: string, bancaId: number): string {
  return `${origem.replace(/\/+$/, '')}/bancas/${bancaId}`;
}

/** O mesmo endereço sem `https://`, para escrever no cartaz embaixo do QR. */
export function enderecoCurto(endereco: string): string {
  return endereco.replace(/^https?:\/\//, '');
}

export interface DesenhoQr {
  /** Lado do desenho em módulos, com a margem. */
  tamanho: number;
  /** Caminho SVG com um retângulo por trecho escuro de cada linha. */
  caminho: string;
}

/**
 * QR Code do texto em modo byte, nível de correção Q (C-1: aguenta sujeira e chuva), versão escolhida pela
 * biblioteca. Gerado no navegador (DF-6); esta função só existe no pedaço do cartaz, fora do JS inicial.
 */
export function desenharQr(texto: string, margem = MARGEM_QR): DesenhoQr {
  const qr = qrcode(0, 'Q');
  qr.addData(texto, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const partes: string[] = [];
  for (let linha = 0; linha < n; linha++) {
    let coluna = 0;
    while (coluna < n) {
      if (!qr.isDark(linha, coluna)) {
        coluna++;
        continue;
      }
      const inicio = coluna;
      while (coluna < n && qr.isDark(linha, coluna)) {
        coluna++;
      }
      partes.push(`M${inicio + margem} ${linha + margem}h${coluna - inicio}v1h-${coluna - inicio}z`);
    }
  }
  return { tamanho: n + 2 * margem, caminho: partes.join('') };
}

/**
 * Um cartaz da banca (US-42), do tamanho de uma folha A4 na impressão: nome, box e setor, QR Code, endereço curto
 * e o aviso de banca fora da vitrine em letra menor. Preto sobre branco; a tela que o usa cuida dos botões.
 */
@Component({
  selector: 'app-cartaz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="cartaz" [attr.aria-label]="'Cartaz da banca ' + cartaz().nome">
      <p class="nome">{{ cartaz().nome }}</p>
      @for (box of cartaz().boxes; track $index) {
        <p class="box"><strong>Box {{ box.numero }}</strong> · {{ box.setor }}{{ box.local ? ' · ' + box.local : '' }}</p>
      }
      <svg
        class="qr"
        role="img"
        aria-label="QR Code da página da banca"
        [attr.viewBox]="'0 0 ' + qr().tamanho + ' ' + qr().tamanho"
        shape-rendering="crispEdges"
      >
        <rect [attr.width]="qr().tamanho" [attr.height]="qr().tamanho" class="qr__fundo" />
        <path [attr.d]="qr().caminho" class="qr__modulos" />
      </svg>
      <p class="instrucao">Aponte a câmera do celular para ver os produtos e reservar.</p>
      <p class="endereco">{{ curto() }}</p>
      <p class="aviso">Se a banca estiver fora da vitrine, o endereço mostra “Banca não encontrada”.</p>
    </article>
  `,
  styles: `
    .cartaz {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-5) var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-texto);
      text-align: center;
    }
    .nome {
      font-size: var(--feira-fonte-titulo);
      font-weight: 700;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    .box {
      font-size: var(--feira-fonte-destaque);
    }
    .qr {
      display: block;
      width: min(100%, 90mm);
      aspect-ratio: 1;
    }
    .qr__fundo {
      fill: var(--feira-fundo);
    }
    .qr__modulos {
      fill: var(--feira-texto);
    }
    .instrucao {
      font-size: var(--feira-fonte-destaque);
      font-weight: 600;
    }
    .endereco {
      font-size: var(--feira-fonte-secao);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .aviso {
      font-size: var(--feira-fonte-apoio);
      color: var(--feira-texto-2);
    }
    @media print {
      .cartaz {
        min-height: 270mm;
        justify-content: center;
        gap: 8mm;
        border: none;
        break-after: page;
        break-inside: avoid;
        color: #000;
      }
      .nome {
        font-size: 2.75rem;
      }
      .box,
      .instrucao {
        font-size: 1.75rem;
      }
      .endereco {
        font-size: 1.5rem;
      }
      .aviso {
        font-size: 1rem;
        color: #000;
      }
      .qr {
        width: 90mm;
      }
      .qr__modulos {
        fill: #000;
      }
    }
  `,
})
export class Cartaz {
  private readonly documento = inject(DOCUMENT);

  readonly cartaz = input.required<CartazDaBanca>();

  protected readonly endereco = computed(() =>
    enderecoDaBanca(this.documento.location.origin, this.cartaz().bancaId),
  );
  protected readonly curto = computed(() => enderecoCurto(this.endereco()));
  protected readonly qr = computed(() => desenharQr(this.endereco()));
}
