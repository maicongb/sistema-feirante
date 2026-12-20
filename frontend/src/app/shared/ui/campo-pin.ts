import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { Campo } from './campo';
import { Icone } from './icone';

const SO_NUMEROS = (valor: string): string => valor.replace(/\D/g, '').slice(0, 6);

/**
 * PIN de 6 números, teclado numérico do aparelho e botão "Mostrar" de 48 px.
 * O rótulo já diz a ação (Mostrar/Ocultar), então o botão não leva `aria-pressed`: o leitor não deve dizer "Ocultar, pressionado" (UX-009).
 */
@Component({
  selector: 'app-campo-pin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Campo, Icone],
  template: `
    <app-campo
      [rotulo]="rotulo()"
      [(valor)]="valor"
      [erro]="erro()"
      [dica]="dica()"
      [tipo]="visivel() ? 'text' : 'password'"
      [mascara]="mascara"
      [maximo]="6"
      [destaque]="true"
      modoDeEntrada="numeric"
      [autocompletar]="autocompletar()"
    >
      <button
        acao
        type="button"
        class="mostrar"
        (click)="visivel.set(!visivel())"
      >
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
export class CampoPin {
  readonly rotulo = input('PIN');
  readonly valor = model('');
  readonly erro = input<string | null>(null);
  readonly dica = input<string | null>(null);
  readonly autocompletar = input('off');
  protected readonly visivel = signal(false);
  protected readonly mascara = SO_NUMEROS;
}
