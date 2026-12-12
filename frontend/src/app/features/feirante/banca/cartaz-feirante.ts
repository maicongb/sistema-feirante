import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, CartazDaBanca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Cartaz } from '../../cartaz/cartaz';

export const AVISO_FORA_DA_VITRINE_FEIRANTE =
  'Sua banca não aparece na vitrine agora. Quem ler o QR vai ver “Banca não encontrada” até ela voltar. O motivo está em Minha banca.';

/**
 * T-F13 (F2-S2, US-42): o cartaz da própria banca, pronto para imprimir ou salvar em PDF pelo navegador.
 * Fica fora da moldura do feirante, para a barra inferior não sair na impressão. Só online (C-6).
 */
@Component({
  selector: 'app-cartaz-feirante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Cartaz, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <div class="controles">
        <a class="voltar" routerLink="/minha-banca">Voltar para Minha banca</a>
        <h1>Cartaz da banca</h1>
        @if (cartaz(); as c) {
          @if (!c.visivelNaVitrine) {
            <app-faixa-aviso variante="alerta">{{ avisoForaDaVitrine }}</app-faixa-aviso>
          }
          <p class="apoio">Cole o cartaz na banca. Para salvar em PDF, escolha “Salvar como PDF” na impressão.</p>
          <button appBotao variante="principal" type="button" (click)="imprimir()">Imprimir</button>
        }
      </div>
      @if (cartaz(); as c) {
        <app-cartaz [cartaz]="c" />
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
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
    @media print {
      .controles {
        display: none;
      }
      .tela {
        min-height: auto;
        max-width: none;
        padding: 0;
      }
    }
  `,
})
export class CartazFeirante {
  private readonly api = inject(ApiService);
  private readonly documento = inject(DOCUMENT);

  protected readonly avisoForaDaVitrine = AVISO_FORA_DA_VITRINE_FEIRANTE;
  protected readonly cartaz = signal<CartazDaBanca | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.cartaz.set(await firstValueFrom(this.api.cartazDaMinhaBanca()));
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
