import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, Carteirinha as DadosCarteirinha } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_CARTEIRINHA } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { ComunicadosFeirante } from '../comunicados/comunicados-feirante';
import { CobrancaFeirante } from '../mensalidades/cobranca-feirante';
import { Icone } from '../../../shared/ui/icone';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';

/**
 * T-F3: carteirinha, para mostrar na feira. Legível ao sol e sem rolagem em 360 × 640 px.
 * Sem rede, abre a última carteirinha guardada no aparelho, com "Atualizado em" (S9, US-37). "Sair" apaga do aparelho a banca, os produtos e a fila
 * do feirante; com ações pendentes, pergunta antes (S3).
 */
@Component({
  selector: 'app-carteirinha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, BadgeStatus, Botao, Cartao, DialogoConfirmacao, FaixaAviso, Icone, RouterLink],
  template: `
    <main class="tela">
      <header class="topo">
        <h1>Carteirinha</h1>
        <button appBotao variante="secundario" type="button" (click)="pedirSaida()">
          <app-icone nome="sair" /> Sair
        </button>
      </header>
      @if (dados(); as c) {
        <app-cartao>
          <div class="corpo">
            <p class="nome">{{ c.nome }}</p>
            <p class="telefone">{{ telefone(c.telefone) }}</p>
            <app-badge-status [status]="c.status" />
            @if (atualizadoEm(); as momento) {
              <app-atualizado-em [momento]="momento" />
            }
            @if (c.boxes.length === 0) {
              <p class="apoio">Boxes: nenhum box vinculado</p>
            } @else {
              <ul class="boxes" [attr.aria-label]="c.boxes.length === 1 ? 'Box' : 'Boxes'">
                @for (b of c.boxes; track b.numero) {
                  <li><strong>Box {{ b.numero }}</strong> · {{ b.setor }}</li>
                }
              </ul>
            }
          </div>
        </app-cartao>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
      <div class="tela__acoes acoes-duplas">
        <a appBotao variante="secundario" routerLink="/mensalidades">Mensalidades</a>
        <a appBotao variante="secundario" routerLink="/comunicados">
          Comunicados
          @if (comunicados.novos(); as n) {
            <span class="contagem">{{ n }}<span class="oculto"> {{ n === 1 ? 'novo' : 'novos' }}</span></span>
          } @else {
            <span class="oculto">Nenhum novo</span>
          }
        </a>
      </div>
    </main>
    @if (confirmandoSaida()) {
      <app-dialogo-confirmacao
        titulo="Sair do app?"
        [texto]="textoPendencias()"
        rotuloConfirmar="Sair mesmo assim"
        rotuloCancelar="Ficar"
        textoCarregando="Saindo..."
        variante="perigo"
        (confirmada)="sair()"
        (cancelar)="confirmandoSaida.set(false)"
      />
    }
  `,
  styles: `
    .corpo {
      display: grid;
      gap: var(--feira-espaco-3);
      justify-items: start;
    }
    .nome {
      font-size: var(--feira-fonte-titulo);
      font-weight: 700;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .telefone {
      font-size: var(--feira-fonte-secao);
      font-variant-numeric: tabular-nums;
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
    .contagem {
      min-width: 1.75em;
      padding: 0 var(--feira-espaco-2);
      border-radius: var(--feira-raio);
      background: var(--feira-primaria);
      color: var(--feira-sobre-primaria);
      font-weight: 700;
    }
    .acoes-duplas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--feira-espaco-3);
    }
    .boxes {
      display: grid;
      gap: var(--feira-espaco-1);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--feira-fonte-secao);
      overflow-wrap: anywhere;
    }
  `,
})
export class Carteirinha {
  private readonly api = inject(ApiService);
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly destruido = inject(DestroyRef);
  private readonly fila = inject(FilaDeEnvio);
  private readonly cobranca = inject(CobrancaFeirante);
  private readonly comunicados = inject(ComunicadosFeirante);
  private readonly armazenamento = inject(ArmazenamentoLocal);

  protected readonly dados = signal<DadosCarteirinha | null>(null);
  protected readonly erro = signal<string | null>(null);
  /** Preenchido só quando a carteirinha veio do aparelho (sem rede). */
  protected readonly atualizadoEm = signal<Date | null>(null);
  protected readonly telefone = formatarTelefoneGuardado;
  protected readonly confirmandoSaida = signal(false);

  protected readonly textoPendencias = computed(() => {
    const n = this.fila.acoes().length;
    return n === 1
      ? 'Você tem 1 alteração pendente de envio. Se sair agora, ela será descartada.'
      : `Você tem ${n} alterações pendentes de envio. Se sair agora, elas serão descartadas.`;
  });

  constructor() {
    // O cartão já conta os novos: a faixa não repete na carteirinha, que precisa caber em 360 × 640 sem rolagem.
    this.comunicados.semFaixa.set(true);
    this.destruido.onDestroy(() => this.comunicados.semFaixa.set(false));
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set(null);
    this.api
      .carteirinha()
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (c) => {
          this.atualizadoEm.set(null);
          this.dados.set(c);
          const dono = this.sessoes.associadoId();
          if (dono !== null) {
            void this.armazenamento.gravarDado(CHAVE_CARTEIRINHA, { associadoId: dono, valor: c, gravadoEm: Date.now() });
          }
        },
        error: (e: unknown) => {
          const erro = paraErroApi(e);
          // 401 já foi tratado pelo interceptor (sessão acabou). Aqui ficam rede e falhas.
          if (erro.semConexao) {
            void this.mostrarGuardada();
          } else {
            this.erro.set(erro.mensagem);
          }
        },
      });
  }

  /** Sem rede: a última carteirinha do próprio feirante, ou o aviso padrão se nunca foi aberta. */
  private async mostrarGuardada(): Promise<void> {
    const guardado = await this.armazenamento.lerDado<DadosCarteirinha>(CHAVE_CARTEIRINHA);
    if (guardado && guardado.associadoId === this.sessoes.associadoId()) {
      this.dados.set(guardado.valor);
      this.atualizadoEm.set(new Date(guardado.gravadoEm));
      return;
    }
    this.erro.set('Sem conexão. Tente novamente.');
  }

  /** Com ações na fila, pergunta antes: sair apaga tudo do aparelho (seção 6.5). */
  protected pedirSaida(): void {
    if (this.fila.acoes().length > 0) {
      this.confirmandoSaida.set(true);
      return;
    }
    void this.sair();
  }

  protected async sair(): Promise<void> {
    this.confirmandoSaida.set(false);
    this.sessoes.sair();
    this.cobranca.limpar();
    this.comunicados.limpar();
    await this.fila.limpar();
    void this.router.navigateByUrl('/entrar');
  }
}
