import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { lerComoDataUrl } from '../../../shared/util/reduzir-foto';

/**
 * O print do pagamento que o feirante anexou (F2-S4, US-46), ampliado para a Diretoria conferir antes da baixa. A
 * imagem vem com `no-store` e vira um `data:` que some quando o componente sai da tela.
 */
@Component({
  selector: 'app-comprovante-da-diretoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (imagem(); as endereco) {
      <div class="moldura">
        <img [src]="endereco" alt="Comprovante do pagamento" />
      </div>
    } @else if (erro(); as mensagem) {
      <p class="apoio" role="alert">{{ mensagem }}</p>
    } @else {
      <p class="apoio" role="status">Carregando o comprovante...</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .moldura {
      max-height: 60vh;
      overflow: auto;
      border-radius: var(--feira-raio);
      background: var(--feira-neutro-fundo);
    }
    img {
      display: block;
      width: 100%;
      height: auto;
    }
  `,
})
export class ComprovanteDaDiretoria {
  private readonly api = inject(ApiService);

  readonly lancamentoId = input.required<number>();

  protected readonly imagem = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.lancamentoId();
      untracked(() => void this.carregar(id));
    });
  }

  private async carregar(id: number): Promise<void> {
    this.imagem.set(null);
    this.erro.set(null);
    try {
      const print = await firstValueFrom(this.api.comprovanteDaDiretoria(id));
      if (this.lancamentoId() === id) {
        this.imagem.set(await lerComoDataUrl(print));
      }
    } catch (e) {
      if (this.lancamentoId() === id) {
        const erro = paraErroApi(e);
        this.erro.set(erro.status === 404 ? 'O comprovante não está mais disponível.' : erro.mensagem);
      }
    }
  }
}
