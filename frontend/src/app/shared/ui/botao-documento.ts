import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { ConexaoService } from '../../core/conexao.service';
import {
  DOCUMENTO_SEM_CONEXAO,
  SalvarArquivo,
  formatarTamanho,
  mensagemDoDownload,
  nomeDoDocumento,
} from '../util/documento';
import { Botao } from './botao';

/**
 * "Baixar documento (PDF, 850 KB)" do comunicado (F2-S6, US-47). Pede o arquivo na hora, sempre com rede, e entrega como
 * download; nada fica guardado no aparelho (C-6). Baixar não marca o comunicado como lido (C-5).
 */
@Component({
  selector: 'app-botao-documento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao],
  template: `
    <button appBotao variante="secundario" type="button" [carregando]="baixando()" textoCarregando="Baixando..." (click)="baixar()">
      {{ rotulo() }}
    </button>
    @if (erro(); as mensagem) {
      <p class="erro" role="alert">{{ mensagem }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--feira-espaco-2);
      justify-items: start;
    }
    .erro {
      color: var(--feira-erro);
      font-weight: 600;
    }
  `,
})
export class BotaoDocumento {
  private readonly conexao = inject(ConexaoService);
  private readonly salvarArquivo = inject(SalvarArquivo);

  readonly comunicadoId = input.required<number>();
  readonly tamanhoBytes = input.required<number>();
  /** Pede o PDF à rota de quem está vendo (Diretoria, feirante ou visitante). */
  readonly pedir = input.required<(id: number) => Observable<Blob>>();

  protected readonly rotulo = computed(() => `Baixar documento (PDF, ${formatarTamanho(this.tamanhoBytes())})`);
  protected readonly baixando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async baixar(): Promise<void> {
    if (this.baixando()) {
      return;
    }
    this.erro.set(null);
    if (!this.conexao.online()) {
      this.erro.set(DOCUMENTO_SEM_CONEXAO);
      return;
    }
    const id = this.comunicadoId();
    this.baixando.set(true);
    try {
      const pdf = await firstValueFrom(this.pedir()(id));
      this.salvarArquivo.salvar(pdf, nomeDoDocumento(id));
    } catch (e) {
      this.erro.set(mensagemDoDownload(e));
    } finally {
      this.baixando.set(false);
    }
  }
}
