import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';
import { Botao, VarianteBotao } from './botao';
import { FaixaAviso } from './faixa-aviso';

let proximoId = 0;

/**
 * Diálogo de confirmação das ações que mudam algo importante (suspender, desvincular, remover, sair com pendências).
 * Conteúdo extra (ex.: campo de motivo) entra pelo slot. Esc e o fundo cancelam; o foco fica preso dentro.
 */
@Component({
  selector: 'app-dialogo-confirmacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso],
  host: { '(keydown)': 'aoTeclar($event)' },
  template: `
    <div class="fundo" (click)="cancelar.emit()"></div>
    <div class="dialogo" role="dialog" aria-modal="true" [attr.aria-labelledby]="idTitulo" tabindex="-1" #caixa>
      <h2 [id]="idTitulo">{{ titulo() }}</h2>
      <p>{{ texto() }}</p>
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <ng-content />
      <div class="acoes">
        <button
          appBotao
          [variante]="variante()"
          type="button"
          [carregando]="carregando()"
          [desabilitado]="desabilitado()"
          [textoCarregando]="textoCarregando()"
          (click)="confirmar()"
        >
          {{ rotuloConfirmar() }}
        </button>
        <button appBotao variante="secundario" type="button" (click)="cancelar.emit()">{{ rotuloCancelar() }}</button>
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
    .acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
  `,
})
export class DialogoConfirmacao implements AfterViewInit, OnDestroy {
  readonly titulo = input.required<string>();
  readonly texto = input.required<string>();
  readonly rotuloConfirmar = input.required<string>();
  readonly rotuloCancelar = input('Cancelar');
  readonly textoCarregando = input('Salvando...');
  readonly variante = input<VarianteBotao>('principal');
  readonly erro = input<string | null>(null);
  readonly carregando = input(false);
  /** Bloqueia só o botão de confirmar, sem texto de espera (ex.: a prévia ainda carrega). */
  readonly desabilitado = input(false);
  readonly confirmada = output<void>();
  readonly cancelar = output<void>();

  protected readonly idTitulo = `dlg-confirmacao-${++proximoId}`;
  private readonly caixa = viewChild.required<ElementRef<HTMLElement>>('caixa');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Quem tinha o foco antes de abrir: ao fechar, o foco volta para lá (WCAG 2.4.3). */
  private readonly abridor = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  ngAfterViewInit(): void {
    this.caixa().nativeElement.focus();
  }

  ngOnDestroy(): void {
    if (this.abridor?.isConnected) {
      this.abridor.focus();
    }
  }

  protected confirmar(): void {
    if (!this.carregando()) {
      this.confirmada.emit();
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
    const focaveis = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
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
