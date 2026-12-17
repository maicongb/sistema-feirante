import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import qrcode from 'qrcode-generator';
import { CartazDaBanca, DiaDoCartaz, FolhaDoCartaz } from '../../core/http/api.service';
import { formatarData } from '../../shared/util/data';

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

/** ISO: 1 = segunda ... 7 = domingo, no plural, como se fala da feira ("às quintas"). */
const DIAS_NO_PLURAL = ['Segundas', 'Terças', 'Quartas', 'Quintas', 'Sextas', 'Sábados', 'Domingos'];

function juntar(partes: string[], separador = ', '): string {
  if (partes.length <= 1) {
    return partes.join('');
  }
  return separador === ', ' ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes.join(separador);
}

function minuscula(texto: string): string {
  return texto.charAt(0).toLocaleLowerCase('pt-BR') + texto.slice(1);
}

/**
 * Os dias da folha numa linha: "Segundas e quintas"; com data, como na página da banca: "Quintas, a partir de
 * 05/01/2027" e "Segundas; quintas, até 31/01/2027". Vazio quando a folha não tem dia.
 */
export function textoDosDias(dias: DiaDoCartaz[]): string {
  const comData = dias.some((d) => d.desde || d.ate);
  const partes = dias.map((d, i) => {
    let nome = DIAS_NO_PLURAL[d.diaSemana - 1] ?? '';
    if (i > 0) {
      nome = minuscula(nome);
    }
    if (d.desde && d.ate) {
      return `${nome}, de ${formatarData(d.desde)} até ${formatarData(d.ate)}`;
    }
    if (d.desde) {
      return `${nome}, a partir de ${formatarData(d.desde)}`;
    }
    return d.ate ? `${nome}, até ${formatarData(d.ate)}` : nome;
  });
  return comData ? juntar(partes, '; ') : juntar(partes);
}

/**
 * Linha "Também" em letra pequena (Q-2): os outros lugares da banca, com os dias de lá, sem box nem data
 * ("Também: quintas, Estacionamento de Samambaia; Feira do Guará"). Vazio quando a banca tem um lugar só.
 */
export function textoTambem(folhas: FolhaDoCartaz[], atual: FolhaDoCartaz): string {
  const outros = folhas
    .filter((f) => f !== atual && f.local && f.local !== atual.local)
    .map((f) => {
      const dias = juntar(f.dias.map((d) => minuscula(DIAS_NO_PLURAL[d.diaSemana - 1] ?? '')));
      return dias ? `${dias}, ${f.local}` : `${f.local}`;
    });
  return outros.length ? `Também: ${outros.join('; ')}` : '';
}

/** As folhas da banca; sem folhas na resposta (versão antiga), uma só com todos os boxes. */
export function folhasDe(c: CartazDaBanca): FolhaDoCartaz[] {
  return c.folhas?.length ? c.folhas : [{ dias: [], boxes: c.boxes }];
}

/** Rótulo da escolha que mostra as folhas de todos os lugares. */
export const TODOS_OS_LUGARES = 'Todos os lugares';

/** Os lugares das folhas, sem repetir, na ordem em que aparecem (feirante: a da semana; Diretoria: a das bancas). */
export function lugaresDas(cartazes: CartazDaBanca[]): string[] {
  const lugares = new Set<string>();
  for (const c of cartazes) {
    for (const f of folhasDe(c)) {
      if (f.local) {
        lugares.add(f.local);
      }
    }
  }
  return [...lugares];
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
 * Uma folha do cartaz da banca (US-42), do tamanho de uma folha A4 na impressão: nome, dias e lugar, box e setor
 * daquele lugar, QR Code, endereço curto, os outros lugares da banca e o aviso de banca fora da vitrine em letra
 * menor. Uma folha por lugar (docs/plano-cartaz-varios-lugares.md); todas com o mesmo QR. Preto sobre branco; a tela
 * que o usa cuida dos botões.
 */
@Component({
  selector: 'app-cartaz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="cartaz" [attr.aria-label]="'Cartaz da banca ' + cartaz().nome + (atual().local ? ', ' + atual().local : '')">
      <p class="nome">{{ cartaz().nome }}</p>
      @if (dias(); as texto) {
        <p class="dias">{{ texto }}</p>
      }
      @if (atual().local; as lugar) {
        <p class="local">{{ lugar }}</p>
      }
      @for (box of atual().boxes; track $index) {
        <p class="box"><strong>Box {{ box.numero }}</strong> · {{ box.setor }}</p>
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
      @if (tambem(); as texto) {
        <p class="tambem">{{ texto }}</p>
      }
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
    .dias,
    .box {
      font-size: var(--feira-fonte-destaque);
    }
    .dias {
      font-weight: 700;
    }
    .local {
      font-size: var(--feira-fonte-secao);
      overflow-wrap: anywhere;
    }
    .tambem {
      font-size: var(--feira-fonte-apoio);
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
      .dias,
      .box,
      .instrucao {
        font-size: 1.75rem;
      }
      .local,
      .endereco {
        font-size: 1.5rem;
      }
      .tambem {
        font-size: 1.125rem;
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
  /** A folha (o lugar) a desenhar; sem ela, a primeira da banca. */
  readonly folha = input<FolhaDoCartaz | undefined>(undefined);

  protected readonly atual = computed<FolhaDoCartaz>(
    () => this.folha() ?? folhasDe(this.cartaz())[0],
  );
  protected readonly dias = computed(() => textoDosDias(this.atual().dias));
  protected readonly tambem = computed(() => textoTambem(folhasDe(this.cartaz()), this.atual()));

  protected readonly endereco = computed(() =>
    enderecoDaBanca(this.documento.location.origin, this.cartaz().bancaId),
  );
  protected readonly curto = computed(() => enderecoCurto(this.endereco()));
  protected readonly qr = computed(() => desenharQr(this.endereco()));
}
