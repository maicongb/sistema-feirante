import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { Campo } from './campo';
import { Icone } from './icone';

/** Senha com botão "Mostrar" de 48 px, como o campo de PIN, mas sem máscara e com teclado de texto. */
@Component({
  selector: 'app-campo-senha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Campo, Icone],
  template: `
    <app-campo
      [rotulo]="rotulo()"
      [(valor)]="valor"
      [erro]="erro()"
      [dica]="dica()"
      [tipo]="visivel() ? 'text' : 'password'"
      [autocompletar]="autocompletar()"
    >
      <button acao type="button" class="mostrar" [attr.aria-pressed]="visivel()" (click)="visivel.set(!visivel())">
        <app-icone [nome]="visivel() ? 'olho-fechado' : 'olho'" />
        {{ visivel() ? 'Ocultar' : 'Mostrar' }}
      </button>
    </app-campo>
  `,
  styles: `
    .mostrar {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-2);
      min-height: var(--feira-campo);
      padding: 0 var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid var(--feira-primaria);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-primaria);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class CampoSenha {
  readonly rotulo = input('Senha');
  readonly valor = model('');
  readonly erro = input<string | null>(null);
  readonly dica = input<string | null>(null);
  readonly autocompletar = input('off');
  protected readonly visivel = signal(false);
}
