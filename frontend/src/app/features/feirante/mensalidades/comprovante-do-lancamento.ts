import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ApiService, LancamentoDoFeirante, SituacaoDoComprovante } from '../../../core/http/api.service';
import { Botao } from '../../../shared/ui/botao';
import { CampoFoto, ComFoto, TEXTOS_DA_FOTO, TextosDoCampoFoto } from '../../../shared/ui/campo-foto';
import { CobrancaFeirante } from './cobranca-feirante';

/** Aviso fixo antes de escolher o print (F2-S4, critério 4). */
export const AVISO_DO_COMPROVANTE =
  'O comprovante ajuda a Diretoria a conferir seu pagamento. Só você e a Diretoria veem. ' +
  'Ele é apagado 90 dias depois da baixa ou do cancelamento.';

export const TEXTOS_DO_COMPROVANTE: TextosDoCampoFoto = {
  ...TEXTOS_DA_FOTO,
  semFoto: 'Sem comprovante.',
  carregando: 'Carregando o comprovante...',
  alt: 'Prévia do comprovante',
  escolherArquivo: 'Escolher o print do comprovante',
  escolher: 'Escolher print',
  salvar: 'Enviar comprovante',
  remover: 'Remover comprovante',
  salva: 'Comprovante enviado.',
  removida: 'Comprovante removido.',
  naoEnviada: 'Comprovante não enviado.',
  semConexao: 'Sem conexão. Para enviar o comprovante é preciso internet.',
};

/**
 * Comprovante opcional de uma cobrança em aberto (F2-S4, US-45). Fica fechado até o feirante pedir; o "Informar
 * pagamento" da S7 continua igual, sem print e sem rede. O print só sobe com conexão, fora da fila de escrita.
 */
@Component({
  selector: 'app-comprovante-do-lancamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, CampoFoto],
  template: `
    <button
      appBotao
      variante="secundario"
      type="button"
      [attr.aria-expanded]="aberto()"
      [attr.aria-controls]="aberto() ? idSecao : null"
      (click)="aberto.set(!aberto())"
    >
      {{ rotuloDoBotao() }} <span class="oculto">de {{ lancamento().descricao }}</span>
    </button>
    @if (aberto()) {
      <div class="comprovante" [id]="idSecao">
        <p class="apoio">{{ aviso }}</p>
        <app-campo-foto
          rotulo="Comprovante do pagamento"
          [textos]="textos"
          [retrato]="true"
          [fotoId]="lancamento().comprovanteId ?? null"
          [carregar]="carregar()"
          [enviar]="enviar()"
          [apagar]="apagar()"
          (trocou)="aplicar()"
        />
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .comprovante {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      border: var(--feira-borda-controle) solid var(--feira-neutro-fundo);
    }
  `,
})
export class ComprovanteDoLancamento {
  private readonly api = inject(ApiService);
  private readonly cobranca = inject(CobrancaFeirante);

  readonly lancamento = input.required<LancamentoDoFeirante>();

  protected readonly aberto = signal(false);
  protected readonly aviso = AVISO_DO_COMPROVANTE;
  protected readonly textos = TEXTOS_DO_COMPROVANTE;
  protected readonly idSecao = `comprovante-${Math.random().toString(36).slice(2)}`;
  protected readonly rotuloDoBotao = computed(() =>
    this.lancamento().comprovanteId ? 'Ver ou trocar comprovante' : 'Anexar comprovante (opcional)',
  );

  private readonly id = computed(() => this.lancamento().id);

  protected readonly carregar = computed(() => {
    const id = this.id();
    return (): Observable<Blob> => this.api.comprovanteDoFeirante(id);
  });

  protected readonly enviar = computed(() => {
    const id = this.id();
    return (print: Blob): Observable<ComFoto> => this.guardar(this.api.enviarComprovante(id, print));
  });

  protected readonly apagar = computed(() => {
    const id = this.id();
    return (): Observable<ComFoto> => this.guardar(this.api.removerComprovante(id));
  });

  /** A resposta do servidor fica guardada até o campo avisar que trocou, para ele não buscar de novo o print. */
  private resposta: SituacaoDoComprovante | null = null;

  private guardar(pedido: Observable<SituacaoDoComprovante>): Observable<ComFoto> {
    return pedido.pipe(
      tap((resposta) => (this.resposta = resposta)),
      map((resposta) => ({ fotoId: resposta.comprovanteId ?? null })),
    );
  }

  /** Leva o comprovante novo (e o "pagamento informado") para a lista e para a cópia do aparelho. */
  protected aplicar(): void {
    const resposta = this.resposta;
    this.resposta = null;
    if (resposta) {
      void this.cobranca.aplicarComprovante(this.id(), resposta);
    }
  }
}
