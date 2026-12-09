import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AssociadoResumo } from '../../../core/http/api.service';
import { Botao } from '../../../shared/ui/botao';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { MENSAGEM_PIN_REGRA, validarPinNovo } from '../../../shared/util/pin';

/** Diálogo de confirmação para redefinir o PIN: digitar ou gerar. É a 2ª etapa da ação. */
@Component({
  selector: 'app-dialogo-redefinir-pin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, CampoPin, FaixaAviso],
  host: { '(keydown)': 'aoTeclar($event)' },
  template: `
    <div class="fundo" (click)="cancelar.emit()"></div>
    <div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="dlg-titulo" tabindex="-1" #caixa>
      <h2 id="dlg-titulo">Redefinir o PIN de {{ associado().nome }}?</h2>
      <p>O PIN antigo deixa de valer e o associado precisará trocar no próximo acesso.</p>
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <div class="opcoes">
        <button
          appBotao
          type="button"
          [variante]="gerar() ? 'principal' : 'secundario'"
          [attr.aria-pressed]="gerar()"
          (click)="gerar.set(true)"
        >
          Gerar PIN
        </button>
        <button
          appBotao
          type="button"
          [variante]="gerar() ? 'secundario' : 'principal'"
          [attr.aria-pressed]="!gerar()"
          (click)="gerar.set(false)"
        >
          Digitar PIN
        </button>
      </div>
      @if (!gerar()) {
        <app-campo-pin rotulo="Novo PIN" [(valor)]="pin" [erro]="erroPin()" [dica]="regra" />
      }
      <div class="acoes">
        <button appBotao variante="perigo" type="button" [carregando]="carregando()" textoCarregando="Redefinindo..." (click)="confirmar()">
          Redefinir PIN
        </button>
        <button appBotao variante="secundario" type="button" (click)="cancelar.emit()">Cancelar</button>
      </div>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 10;
      display: grid;
      place-items: center;
      padding: var(--feira-espaco-4);
    }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgb(17 24 39 / 0.7);
    }
    .dialogo {
      position: relative;
      display: grid;
      gap: var(--feira-espaco-4);
      width: 100%;
      max-width: 480px;
      max-height: 100%;
      overflow: auto;
      padding: var(--feira-espaco-5);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
    }
    .opcoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--feira-espaco-2);
    }
    .opcoes button {
      padding: 0 var(--feira-espaco-2);
    }
    .acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
  `,
})
export class DialogoRedefinirPin implements AfterViewInit {
  readonly associado = input.required<AssociadoResumo>();
  readonly erro = input<string | null>(null);
  readonly carregando = input(false);
  /** `undefined` pede ao sistema para gerar; um texto é o PIN digitado pela Diretoria. */
  readonly confirmada = output<string | undefined>();
  readonly cancelar = output<void>();

  protected readonly regra = MENSAGEM_PIN_REGRA;
  protected readonly gerar = signal(true);
  protected readonly pin = signal('');
  protected readonly erroPin = signal<string | null>(null);
  private readonly caixa = viewChild.required<ElementRef<HTMLElement>>('caixa');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.caixa().nativeElement.focus();
  }

  protected confirmar(): void {
    if (this.carregando()) {
      return;
    }
    if (this.gerar()) {
      this.confirmada.emit(undefined);
      return;
    }
    const mensagem = validarPinNovo(this.pin());
    this.erroPin.set(mensagem);
    if (!mensagem) {
      this.confirmada.emit(this.pin());
    }
  }

  protected aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      this.cancelar.emit();
      return;
    }
    if (evento.key !== 'Tab') {
      return;
    }
    // Mantém o foco dentro do diálogo.
    const focaveis = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled]), input'),
    );
    if (focaveis.length === 0) {
      return;
    }
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = document.activeElement;
    if (evento.shiftKey && (ativo === primeiro || ativo === this.caixa().nativeElement)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
}
