import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { Icone } from './icone';

let proximoId = 0;

/**
 * Campo de formulário: rótulo sempre visível (nunca só placeholder), 56 px, texto de 18 px.
 * O erro aparece abaixo do campo, com ícone e texto.
 * `mascara` ajusta o texto enquanto a pessoa digita (ex.: telefone).
 * O botão "Mostrar" do PIN entra pelo slot `[acao]`.
 */
@Component({
  selector: 'app-campo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: `
    <div class="campo">
      <label [for]="id">{{ rotulo() }}</label>
      <div class="linha">
        @if (linhas() > 1) {
          <textarea
            [id]="id"
            [rows]="linhas()"
            [value]="valor()"
            [attr.maxlength]="maximo()"
            [attr.aria-invalid]="erro() ? 'true' : null"
            [attr.aria-describedby]="erro() ? idErro : dica() ? idDica : null"
            (input)="aoDigitar($event)"
          ></textarea>
        } @else {
        <input
          [id]="id"
          [type]="tipo()"
          [value]="valor()"
          [attr.inputmode]="modoDeEntrada()"
          [attr.autocomplete]="autocompletar()"
          [attr.maxlength]="maximo()"
          [attr.aria-invalid]="erro() ? 'true' : null"
          [attr.aria-describedby]="erro() ? idErro : dica() ? idDica : null"
          [class.pin]="destaque()"
          (input)="aoDigitar($event)"
          autocapitalize="off"
          spellcheck="false"
        />
        }
        <ng-content select="[acao]" />
      </div>
      @if (erro(); as mensagem) {
        <p class="erro" [id]="idErro" role="alert"><app-icone nome="x" /> <span>{{ mensagem }}</span></p>
      } @else if (dica(); as texto) {
        <p class="dica apoio" [id]="idDica">{{ texto }}</p>
      }
    </div>
  `,
  styles: `
    .campo {
      display: grid;
      /* Coluna que pode encolher: sem isso a largura natural do input alarga a tela em 360 px. */
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
    }
    label {
      font-weight: 600;
      color: var(--feira-texto);
    }
    .linha {
      display: flex;
      gap: var(--feira-espaco-2);
    }
    textarea {
      flex: 1;
      min-width: 0;
      padding: var(--feira-espaco-3) var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-texto);
      font-size: var(--feira-fonte-corpo);
      line-height: 1.4;
      resize: vertical;
    }
    textarea[aria-invalid='true'] {
      border-color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
    input {
      flex: 1;
      min-width: 0;
      height: var(--feira-campo);
      padding: 0 var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-texto);
      font-size: var(--feira-fonte-corpo);
    }
    input.pin {
      font-size: var(--feira-fonte-destaque);
      font-weight: 700;
      letter-spacing: 0.4em;
      font-variant-numeric: tabular-nums;
    }
    input[aria-invalid='true'] {
      border-color: var(--feira-erro);
      background: var(--feira-erro-fundo);
    }
    .erro {
      display: flex;
      gap: var(--feira-espaco-2);
      align-items: flex-start;
      color: var(--feira-erro);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
  `,
})
export class Campo {
  readonly rotulo = input.required<string>();
  readonly tipo = input<'text' | 'password' | 'email' | 'time' | 'date'>('text');
  readonly valor = model('');
  readonly erro = input<string | null>(null);
  readonly dica = input<string | null>(null);
  readonly modoDeEntrada = input<string | null>(null);
  readonly autocompletar = input<string | null>(null);
  readonly maximo = input<number | null>(null);
  readonly destaque = input(false);
  /** Mais de uma linha vira caixa de texto (descrições). */
  readonly linhas = input(1);
  readonly mascara = input<((valor: string) => string) | null>(null);

  protected readonly id = `campo-${++proximoId}`;
  protected readonly idErro = `${this.id}-erro`;
  protected readonly idDica = `${this.id}-dica`;

  aoDigitar(evento: Event): void {
    const entrada = evento.target as HTMLInputElement | HTMLTextAreaElement;
    const ajuste = this.mascara();
    const novo = ajuste ? ajuste(entrada.value) : entrada.value;
    if (novo !== entrada.value) {
      entrada.value = novo;
    }
    this.valor.set(novo);
  }
}
