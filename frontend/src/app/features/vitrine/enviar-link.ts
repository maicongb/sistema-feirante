import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { linkDaReserva, textoParaMandar } from '../../core/historico/historico-do-cliente';
import { Botao } from '../../shared/ui/botao';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { Icone } from '../../shared/ui/icone';

let proximoId = 0;

/**
 * Opção B do plano do histórico (seção 2.2): o cliente manda o link da reserva para si mesmo, para não perder ao
 * trocar de celular ou limpar o navegador. "Enviar pelo WhatsApp" abre o WhatsApp sem número: a pessoa escolhe a quem
 * mandar, inclusive a si mesma. "Compartilhar" só aparece onde o celular tem o menu de compartilhar.
 */
@Component({
  selector: 'app-enviar-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, Icone],
  template: `
    <section class="enviar" [attr.aria-labelledby]="idTitulo">
      <p class="titulo" [id]="idTitulo">Mande o link para você mesmo, para não perder:</p>
      <button appBotao variante="secundario" type="button" (click)="copiar()">
        <app-icone nome="copiar" /> Copiar link
      </button>
      <a
        appBotao
        variante="secundario"
        [href]="whatsapp()"
        target="_blank"
        rel="noopener noreferrer"
      >
        <app-icone nome="conversa" /> Enviar pelo WhatsApp
      </a>
      @if (podeCompartilhar) {
        <button appBotao variante="secundario" type="button" (click)="compartilhar()">
          Compartilhar
        </button>
      }
      <p class="confirmacao" role="status">{{ confirmacao() }}</p>
      @if (copiaFalhou()) {
        <app-faixa-aviso variante="alerta"
          >Não foi possível copiar. Toque e segure o link para copiar.</app-faixa-aviso
        >
        <p class="link">{{ link() }}</p>
      }
    </section>
  `,
  styles: `
    .enviar {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .titulo {
      margin: 0;
      font-weight: 600;
    }
    .confirmacao {
      margin: 0;
      color: var(--feira-sucesso);
      font-weight: 700;
    }
    .confirmacao:empty {
      display: none;
    }
    .link {
      margin: 0;
      font-weight: 700;
      overflow-wrap: anywhere;
      user-select: all;
    }
  `,
})
export class EnviarLink {
  readonly codigo = input.required<string>();
  readonly banca = input.required<string>();
  readonly diaFeira = input.required<string>();
  readonly retiradaHorario = input.required<string>();

  protected readonly idTitulo = `enviar-link-${++proximoId}`;
  protected readonly podeCompartilhar =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  protected readonly confirmacao = signal('');
  protected readonly copiaFalhou = signal(false);
  protected readonly link = computed(() => linkDaReserva(this.codigo()));
  private readonly texto = computed(() =>
    textoParaMandar({
      codigo: this.codigo(),
      banca: this.banca(),
      diaFeira: this.diaFeira(),
      retiradaHorario: this.retiradaHorario(),
    }),
  );
  protected readonly whatsapp = computed(
    () => `https://wa.me/?text=${encodeURIComponent(this.texto())}`,
  );

  /** Nunca diz "copiado" sem ter copiado: sem permissão do aparelho, mostra o link para selecionar. */
  protected async copiar(): Promise<void> {
    this.confirmacao.set('');
    this.copiaFalhou.set(false);
    try {
      await navigator.clipboard.writeText(this.link());
      this.confirmacao.set('Link copiado. Cole numa conversa ou nas suas notas.');
    } catch {
      this.copiaFalhou.set(true);
    }
  }

  protected async compartilhar(): Promise<void> {
    try {
      await navigator.share({ title: `Reserva ${this.codigo()}`, text: this.texto() });
    } catch {
      // A pessoa fechou o menu, ou o celular recusou: nada a dizer.
    }
  }
}
