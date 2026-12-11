import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, Carteirinha as DadosCarteirinha } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';

/**
 * T-F3: carteirinha, para mostrar na feira. Legível ao sol e sem rolagem em 360 × 640 px.
 * O cache offline da carteirinha (2º critério da US-06) fica para a S3.
 */
@Component({
  selector: 'app-carteirinha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeStatus, Botao, Cartao, FaixaAviso, Icone],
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
      <div class="tela__acoes">
        <button appBotao variante="secundario" type="button" (click)="sair()">
          <app-icone nome="sair" /> Sair
        </button>
      </div>
    </main>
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

  protected readonly dados = signal<DadosCarteirinha | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly telefone = formatarTelefoneGuardado;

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

  protected sair(): void {
    this.sessoes.sair();
    void this.router.navigateByUrl('/entrar');
  }
}
