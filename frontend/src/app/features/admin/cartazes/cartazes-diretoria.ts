import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, CartazDaBanca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Cartaz } from '../../cartaz/cartaz';

export const AVISO_FORA_DA_VITRINE_DIRETORIA =
  'Fora da vitrine agora: quem ler o QR vê “Banca não encontrada”.';
export const SEM_BANCA_DO_ASSOCIADO =
  'Este associado ainda não abriu “Minha banca” no app. O cartaz aparece depois disso.';
export const SEM_BANCAS = 'Nenhum feirante abriu “Minha banca” no app ainda. Os cartazes aparecem depois disso.';

/**
 * T-A14 (F2-S2, US-42): cartazes das bancas para a Diretoria imprimir, um por folha.
 * Sem associado, lista todas as bancas que já existem (C-2); com ?associado=ID, só a dele.
 */
@Component({
  selector: 'app-cartazes-diretoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Cartaz, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <div class="controles">
        @if (associado(); as id) {
          <a class="voltar" [routerLink]="['/diretoria/associados', id]">Voltar para o associado</a>
          <h1>Cartaz da banca</h1>
        } @else {
          <a class="voltar" routerLink="/diretoria/associados">Voltar para Associados</a>
          <h1>Cartazes das bancas</h1>
        }
        @if (cartazes(); as lista) {
          @if (lista.length > 0) {
            <p class="apoio">{{ contagem() }}. Para salvar em PDF, escolha “Salvar como PDF” na impressão.</p>
            <button appBotao variante="principal" type="button" (click)="imprimir()">Imprimir</button>
          } @else {
            <app-faixa-aviso variante="info">{{ associado() ? semBancaDoAssociado : semBancas }}</app-faixa-aviso>
          }
        } @else if (erro(); as mensagem) {
          <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
          <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
        } @else {
          <p class="apoio" role="status">Carregando...</p>
        }
      </div>
      @for (c of cartazes() ?? []; track c.bancaId) {
        <section class="folha" [attr.aria-label]="'Cartaz de ' + c.nome">
          @if (!c.visivelNaVitrine) {
            <app-faixa-aviso variante="alerta" class="aviso">{{ avisoForaDaVitrine }}</app-faixa-aviso>
          }
          <app-cartaz [cartaz]="c" />
        </section>
      }
    </main>
  `,
  styles: `
    .controles {
      display: flex;
      flex-direction: column;
      gap: var(--feira-espaco-4);
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .folha {
      display: flex;
      flex-direction: column;
      gap: var(--feira-espaco-3);
      margin-top: var(--feira-espaco-5);
    }
    @media print {
      .controles,
      .aviso {
        display: none;
      }
      .folha {
        margin-top: 0;
      }
      .tela {
        min-height: auto;
        max-width: none;
        padding: 0;
      }
    }
  `,
})
export class CartazesDiretoria {
  private readonly api = inject(ApiService);
  private readonly documento = inject(DOCUMENT);

  /** Query param ?associado=ID, lido pelo binding de rotas. */
  readonly associado = input<string | undefined>(undefined);

  protected readonly avisoForaDaVitrine = AVISO_FORA_DA_VITRINE_DIRETORIA;
  protected readonly semBancaDoAssociado = SEM_BANCA_DO_ASSOCIADO;
  protected readonly semBancas = SEM_BANCAS;
  protected readonly cartazes = signal<CartazDaBanca[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly contagem = computed(() => {
    const n = this.cartazes()?.length ?? 0;
    return n === 1 ? '1 cartaz, numa folha' : `${n} cartazes, um por folha`;
  });

  constructor() {
    effect(() => {
      this.associado();
      untracked(() => void this.carregar());
    });
  }

  protected async carregar(): Promise<void> {
    const texto = this.associado();
    const id = texto ? Number(texto) : undefined;
    this.cartazes.set(null);
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.cartazes.set(await firstValueFrom(this.api.cartazes(Number.isFinite(id) ? id : undefined)));
    } catch (e) {
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }

  protected imprimir(): void {
    this.documento.defaultView?.print();
  }
}
