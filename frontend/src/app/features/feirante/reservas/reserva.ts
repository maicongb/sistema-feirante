import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { AcaoDeReserva, ApiService, ReservaDoFeirante } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_RESERVAS } from '../../../core/offline/armazenamento-local';
import { podarReservasVencidas } from '../../../core/offline/retencao';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { SeloFila } from '../../../shared/ui/selo-fila';
import { SeloReserva } from '../../../shared/ui/selo-reserva';
import { formatarData, formatarDataHora } from '../../../shared/util/data';
import { formatarDinheiro, lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { apenasDigitos, formatarTelefoneGuardado } from '../../../shared/util/telefone';
import { AVISO_DA_RESERVA } from './aviso-da-reserva';

/**
 * T-F8: uma reserva da banca (US-32 e US-34). Confirmar, recusar e marcar como retirada passam pela fila de
 * envio: sem rede o estado novo aparece como provisório, com o selo "Pendente de envio". "Avisar cliente no
 * WhatsApp" só aparece depois que o servidor confirmou, porque a mensagem vem dele.
 * Pix da banca (docs/pix-da-banca.md): o valor do Pix e "Marcar como paga" ficam fora da fila, só com conexão (C-4).
 */
@Component({
  selector: 'app-reserva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, Campo, DialogoConfirmacao, EstadoVazio, FaixaAviso, Icone, RouterLink, SeloFila, SeloReserva],
  template: `
    <main class="tela">
      <a class="voltar" routerLink="/reservas">Voltar para as reservas</a>
      @if (guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      @if (reserva(); as r) {
        <h1>Reserva {{ r.codigo }}</h1>
        <div class="selos">
          <app-selo-reserva [estado]="estado()" />
          @switch (fila.seloReserva(r.id)) {
            @case ('pendente') {
              <app-selo-fila estado="pendente" />
            }
            @case ('enviado') {
              <app-selo-fila estado="enviado" />
            }
          }
        </div>
        @if (r.aviso) {
          <app-faixa-aviso variante="erro">{{ avisos[r.aviso] }}</app-faixa-aviso>
        }
        <dl class="dados">
          <dt>Retirada</dt>
          <dd>{{ formatarData(r.diaFeira) }} às {{ r.retiradaHorario }}</dd>
          @if (r.local; as l) {
            <dt>Onde</dt>
            <dd>{{ l.nome }}{{ l.endereco ? ', ' + l.endereco : '' }}</dd>
          }
          <dt>Cliente</dt>
          <dd>{{ r.clienteNome ?? 'Dados apagados (30 dias)' }}</dd>
          @if (r.clienteTelefone) {
            <dt>Telefone</dt>
            <dd>{{ telefone(r) }}</dd>
          }
          @if (r.observacao) {
            <dt>Observação</dt>
            <dd>{{ r.observacao }}</dd>
          }
        </dl>
        <section aria-labelledby="titulo-itens">
          <h2 id="titulo-itens">Itens</h2>
          <ul class="itens">
            @for (i of r.itens; track $index) {
              <li>{{ i.quantidade }} de {{ i.nome }}@if (i.subtotal != null) {: {{ dinheiro(i.subtotal) }} }</li>
            }
          </ul>
          @if (r.somaDosItens != null) {
            <p class="soma">
              <span>{{ r.itensSemPreco ? 'Soma dos itens com preço' : 'Soma dos itens' }}: <strong>{{ dinheiro(r.somaDosItens) }}</strong></span>
              @if (r.itensSemPreco) {
                <span class="apoio">{{ r.itensSemPreco === 1 ? '1 item não tem preço em número: some você.' : r.itensSemPreco + ' itens não têm preço em número: some você.' }}</span>
              }
            </p>
          }
        </section>
        @if (fila.seloReserva(r.id) === 'falhou') {
          <div class="falhou" role="alert">
            <p class="motivo">{{ fila.motivoDaFalhaReserva(r.id) }}</p>
            <button appBotao variante="perigo" type="button" (click)="fila.tentarDeNovoReserva(r.id)">
              <app-icone nome="exclamacao" /> Falhou. Toque para tentar de novo
            </button>
            <button appBotao variante="secundario" type="button" (click)="fila.descartarReserva(r.id)">Descartar</button>
          </div>
        }
        @if (estado() === 'EXPIRADA') {
          <app-faixa-aviso variante="info">Esta reserva expirou: a feira fechou sem resposta.</app-faixa-aviso>
        } @else if (estado() === 'ENCERRADA') {
          <app-faixa-aviso variante="info">Esta reserva foi encerrada ao fim da feira.</app-faixa-aviso>
        }
        @if (pagamentoVisivel()) {
          <section class="pagamento" aria-labelledby="titulo-pagamento">
            <h2 id="titulo-pagamento">Pagamento por Pix</h2>
            @if (atual()?.pagoEm; as pagoEm) {
              <app-faixa-aviso variante="sucesso">
                Paga{{ atual()?.valorPix ? ' (' + dinheiro(atual()!.valorPix!) + ')' : '' }}. Marcada em
                {{ formatarDataHora(pagoEm) }}.
              </app-faixa-aviso>
              <button appBotao variante="secundario" type="button" [carregando]="pagando()" (click)="marcarPaga(false)">
                Desfazer: não recebi
              </button>
            } @else {
              @if (temPix() === false) {
                <app-faixa-aviso variante="info">
                  Cadastre a chave Pix da banca para o cliente pagar pelo app do banco.
                  <a routerLink="/minha-banca/pix">Cadastrar chave Pix</a>
                </app-faixa-aviso>
              }
              @if (estado() === 'CONFIRMADA') {
                <form class="valor" (submit)="salvarValor($event)" novalidate>
                  <app-campo
                    rotulo="Valor para o Pix (opcional)"
                    [(valor)]="valor"
                    modoDeEntrada="decimal"
                    [maximo]="12"
                    dica="Total que o cliente paga, já com desconto se quiser. Vazio: ele digita o valor no banco."
                    [erro]="erroValor()"
                  />
                  <button appBotao variante="secundario" type="submit" [carregando]="salvandoValor()" textoCarregando="Salvando...">
                    Salvar valor
                  </button>
                </form>
                @if (avisoValor(); as texto) {
                  <p class="confirmacao" role="status">{{ texto }}</p>
                }
              }
              <button appBotao variante="secundario" type="button" (click)="pedirPaga.set(true)">Marcar como paga</button>
            }
            @if (erroPagamento(); as mensagem) {
              <app-faixa-aviso [variante]="pagamentoSemConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
            }
          </section>
        }
        @if (erro(); as mensagem) {
          <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        }
        <div class="tela__acoes">
          @if (linkWhatsapp(); as link) {
            <a appBotao [href]="link" target="_blank" rel="noopener noreferrer">
              <app-icone nome="conversa" /> Avisar cliente no WhatsApp
            </a>
          }
          @if (estado() === 'PENDENTE') {
            <button appBotao variante="principal" type="button" (click)="responder('confirmacao')">Confirmar</button>
            <button appBotao variante="perigo" type="button" (click)="pedirRecusa.set(true)">Recusar</button>
          } @else if (estado() === 'CONFIRMADA') {
            <button appBotao variante="principal" type="button" (click)="responder('conclusao')">Marcar como retirada</button>
          }
        </div>
        @if (pedirRecusa()) {
          <app-dialogo-confirmacao
            titulo="Recusar esta reserva?"
            texto="O cliente não é avisado sozinho. Depois de recusar, você pode avisá-lo pelo WhatsApp."
            rotuloConfirmar="Recusar reserva"
            variante="perigo"
            (confirmada)="recusar()"
            (cancelar)="pedirRecusa.set(false)"
          />
        }
        @if (pedirPaga()) {
          <app-dialogo-confirmacao
            titulo="Marcar como paga?"
            texto="Confira no extrato do banco se o Pix chegou. O cliente passa a ver que você recebeu."
            rotuloConfirmar="Marcar como paga"
            textoCarregando="Marcando..."
            [carregando]="pagando()"
            [erro]="erroPagamento()"
            (confirmada)="marcarPaga(true)"
            (cancelar)="pedirPaga.set(false)"
          />
        }
      } @else if (naoEncontrada()) {
        <app-estado-vazio texto="Reserva não encontrada">
          <a appBotao variante="secundario" routerLink="/reservas">Ver as reservas</a>
        </app-estado-vazio>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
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
    .selos {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .dados {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-1);
      margin: 0;
    }
    dt {
      color: var(--feira-texto-apoio, inherit);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--feira-espaco-2);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .itens {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding-left: var(--feira-espaco-5);
    }
    .falhou {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .motivo {
      color: var(--feira-erro);
      font-weight: 600;
    }
    .tela__acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .pagamento,
    .soma {
      display: grid;
      gap: var(--feira-espaco-1);
      margin: var(--feira-espaco-2) 0 0;
    }
    .valor {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .confirmacao {
      color: var(--feira-sucesso);
      font-weight: 700;
    }
  `,
})
export class Reserva {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  protected readonly fila = inject(FilaDeEnvio);
  protected readonly formatarData = formatarData;
  protected readonly avisos = AVISO_DA_RESERVA;

  /** Parâmetro da rota (`withComponentInputBinding`). */
  readonly id = input.required<string>();

  protected readonly reserva = signal<ReservaDoFeirante | null>(null);
  protected readonly guardadoEm = signal<Date | null>(null);
  protected readonly naoEncontrada = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly pedirRecusa = signal(false);
  protected readonly formatarDataHora = formatarDataHora;
  protected readonly dinheiro = formatarDinheiro;
  /** Pix da banca: se a banca tem chave (nulo enquanto não se sabe, por exemplo sem conexão). */
  protected readonly temPix = signal<boolean | null>(null);
  protected readonly valor = signal('');
  protected readonly erroValor = signal<string | null>(null);
  protected readonly avisoValor = signal<string | null>(null);
  protected readonly salvandoValor = signal(false);
  protected readonly pedirPaga = signal(false);
  protected readonly pagando = signal(false);
  protected readonly erroPagamento = signal<string | null>(null);
  protected readonly pagamentoSemConexao = signal(false);

  /** O estado que vale agora: o provisório da fila, o confirmado nesta sessão ou o que veio do servidor. */
  protected readonly estado = computed(() => {
    const r = this.reserva();
    return r ? this.fila.estadoDaReserva(r) : 'PENDENTE';
  });

  /** Versão mais nova da reserva: a confirmada pelo servidor nesta sessão, senão a carregada. */
  protected readonly atual = computed(() => {
    const r = this.reserva();
    return r ? (this.fila.reservaConfirmada(r.id) ?? r) : null;
  });

  protected readonly linkWhatsapp = computed(() => {
    const r = this.atual();
    if (!r?.clienteTelefone || !r.mensagemSugerida || r.estado === 'PENDENTE') {
      return null;
    }
    // Mensagem de uma confirmação que ainda está na fila não vale: o estado da tela é provisório.
    if (this.fila.seloReserva(r.id) === 'pendente') {
      return null;
    }
    return `https://wa.me/${apenasDigitos(r.clienteTelefone)}?text=${encodeURIComponent(this.mensagem(r))}`;
  });

  /**
   * O pagamento aparece quando o servidor já tem a reserva confirmada (não um estado provisório da fila) e a tela
   * não é uma cópia guardada sem conexão. Retirada ou encerrada ainda pode ser marcada como paga.
   */
  protected readonly pagamentoVisivel = computed(() => {
    const r = this.atual();
    if (!r || this.guardadoEm() || this.fila.seloReserva(r.id) === 'pendente') {
      return false;
    }
    if (r.estado === 'CONFIRMADA') {
      return true;
    }
    return (r.estado === 'CONCLUIDA' || r.estado === 'ENCERRADA') && (!!r.pagoEm || this.temPix() === true);
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.carregar());
    });
    // Etapa 2: ao confirmar, o servidor já põe a soma dos itens no valor do Pix (C-15); o campo mostra esse valor.
    effect(() => {
      const r = this.reserva();
      const confirmada = r ? this.fila.reservaConfirmada(r.id) : null;
      const valorPix = confirmada?.valorPix;
      if (valorPix != null) {
        untracked(() => {
          if (!this.valor().trim()) {
            this.valor.set(valorParaCampo(valorPix));
          }
        });
      }
    });
  }

  protected telefone(r: ReservaDoFeirante): string {
    return r.clienteTelefone ? formatarTelefoneGuardado(r.clienteTelefone) : '';
  }

  protected responder(acao: AcaoDeReserva): void {
    const r = this.reserva();
    if (r) {
      this.erro.set(null);
      void this.fila.responderReserva(r.id, acao);
    }
  }

  /** Na confirmação com Pix da banca, a mensagem leva o link da reserva, onde o cliente copia o Pix (C-9). */
  private mensagem(r: ReservaDoFeirante): string {
    const texto = r.mensagemSugerida ?? '';
    if (r.estado !== 'CONFIRMADA' || r.pagoEm || this.temPix() !== true) {
      return texto;
    }
    const total = r.valorPix ? ` Total: ${formatarDinheiro(r.valorPix)}.` : '';
    return `${texto}${total} Para pagar por Pix, abra: ${location.origin}/reserva/${r.codigo}`;
  }

  protected async salvarValor(evento: Event): Promise<void> {
    evento.preventDefault();
    const r = this.atual();
    if (!r || this.salvandoValor()) {
      return;
    }
    this.avisoValor.set(null);
    this.erroPagamento.set(null);
    const texto = this.valor().trim();
    const valor = texto ? lerDinheiro(texto) : null;
    if (texto && (valor === null || valor <= 0)) {
      this.erroValor.set('Digite o valor assim: 45,50.');
      return;
    }
    this.erroValor.set(null);
    this.salvandoValor.set(true);
    try {
      this.aplicar(await firstValueFrom(this.api.definirValorDaReserva(r.id, valor)));
      this.avisoValor.set(valor === null ? 'Valor tirado. O cliente digita o valor no banco.' : 'Valor salvo.');
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.campos?.['valor']) {
        this.erroValor.set(erro.campos['valor']);
      } else {
        this.mostrarErroPagamento(e);
      }
    } finally {
      this.salvandoValor.set(false);
    }
  }

  protected async marcarPaga(paga: boolean): Promise<void> {
    const r = this.atual();
    if (!r || this.pagando()) {
      return;
    }
    this.erroPagamento.set(null);
    this.avisoValor.set(null);
    this.pagando.set(true);
    try {
      this.aplicar(await firstValueFrom(this.api.marcarReservaPaga(r.id, paga)));
      this.pedirPaga.set(false);
    } catch (e) {
      this.mostrarErroPagamento(e);
    } finally {
      this.pagando.set(false);
    }
  }

  private mostrarErroPagamento(e: unknown): void {
    const erro = paraErroApi(e);
    this.pagamentoSemConexao.set(erro.semConexao);
    this.erroPagamento.set(erro.semConexao ? 'Sem conexão. Para isso é preciso internet.' : erro.mensagem);
  }

  /** A resposta do servidor vale mais que as confirmações guardadas nesta sessão. */
  private aplicar(r: ReservaDoFeirante): void {
    this.fila.esquecerReservasConfirmadas();
    this.reserva.set(r);
    this.valor.set(r.valorPix ? valorParaCampo(r.valorPix) : '');
  }

  protected recusar(): void {
    this.pedirRecusa.set(false);
    this.responder('recusa');
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    this.naoEncontrada.set(false);
    const id = Number(this.id());
    if (!Number.isInteger(id) || id <= 0) {
      this.naoEncontrada.set(true);
      return;
    }
    const dono = this.sessoes.associadoId();
    try {
      const r = await firstValueFrom(this.api.reservaDoFeirante(id));
      // O que veio agora do servidor vale mais que as confirmações guardadas nesta sessão.
      this.aplicar(r);
      this.guardadoEm.set(null);
      void this.verPix();
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.status === 404) {
        this.naoEncontrada.set(true);
        return;
      }
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<ReservaDoFeirante[]>(CHAVE_RESERVAS);
        const achada =
          guardado && guardado.associadoId === dono ? podarReservasVencidas(guardado.valor).find((x) => x.id === id) : undefined;
        if (achada && guardado) {
          this.reserva.set(achada);
          this.guardadoEm.set(new Date(guardado.gravadoEm));
          return;
        }
        this.semConexao.set(true);
        this.erro.set('Sem conexão. Tente novamente.');
        return;
      }
      this.erro.set(erro.mensagem);
    }
  }

  /** Só para avisar que falta a chave e para pôr o link na mensagem; se falhar, a tela segue sem isso. */
  private async verPix(): Promise<void> {
    try {
      this.temPix.set(!!(await firstValueFrom(this.api.minhaBanca())).pix);
    } catch {
      this.temPix.set(null);
    }
  }
}
