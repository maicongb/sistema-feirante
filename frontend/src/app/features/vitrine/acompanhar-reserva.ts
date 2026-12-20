import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { AoVivo, CanalAberto } from '../../core/ao-vivo/ao-vivo';
import { AcompanhamentoDaReserva, ApiService, EstadoReserva } from '../../core/http/api.service';
import { paraErroApi } from '../../core/http/erro-api';
import { anotarLeitura } from '../../core/historico/historico-do-cliente';
import { AtualizadoEm } from '../../shared/ui/atualizado-em';
import { Botao } from '../../shared/ui/botao';
import { EstadoVazio } from '../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
import { SeloReserva } from '../../shared/ui/selo-reserva';
import { formatarData, formatarDataHora } from '../../shared/util/data';
import { formatarDinheiro } from '../../shared/util/dinheiro';
import { linkDoBoxNoMapa, linkDoMapa } from '../../shared/util/mapa';
import { EnviarLink } from './enviar-link';

/** Espera máxima pela resposta antes de mostrar a cópia guardada (F2-S9, P-2). */
export const TEMPO_LIMITE_ACOMPANHAMENTO_MS = 8_000;
/** Sem o canal ao vivo (4G ruim, proxy que corta), a tela consulta a cada 8 s enquanto espera o feirante. */
export const CONSULTA_DA_RESERVA_MS = 8_000;
/** Prefixo da cópia guardada no aparelho, uma por código (F2-S9, P-1). */
export const PREFIXO_ACOMPANHAMENTO = 'feira:acompanhamento:';

/** O que a tela diz em cada estado (F2-S9, seção 7). */
export const FRASES_DO_ESTADO: Record<EstadoReserva, string> = {
  PENDENTE: 'O feirante ainda não respondeu. Fique nesta tela: ela muda sozinha quando ele responder.',
  CONFIRMADA: 'O feirante confirmou. Mostre o código na banca na hora de retirar.',
  RECUSADA: 'O feirante não pôde atender esta reserva.',
  EXPIRADA: 'O feirante não respondeu até o fim da feira.',
  CONCLUIDA: 'Reserva retirada na banca.',
  ENCERRADA: 'A feira terminou sem a retirada.',
};

interface CopiaGuardada {
  reserva: AcompanhamentoDaReserva;
  gravadoEm: string;
}

/** Lê a cópia guardada; apaga a que passou de `disponivelAte` (C-8) ou que não se consegue ler. */
export function lerCopia(codigo: string, agora: Date = new Date()): CopiaGuardada | null {
  const chave = PREFIXO_ACOMPANHAMENTO + codigo;
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return null;
    const copia = JSON.parse(bruto) as CopiaGuardada;
    if (!copia?.reserva?.disponivelAte || new Date(copia.reserva.disponivelAte).getTime() <= agora.getTime()) {
      localStorage.removeItem(chave);
      return null;
    }
    return copia;
  } catch {
    apagarCopia(codigo);
    return null;
  }
}

function gravarCopia(reserva: AcompanhamentoDaReserva, agora: Date): void {
  try {
    const copia: CopiaGuardada = { reserva, gravadoEm: agora.toISOString() };
    localStorage.setItem(PREFIXO_ACOMPANHAMENTO + reserva.codigo, JSON.stringify(copia));
  } catch {
    // Sem espaço ou armazenamento bloqueado: a tela segue funcionando, só não guarda a cópia.
  }
}

function apagarCopia(codigo: string): void {
  try {
    localStorage.removeItem(PREFIXO_ACOMPANHAMENTO + codigo);
  } catch {
    // Nada a fazer.
  }
}

/** Apaga as cópias de outras reservas que já passaram do prazo, para não acumular no aparelho. */
function limparCopiasVencidas(agora: Date): void {
  try {
    const chaves: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const chave = localStorage.key(i);
      if (chave?.startsWith(PREFIXO_ACOMPANHAMENTO)) chaves.push(chave);
    }
    for (const chave of chaves) lerCopia(chave.slice(PREFIXO_ACOMPANHAMENTO.length), agora);
  } catch {
    // Nada a fazer.
  }
}

/**
 * T-C4: o cliente acompanha a reserva pelo link com o código (US-49, F2-S9). Sem login, sem nome e sem
 * telefone na tela. A última leitura fica guardada no aparelho até o link vencer (C-8), para a tela abrir
 * com rede ruim mostrando "Atualizado em". Atualiza sozinha enquanto a reserva espera resposta ou pagamento: o
 * servidor avisa pelo canal ao vivo (C-12 revista, docs/reservas-ao-vivo.md) e a tela busca de novo a situação.
 * Pix da banca (docs/pix-da-banca.md): na reserva confirmada, o cliente copia a chave ou o Pix com valor e paga pelo
 * app do banco. A cópia guardada não mostra o Pix: a chave pode ter mudado (C-7).
 */
@Component({
  selector: 'app-acompanhar-reserva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, EnviarLink, EstadoVazio, FaixaAviso, FaixaConexao, Icone, RouterLink, SeloReserva],
  template: `
    <app-faixa-conexao />
    <main class="tela">
      <a class="voltar" routerLink="/">Voltar para a vitrine</a>
      @if (reserva(); as r) {
        <h1>Sua reserva</h1>
        @if (gravadoEm(); as momento) {
          <app-atualizado-em [momento]="momento" />
        }
        @if (erro(); as mensagem) {
          <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        }
        @if (r.feiraCancelada) {
          <app-faixa-aviso variante="erro">A feira deste dia foi cancelada. Fale com a banca para combinar a retirada.</app-faixa-aviso>
        }
        <p class="codigo" aria-label="Código da reserva">{{ r.codigo }}</p>
        <div class="situacao" aria-live="polite">
          <app-selo-reserva [estado]="r.estado" />
          <p>{{ frase() }}</p>
        </div>
        <dl class="dados">
          <dt>Banca</dt>
          <dd>{{ r.banca.nome }}</dd>
          <dt>Retirada</dt>
          <dd>{{ formatarData(r.diaFeira) }} às {{ r.retiradaHorario }}</dd>
          @if (r.local; as l) {
            <dt>Onde</dt>
            <dd>
              {{ l.nome }}{{ l.endereco ? ', ' + l.endereco : '' }}
              @if (l.endereco; as endereco) {
                <a class="mapa" [href]="mapa(endereco)" target="_blank" rel="noopener">Ver no mapa <span class="oculto">({{ l.nome }})</span></a>
              }
            </dd>
          }
          @if (r.boxes?.length) {
            <dt>{{ r.boxes!.length > 1 ? 'Boxes' : 'Box' }}</dt>
            @for (box of r.boxes!; track $index) {
              <dd>
                {{ box.numero }} · {{ box.setor }}
                @if (linkDoBox(box); as ver) {
                  <a class="mapa" [href]="ver" target="_blank" rel="noopener">Ver o box no mapa <span class="oculto">(box {{ box.numero }})</span></a>
                }
              </dd>
            }
          }
          <dt>Itens</dt>
          @for (i of r.itens; track $index) {
            <dd>{{ i.quantidade }} de {{ i.nome }}@if (i.subtotal != null) {: {{ dinheiro(i.subtotal) }} }</dd>
          }
          @if (r.somaDosItens != null && !r.pix?.valor) {
            <dt>{{ r.itensSemPreco ? 'Soma dos itens com preço' : 'Total estimado' }}</dt>
            <dd>{{ dinheiro(r.somaDosItens) }}</dd>
          }
        </dl>
        @if (r.pagamentoRecebido) {
          <app-faixa-aviso variante="sucesso">A banca recebeu o seu pagamento.</app-faixa-aviso>
        } @else if (r.pix; as pix) {
          @if (gravadoEm()) {
            <app-faixa-aviso variante="info">Para pagar por Pix, toque em Atualizar com internet.</app-faixa-aviso>
          } @else {
            <section class="pix" aria-labelledby="pix-titulo">
              <h2 id="pix-titulo">Pagar por Pix (opcional)</h2>
              @if (pix.valor; as valor) {
                <p>Valor combinado com a banca: <strong>{{ dinheiro(valor) }}</strong></p>
              }
              <p>
                Confira no app do banco se o nome é <strong>{{ pix.titular }}</strong>. Na mensagem do Pix, escreva o
                código {{ r.codigo }}.
              </p>
              @if (pix.copiaECola; as codigo) {
                <button appBotao type="button" (click)="copiar(codigo, 'PIX')">
                  <app-icone nome="copiar" /> Copiar Pix com valor
                </button>
              }
              <p class="chave" aria-label="Chave Pix">{{ pix.chave }}</p>
              <button appBotao [variante]="pix.copiaECola ? 'secundario' : 'principal'" type="button" (click)="copiar(pix.chave, 'CHAVE')">
                <app-icone nome="copiar" /> {{ pix.copiaECola ? 'Copiar só a chave Pix' : 'Copiar chave Pix' }}
              </button>
              <p class="confirmacao" role="status">{{ confirmacao() }}</p>
              @if (copiaFalhou()) {
                <app-faixa-aviso variante="alerta">Não foi possível copiar. Toque e segure o texto para copiar.</app-faixa-aviso>
                @if (pix.copiaECola; as codigo) {
                  <p class="codigo-pix" aria-label="Pix Copia e Cola">{{ codigo }}</p>
                }
              }
              <p class="apoio">A banca confere o extrato e marca aqui quando receber. Pode levar um tempo.</p>
            </section>
          }
        }
        <p class="validade">Este link funciona até {{ formatarDataHora(r.disponivelAte) }}.</p>
        <app-enviar-link
          [codigo]="r.codigo"
          [banca]="r.banca.nome"
          [diaFeira]="r.diaFeira"
          [retiradaHorario]="r.retiradaHorario"
        />
        <div class="tela__acoes">
          <button
            appBotao
            variante="principal"
            type="button"
            [carregando]="carregando()"
            textoCarregando="Atualizando..."
            (click)="atualizar()"
          >
            {{ erro() ? 'Tentar de novo' : 'Atualizar' }}
          </button>
          <a appBotao variante="secundario" [routerLink]="['/bancas', r.banca.id]">Ver a banca</a>
          <a appBotao variante="secundario" routerLink="/minhas-reservas">Minhas reservas</a>
        </div>
      } @else if (naoEncontrada()) {
        <h1>Sua reserva</h1>
        <app-estado-vazio texto="Reserva não encontrada">
          <p>O link pode estar errado, ou a reserva tem mais de 30 dias.</p>
          <a appBotao variante="secundario" routerLink="/">Ver a vitrine</a>
        </app-estado-vazio>
      } @else if (erro(); as mensagem) {
        <h1>Sua reserva</h1>
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <div class="tela__acoes">
          <button
            appBotao
            variante="principal"
            type="button"
            [carregando]="carregando()"
            textoCarregando="Atualizando..."
            (click)="atualizar()"
          >
            Tentar de novo
          </button>
        </div>
      } @else {
        <p role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .mapa {
      display: inline-block;
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .codigo {
      margin: 0;
      padding: var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      font-size: var(--feira-fonte-destaque);
      font-weight: 700;
      letter-spacing: 0.2em;
      text-align: center;
    }
    .situacao {
      display: grid;
      gap: var(--feira-espaco-2);
      justify-items: start;
    }
    .situacao p,
    .validade {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .validade {
      color: var(--feira-texto-2);
      font-size: var(--feira-fonte-apoio);
    }
    .dados {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-1);
      margin: 0;
    }
    dt {
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--feira-espaco-2);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .tela__acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .pix {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .pix p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .chave,
    .codigo-pix {
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      font-weight: 700;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .codigo-pix {
      font-family: monospace;
      font-weight: 400;
    }
    .confirmacao {
      color: var(--feira-sucesso);
      font-weight: 700;
    }
    .confirmacao:empty {
      display: none;
    }
  `,
})
export class AcompanharReserva {
  private readonly api = inject(ApiService);

  /** Parâmetro da rota (`withComponentInputBinding`). */
  readonly codigo = input.required<string>();

  protected readonly reserva = signal<AcompanhamentoDaReserva | null>(null);
  /** Preenchido só quando a tela mostra a cópia guardada, não a resposta de agora. */
  protected readonly gravadoEm = signal<Date | null>(null);
  protected readonly naoEncontrada = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly carregando = signal(false);
  protected readonly frase = computed(() => {
    const r = this.reserva();
    return r ? FRASES_DO_ESTADO[r.estado] : '';
  });
  protected readonly formatarData = formatarData;
  protected readonly formatarDataHora = formatarDataHora;
  protected readonly mapa = linkDoMapa;
  protected readonly linkDoBox = linkDoBoxNoMapa;
  protected readonly dinheiro = formatarDinheiro;
  protected readonly confirmacao = signal('');
  protected readonly copiaFalhou = signal(false);

  /** Nunca diz "copiado" sem ter copiado: sem permissão do aparelho, mostra o texto para selecionar. */
  protected async copiar(texto: string, oQue: 'CHAVE' | 'PIX'): Promise<void> {
    this.confirmacao.set('');
    this.copiaFalhou.set(false);
    try {
      await navigator.clipboard.writeText(texto);
      this.confirmacao.set(
        oQue === 'PIX'
          ? 'Pix com valor copiado. No app do banco, escolha Pix Copia e Cola e cole.'
          : 'Chave Pix copiada. No app do banco, escolha pagar com chave Pix e cole.',
      );
    } catch {
      this.copiaFalhou.set(true);
    }
  }

  /** Só enquanto a reserva ainda espera resposta do feirante ou o pagamento dele (os outros estados não mudam mais). */
  private readonly esperandoMudanca = computed(() => {
    const r = this.reserva();
    if (!r) {
      return true; // ainda carregando: o canal já pode abrir
    }
    return r.estado === 'PENDENTE' || (r.estado === 'CONFIRMADA' && !r.pagamentoRecebido);
  });
  private canal: CanalAberto | null = null;
  private canalDoCodigo: string | null = null;
  private buscandoEmSilencio = false;

  constructor() {
    const aoVivo = inject(AoVivo);
    inject(DestroyRef).onDestroy(() => this.canal?.fechar());
    effect(() => {
      const codigo = this.codigo();
      untracked(() => {
        const normalizado = normalizar(codigo);
        limparCopiasVencidas(new Date());
        const copia = lerCopia(normalizado);
        this.reserva.set(copia?.reserva ?? null);
        this.gravadoEm.set(copia ? new Date(copia.gravadoEm) : null);
        this.naoEncontrada.set(false);
        this.erro.set(null);
        void this.carregar(normalizado);
      });
    });
    // O canal abre enquanto há o que esperar e fecha nos estados finais. O aviso não leva dado: a tela busca de novo.
    effect(() => {
      const codigo = normalizar(this.codigo());
      const precisa = this.esperandoMudanca() && !this.naoEncontrada();
      untracked(() => {
        if (precisa && (!this.canal || this.canalDoCodigo !== codigo)) {
          this.canal?.fechar();
          this.canalDoCodigo = codigo;
          this.canal = aoVivo.abrir({
            url: `/api/v1/public/reservas/${encodeURIComponent(codigo)}/eventos`,
            comToken: false,
            aoBuscar: () => void this.carregar(codigo, true),
            consultaMs: CONSULTA_DA_RESERVA_MS,
            jitterMs: 1_000,
          });
        } else if (!precisa && this.canal) {
          this.canal.fechar();
          this.canal = null;
          this.canalDoCodigo = null;
        }
      });
    });
  }

  protected atualizar(): void {
    void this.carregar(normalizar(this.codigo()));
  }

  /**
   * `emSilencio`: busca disparada pelo canal ao vivo. Não acende o "Atualizando..." do botão e, se falhar, deixa a
   * tela como está (a cópia guardada e o "Atualizado em" já dizem a verdade); o próximo aviso tenta de novo.
   */
  private async carregar(codigo: string, emSilencio = false): Promise<void> {
    if (this.carregando() || this.buscandoEmSilencio) return;
    if (emSilencio) {
      this.buscandoEmSilencio = true;
    } else {
      this.carregando.set(true);
    }
    try {
      const reserva = await firstValueFrom(
        this.api.acompanharReserva(codigo).pipe(timeout(TEMPO_LIMITE_ACOMPANHAMENTO_MS)),
      );
      gravarCopia(reserva, new Date());
      // HC-1 e HC-16: a leitura atualiza a linha de "Minhas reservas" (ou devolve a reserva à lista).
      anotarLeitura(reserva);
      this.reserva.set(reserva);
      this.gravadoEm.set(null);
      this.naoEncontrada.set(false);
      this.erro.set(null);
      this.semConexao.set(false);
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.status === 404) {
        apagarCopia(codigo);
        this.reserva.set(null);
        this.gravadoEm.set(null);
        this.naoEncontrada.set(true);
        this.erro.set(null);
        return;
      }
      if (emSilencio) {
        return; // a tela segue como está; o próximo aviso (ou o botão "Atualizar") tenta de novo
      }
      const copia = lerCopia(codigo);
      if (copia) {
        this.reserva.set(copia.reserva);
        this.gravadoEm.set(new Date(copia.gravadoEm));
      }
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.mensagem);
    } finally {
      this.carregando.set(false);
      this.buscandoEmSilencio = false;
    }
  }
}

/** Mesma regra do servidor: tira espaços e põe em maiúsculas (o cliente pode digitar o link à mão). */
function normalizar(codigo: string): string {
  return (codigo ?? '').trim().toUpperCase();
}
