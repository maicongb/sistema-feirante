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
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { SeloFila } from '../../../shared/ui/selo-fila';
import { SeloReserva } from '../../../shared/ui/selo-reserva';
import { formatarData } from '../../../shared/util/data';
import { apenasDigitos, formatarTelefoneGuardado } from '../../../shared/util/telefone';
import { AVISO_DA_RESERVA } from './aviso-da-reserva';

/**
 * T-F8: uma reserva da banca (US-32 e US-34). Confirmar, recusar e marcar como retirada passam pela fila de
 * envio: sem rede o estado novo aparece como provisório, com o selo "Pendente de envio". "Avisar cliente no
 * WhatsApp" só aparece depois que o servidor confirmou, porque a mensagem vem dele.
 */
@Component({
  selector: 'app-reserva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, DialogoConfirmacao, EstadoVazio, FaixaAviso, Icone, RouterLink, SeloFila, SeloReserva],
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
              <li>{{ i.quantidade }} de {{ i.nome }}</li>
            }
          </ul>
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
            <button appBotao type="button" (click)="responder('confirmacao')">Confirmar</button>
            <button appBotao variante="perigo" type="button" (click)="pedirRecusa.set(true)">Recusar</button>
          } @else if (estado() === 'CONFIRMADA') {
            <button appBotao type="button" (click)="responder('conclusao')">Marcar como retirada</button>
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

  /** O estado que vale agora: o provisório da fila, o confirmado nesta sessão ou o que veio do servidor. */
  protected readonly estado = computed(() => {
    const r = this.reserva();
    return r ? this.fila.estadoDaReserva(r) : 'PENDENTE';
  });

  /** Versão mais nova da reserva: a confirmada pelo servidor nesta sessão, senão a carregada. */
  private readonly atual = computed(() => {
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
    return `https://wa.me/${apenasDigitos(r.clienteTelefone)}?text=${encodeURIComponent(r.mensagemSugerida)}`;
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.carregar());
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
      this.fila.esquecerReservasConfirmadas();
      this.reserva.set(r);
      this.guardadoEm.set(null);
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
}
