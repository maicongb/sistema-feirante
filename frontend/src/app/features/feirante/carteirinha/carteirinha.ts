import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, Carteirinha as DadosCarteirinha } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { CobrancaFeirante } from '../mensalidades/cobranca-feirante';
import { Icone } from '../../../shared/ui/icone';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';

/**
 * T-F3: carteirinha, para mostrar na feira. Legível ao sol e sem rolagem em 360 × 640 px.
 * O cache offline da carteirinha fica para a S9. "Sair" apaga do aparelho a banca, os produtos e a fila
 * do feirante; com ações pendentes, pergunta antes (S3).
 */
@Component({
  selector: 'app-carteirinha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeStatus, Botao, Cartao, DialogoConfirmacao, FaixaAviso, Icone, RouterLink],
  template: `
    <main class="tela">
      <h1>Carteirinha</h1>
      @if (dados(); as c) {
        <app-cartao>
          <div class="corpo">
            <p class="nome">{{ c.nome }}</p>
            <p class="telefone">{{ telefone(c.telefone) }}</p>
            <app-badge-status [status]="c.status" />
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
        <button appBotao variante="secundario" type="button" (click)="pedirSaida()">
          <app-icone nome="sair" /> Sair
        </button>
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

  protected readonly dados = signal<DadosCarteirinha | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly telefone = formatarTelefoneGuardado;
  protected readonly confirmandoSaida = signal(false);
  protected readonly textoPendencias = computed(() => {
    const n = this.fila.acoes().length;
    return n === 1
      ? 'Você tem 1 alteração pendente de envio. Se sair agora, ela será descartada.'
      : `Você tem ${n} alterações pendentes de envio. Se sair agora, elas serão descartadas.`;
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set(null);
    this.api
      .carteirinha()
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (c) => this.dados.set(c),
        error: (e: unknown) => {
          const erro = paraErroApi(e);
          // 401 já foi tratado pelo interceptor (sessão acabou). Aqui ficam rede e falhas.
          this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
        },
      });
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
    await this.fila.limpar();
    void this.router.navigateByUrl('/entrar');
  }
}
