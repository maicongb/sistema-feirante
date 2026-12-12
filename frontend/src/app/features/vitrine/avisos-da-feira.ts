import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, ComunicadoPublico } from '../../core/http/api.service';
import { Botao } from '../../shared/ui/botao';
import { BotaoDocumento } from '../../shared/ui/botao-documento';
import { formatarData, formatarDiaMes } from '../../shared/util/data';

const MOSTRAR_INICIAL = 5;

/**
 * "Avisos da feira" na vitrine (S8, US-22): só os comunicados públicos vigentes, recolhidos, até 5 de cada vez.
 * Independente do resto da vitrine: se a chamada falhar ou não houver aviso, a seção simplesmente não aparece.
 * O texto é puro: escapado, com as quebras de linha, nunca como HTML.
 * F2-S6: o aviso com PDF anexado ganha "Baixar documento"; o arquivo vem na hora, sem cache no aparelho (C-6, C-10).
 */
@Component({
  selector: 'app-avisos-da-feira',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, BotaoDocumento],
  template: `
    @if (avisos().length) {
      <section class="avisos" aria-labelledby="titulo-avisos">
        <h2 id="titulo-avisos">Avisos da feira</h2>
        <ul class="lista">
          @for (a of visiveis(); track a.id) {
            <li class="aviso">
              <h3 class="titulo">{{ a.titulo }}</h3>
              <p class="apoio">
                Publicado em {{ diaMes(a.publicadoEm) }}@if (a.validoAte) { · Válido até {{ data(a.validoAte) }} }
              </p>
              @if (a.documentoTamanhoBytes; as bytes) {
                <app-botao-documento [comunicadoId]="a.id" [tamanhoBytes]="bytes" [pedir]="baixar" />
              }
              @if (aberto(a.id)) {
                <p class="texto" [id]="'aviso-' + a.id">{{ a.texto }}</p>
              }
              <button
                appBotao
                variante="secundario"
                type="button"
                [attr.aria-expanded]="aberto(a.id)"
                [attr.aria-controls]="'aviso-' + a.id"
                (click)="alternar(a.id)"
              >
                {{ aberto(a.id) ? 'Fechar' : 'Ler' }}
              </button>
            </li>
          }
        </ul>
        @if (!todos() && avisos().length > inicial) {
          <button appBotao variante="secundario" type="button" (click)="todos.set(true)">
            Mostrar mais avisos ({{ avisos().length - inicial }})
          </button>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .avisos,
    .aviso {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .avisos {
      gap: var(--feira-espaco-3);
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .aviso {
      padding: var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid var(--feira-info);
      border-radius: var(--feira-raio);
      background: var(--feira-info-fundo);
    }
    .titulo {
      font-size: var(--feira-fonte-corpo);
      overflow-wrap: anywhere;
    }
    .texto {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class AvisosDaFeira {
  private readonly api = inject(ApiService);

  protected readonly avisos = signal<ComunicadoPublico[]>([]);
  protected readonly todos = signal(false);
  private readonly abertos = signal<ReadonlySet<number>>(new Set());
  protected readonly inicial = MOSTRAR_INICIAL;
  protected readonly visiveis = computed(() => (this.todos() ? this.avisos() : this.avisos().slice(0, MOSTRAR_INICIAL)));
  protected readonly data = formatarData;
  protected readonly diaMes = formatarDiaMes;
  protected readonly baixar = (id: number) => this.api.documentoPublico(id);

  constructor() {
    void this.carregar();
  }

  private async carregar(): Promise<void> {
    try {
      this.avisos.set((await firstValueFrom(this.api.comunicadosPublicos())).dados);
    } catch {
      // Os avisos são um extra: sem eles a vitrine segue inteira.
    }
  }

  protected aberto(id: number): boolean {
    return this.abertos().has(id);
  }

  protected alternar(id: number): void {
    this.abertos.update((s) => {
      const novo = new Set(s);
      if (!novo.delete(id)) {
        novo.add(id);
      }
      return novo;
    });
  }
}
