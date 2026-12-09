import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { mascararTelefone } from '../util/telefone';
import { Campo } from './campo';

/** Teclado numérico, máscara visual `(DD) 9XXXX-XXXX`, aceita colar (com ou sem +55). */
@Component({
  selector: 'app-campo-telefone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Campo],
  template: `
    <app-campo
      [rotulo]="rotulo()"
      [(valor)]="valor"
      [erro]="erro()"
      [mascara]="mascara"
      [maximo]="18"
      modoDeEntrada="tel"
      autocompletar="tel-national"
      dica="Com DDD. Ex.: (11) 98765-4321"
    />
  `,
})
export class CampoTelefone {
  readonly rotulo = input('Telefone');
  readonly valor = model('');
  readonly erro = input<string | null>(null);
  protected readonly mascara = mascararTelefone;
}
