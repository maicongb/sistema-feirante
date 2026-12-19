import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import {
  Removidas,
  ReservaNoHistorico,
  anotarLeitura,
  devolverAoHistorico,
  estaAberta,
  lerHistorico,
  limparHistorico,
  linkDaReserva,
  linkVencido,
  marcarLinkVencido,
  podeMudar,
  tirarDoHistorico,
} from '../../core/historico/historico-do-cliente';
import { ApiService } from '../../core/http/api.service';
import { paraErroApi } from '../../core/http/erro-api';
import { Botao } from '../../shared/ui/botao';
import { DialogoConfirmacao } from '../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
import { SeloReserva } from '../../shared/ui/selo-reserva';
import { formatarData, formatarDataHora } from '../../shared/util/data';
import { formatarDinheiro } from '../../shared/util/dinheiro';

/** HC-15: por quanto tempo a faixa mostra "Desfazer". */
export const TEMPO_DO_DESFAZER_MS = 10_000;
/** Espera por resposta de cada reserva ao atualizar a lista. */
const TEMPO_LIMITE_MS = 8_000;
/**
 * HC-5: no máximo tantas consultas por vez (as mais novas primeiro). A consulta pública aceita 20 por minuto por IP;
 * a lista não gasta mais da metade disso, para sobrar para a página "Sua reserva".
 */
export const CONSULTAS_POR_VEZ = 10;

/** HC-9: iPhone ou iPad no navegador, fora do app na tela de início. */
export function noIphoneForaDaTelaDeInicio(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent ?? '';
  const ios =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
  if (!ios) {
    return false;
  }
  const naTelaDeInicio =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  return !naTelaDeInicio;
}

function plural(n: number, um: string, varios: string): string {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

/**
 * "Minhas reservas" (docs/plano-historico-do-cliente.md): a lista das reservas feitas neste celular, sem login.
 * Tudo mora no aparelho; ao abrir, só as que ainda podem mudar são consultadas, uma a uma, no endereço público que
 * já existe (HC-5). Tirar da lista e limpar não falam com o servidor e não cancelam nada (seção 10, HC-13).
 */
@Component({
  selector: 'app-minhas-reservas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Botao,
    DialogoConfirmacao,
    EstadoVazio,
    FaixaAviso,
    FaixaConexao,
    Icone,
    RouterLink,
    SeloReserva,
  ],
  template: `
    <app-faixa-conexao />
    <main class="tela">
      <a class="voltar" routerLink="/">Voltar para a vitrine</a>
      <h1>Minhas reservas</h1>
      <p class="apoio">
        As reservas feitas neste celular ficam aqui por 6 meses. Não aparecem nome nem telefone.
      </p>
      @if (iphone) {
        <app-faixa-aviso variante="alerta">
          No iPhone, adicione o app à tela de início para não perder este histórico.
        </app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{
          mensagem
        }}</app-faixa-aviso>
      }
      <div class="desfazer" role="status" aria-live="polite">
        @if (desfazer(); as d) {
          <app-faixa-aviso variante="info">
            {{ d.texto }}
            <button type="button" class="botao-desfazer" (click)="desfazerAgora()">Desfazer</button>
          </app-faixa-aviso>
        }
      </div>
      @if (reservas().length) {
        <ul class="lista">
          @for (r of reservas(); track r.codigo) {
            <li class="reserva">
              <div class="topo">
                <span class="data">{{ formatarData(r.diaFeira) }} às {{ r.retiradaHorario }}</span>
                <app-selo-reserva [estado]="r.estado" />
              </div>
              <p class="banca">{{ r.banca.nome }}</p>
              @if (r.local; as l) {
                <p>{{ l.nome }}</p>
              }
              @for (box of r.boxesDoDia ?? []; track $index) {
                <p>Box no dia da reserva: {{ box.numero }} · {{ box.setor }}</p>
              }
              @if (r.itens.length) {
                <p class="apoio">{{ textoDosItens(r) }}</p>
              }
              @if (valor(r); as v) {
                <p>{{ v }}</p>
              }
              @if (r.pagamentoRecebido) {
                <p class="pago"><app-icone nome="confere" /> Pagamento recebido</p>
              }
              @if (r.feiraCancelada) {
                <p class="aviso">A feira deste dia foi cancelada.</p>
              }
              <p class="codigo">
                Código <strong>{{ r.codigo }}</strong>
              </p>
              <div class="acoes">
                @if (vencido(r)) {
                  <p class="apoio">Link vencido</p>
                } @else {
                  <a appBotao variante="principal" [routerLink]="['/reserva', r.codigo]">
                    Ver a reserva <span class="oculto">{{ r.codigo }}</span>
                  </a>
                }
                <button appBotao variante="secundario" type="button" (click)="pedirParaTirar(r)">
                  Tirar da lista <span class="oculto">a reserva {{ r.codigo }}</span>
                </button>
              </div>
            </li>
          }
        </ul>
        <div class="tela__acoes">
          @if (temParaAtualizar()) {
            <button
              appBotao
              variante="secundario"
              type="button"
              [carregando]="atualizando()"
              textoCarregando="Atualizando..."
              (click)="atualizar()"
            >
              Atualizar
            </button>
          }
          <button appBotao variante="perigo" type="button" (click)="limpando.set(true)">
            Limpar o histórico
          </button>
        </div>
      } @else {
        <app-estado-vazio texto="Nenhuma reserva neste celular">
          <p>Quando você reservar numa banca, a reserva aparece aqui.</p>
          <a appBotao variante="secundario" routerLink="/">Ver a vitrine</a>
        </app-estado-vazio>
      }
    </main>

    @if (paraTirar(); as r) {
      <app-dialogo-confirmacao
        titulo="Tirar da lista?"
        [texto]="
          'Tirar a reserva ' +
          r.codigo +
          ' da lista? Ela continua valendo na banca. Sem a lista, você só acha a reserva pelo código ou pelo link.'
        "
        rotuloConfirmar="Tirar da lista"
        rotuloCancelar="Voltar"
        (confirmada)="tirar(r)"
        (cancelar)="paraTirar.set(null)"
      >
        <button appBotao variante="secundario" type="button" (click)="copiarLink(r.codigo)">
          <app-icone nome="copiar" /> Copiar link
        </button>
        <p class="confirmacao" role="status">{{ copiado() }}</p>
        @if (copiaFalhou()) {
          <p class="link">{{ link(r.codigo) }}</p>
        }
      </app-dialogo-confirmacao>
    }

    @if (limpando()) {
      <app-dialogo-confirmacao
        titulo="Limpar o histórico?"
        [texto]="textoDoLimpar()"
        rotuloConfirmar="Apagar tudo"
        rotuloCancelar="Voltar"
        variante="perigo"
        (confirmada)="limpar(false)"
        (cancelar)="limpando.set(false)"
      >
        @if (abertas() > 0 && abertas() < reservas().length) {
          <button appBotao variante="principal" type="button" (click)="limpar(true)">
            Só as terminadas
          </button>
        }
      </app-dialogo-confirmacao>
    }
  `,
  styles: `
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .reserva {
      display: grid;
      gap: var(--feira-espaco-1);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .reserva p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .topo {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      align-items: center;
      justify-content: space-between;
    }
    .data,
    .banca {
      font-weight: 700;
    }
    .codigo strong {
      letter-spacing: 0.1em;
    }
    .pago {
      display: flex;
      gap: var(--feira-espaco-1);
      align-items: center;
      color: var(--feira-sucesso);
      font-weight: 700;
    }
    .aviso {
      color: var(--feira-erro);
      font-weight: 600;
    }
    .acoes,
    .tela__acoes {
      display: grid;
      gap: var(--feira-espaco-2);
      margin-top: var(--feira-espaco-2);
    }
    .desfazer:empty {
      display: none;
    }
    .botao-desfazer {
      min-height: var(--feira-alvo);
      margin-left: var(--feira-espaco-2);
      padding: 0 var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid currentColor;
      border-radius: var(--feira-raio);
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .confirmacao {
      margin: 0;
      color: var(--feira-sucesso);
      font-weight: 700;
    }
    .confirmacao:empty {
      display: none;
    }
    .link {
      margin: 0;
      font-weight: 700;
      overflow-wrap: anywhere;
      user-select: all;
    }
  `,
})
export class MinhasReservas {
  private readonly api = inject(ApiService);

  protected readonly reservas = signal<ReservaNoHistorico[]>(lerHistorico());
  protected readonly atualizando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly paraTirar = signal<ReservaNoHistorico | null>(null);
  protected readonly limpando = signal(false);
  protected readonly desfazer = signal<{ texto: string; removidas: Removidas } | null>(null);
  protected readonly copiado = signal('');
  protected readonly copiaFalhou = signal(false);
  protected readonly iphone = noIphoneForaDaTelaDeInicio();
  protected readonly formatarData = formatarData;
  protected readonly formatarDataHora = formatarDataHora;
  protected readonly link = linkDaReserva;
  private relogioDoDesfazer: ReturnType<typeof setTimeout> | null = null;

  protected readonly abertas = computed(() => this.reservas().filter((r) => estaAberta(r)).length);
  protected readonly temParaAtualizar = computed(() => this.reservas().some((r) => podeMudar(r)));
  protected readonly textoDoLimpar = computed(() => {
    const total = this.reservas().length;
    const abertas = this.abertas();
    if (abertas === 0) {
      return `Apagar ${total === 1 ? 'a reserva' : `as ${total} reservas`} deste celular? Isso não cancela nenhuma reserva.`;
    }
    const resto =
      abertas < total ? ' Apagar só as terminadas ou tudo?' : ' Apagar tudo mesmo assim?';
    return (
      `Você tem ${plural(abertas, 'reserva ainda aberta', 'reservas ainda abertas')}.${resto} ` +
      'Isso não cancela nenhuma reserva: elas continuam valendo na banca.'
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pararDesfazer());
    void this.atualizar();
  }

  protected vencido(r: ReservaNoHistorico): boolean {
    return linkVencido(r);
  }

  protected textoDosItens(r: ReservaNoHistorico): string {
    return r.itens.map((i) => `${i.quantidade} de ${i.nome}`).join(', ');
  }

  /** P-3: o valor que o feirante pôs, ou a soma dos itens com preço. */
  protected valor(r: ReservaNoHistorico): string | null {
    if (r.valorCombinado != null) {
      return `Valor combinado: ${formatarDinheiro(r.valorCombinado)}`;
    }
    if (r.somaDosItens != null) {
      const rotulo = r.itensSemPreco ? 'Soma dos itens com preço' : 'Total estimado';
      return `${rotulo}: ${formatarDinheiro(r.somaDosItens)}`;
    }
    return null;
  }

  /** HC-5: consulta só as que ainda podem mudar, cada uma no endereço público de sempre. */
  protected async atualizar(): Promise<void> {
    if (this.atualizando()) {
      return;
    }
    const alvo = this.reservas()
      .filter((r) => podeMudar(r))
      .slice(0, CONSULTAS_POR_VEZ);
    if (!alvo.length) {
      return;
    }
    this.atualizando.set(true);
    this.erro.set(null);
    this.semConexao.set(false);
    let semRede = 0;
    let falhas = 0;
    await Promise.all(
      alvo.map(async (r) => {
        try {
          const leitura = await firstValueFrom(
            this.api.acompanharReserva(r.codigo).pipe(timeout(TEMPO_LIMITE_MS)),
          );
          anotarLeitura(leitura);
        } catch (e) {
          const erro = paraErroApi(e);
          if (erro.status === 404) {
            marcarLinkVencido(r.codigo);
          } else if (erro.semConexao) {
            semRede++;
          } else {
            falhas++;
          }
        }
      }),
    );
    this.reservas.set(lerHistorico());
    if (semRede) {
      this.semConexao.set(true);
      this.erro.set('Sem conexão. A lista mostra a última situação guardada.');
    } else if (falhas) {
      this.erro.set(
        'Não foi possível atualizar todas agora. Toque em Atualizar para tentar de novo.',
      );
    }
    this.atualizando.set(false);
  }

  /** HC-12: a terminada sai na hora; a aberta pergunta antes, com o código e "Copiar link". */
  protected pedirParaTirar(r: ReservaNoHistorico): void {
    if (estaAberta(r)) {
      this.copiado.set('');
      this.copiaFalhou.set(false);
      this.paraTirar.set(r);
    } else {
      this.tirar(r);
    }
  }

  protected tirar(r: ReservaNoHistorico): void {
    this.paraTirar.set(null);
    const removidas = tirarDoHistorico([r.codigo]);
    this.reservas.set(lerHistorico());
    this.mostrarDesfazer('Reserva tirada da lista.', removidas);
  }

  protected limpar(soTerminadas: boolean): void {
    this.limpando.set(false);
    const removidas = limparHistorico(soTerminadas);
    this.reservas.set(lerHistorico());
    this.mostrarDesfazer(
      soTerminadas ? 'Reservas terminadas apagadas.' : 'Histórico apagado.',
      removidas,
    );
  }

  /** HC-15: devolve exatamente o que saiu, enquanto a faixa está na tela. */
  protected desfazerAgora(): void {
    const d = this.desfazer();
    this.pararDesfazer();
    if (d) {
      devolverAoHistorico(d.removidas);
      this.reservas.set(lerHistorico());
    }
  }

  protected async copiarLink(codigo: string): Promise<void> {
    this.copiado.set('');
    this.copiaFalhou.set(false);
    try {
      await navigator.clipboard.writeText(linkDaReserva(codigo));
      this.copiado.set('Link copiado.');
    } catch {
      this.copiaFalhou.set(true);
    }
  }

  private mostrarDesfazer(texto: string, removidas: Removidas): void {
    this.pararDesfazer();
    if (!removidas.reservas.length) {
      return;
    }
    this.desfazer.set({ texto, removidas });
    this.relogioDoDesfazer = setTimeout(() => this.pararDesfazer(), TEMPO_DO_DESFAZER_MS);
  }

  private pararDesfazer(): void {
    if (this.relogioDoDesfazer) {
      clearTimeout(this.relogioDoDesfazer);
      this.relogioDoDesfazer = null;
    }
    this.desfazer.set(null);
  }
}
