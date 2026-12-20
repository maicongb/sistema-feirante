import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { AssociadoResumo } from '../../../core/http/api.service';
import { Icone } from '../../../shared/ui/icone';
import { Botao } from '../../../shared/ui/botao';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { MENSAGEM_PIN_REGRA, validarPinNovo } from '../../../shared/util/pin';

/** Redefinir o PIN: digitar ou gerar. Usa o diálogo comum (foco preso, Esc, foco devolvido); aqui só entra a escolha. */
@Component({
  selector: 'app-dialogo-redefinir-pin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Icone, CampoPin, DialogoConfirmacao],
  template: `
    <app-dialogo-confirmacao
      [titulo]="'Redefinir o PIN de ' + associado().nome + '?'"
      texto="O PIN antigo deixa de valer e o associado precisará trocar no próximo acesso."
      rotuloConfirmar="Redefinir PIN"
      variante="perigo"
      textoCarregando="Redefinindo..."
      [erro]="erro()"
      [carregando]="carregando()"
      (confirmada)="confirmar()"
      (cancelar)="cancelar.emit()"
    >
      <div class="opcoes">
        <button
          appBotao
          type="button"
          [variante]="gerar() ? 'selecionado' : 'secundario'"
          [attr.aria-pressed]="gerar()"
          (click)="gerar.set(true)"
        >
          @if (gerar()) {<app-icone nome="confere" />}Gerar PIN
        </button>
        <button
          appBotao
          type="button"
          [variante]="gerar() ? 'secundario' : 'selecionado'"
          [attr.aria-pressed]="!gerar()"
          (click)="gerar.set(false)"
        >
          @if (!gerar()) {<app-icone nome="confere" />}Digitar PIN
        </button>
      </div>
      @if (!gerar()) {
        <app-campo-pin rotulo="Novo PIN" [(valor)]="pin" [erro]="erroPin()" [dica]="regra" />
      }
    </app-dialogo-confirmacao>
  `,
  styles: `
    .opcoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--feira-espaco-2);
    }
    .opcoes button {
      padding: 0 var(--feira-espaco-2);
    }
  `,
})
export class DialogoRedefinirPin {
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

  protected confirmar(): void {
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
}
