import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { ApiService } from '../../../core/http/api.service';
import { Botao } from '../../../shared/ui/botao';
import { BotaoDocumento } from '../../../shared/ui/botao-documento';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { SeloComunicado } from '../../../shared/ui/selo-comunicado';
import { formatarData, formatarDiaMes } from '../../../shared/util/data';
import { ComunicadosFeirante } from './comunicados-feirante';

/**
 * T-F10: o feirante lê os comunicados da associação (US-21). Expandir o cartão mostra o texto e marca como lido;
 * só ver a lista não marca. O texto é puro: aparece escapado, com as quebras de linha, nunca como HTML.
 * Sem rede, a lista vem do aparelho e a marca de leitura entra na fila.
 * F2-S6: o PDF anexado é baixado na hora, sem abrir o texto e sem marcar como lido; nunca fica no aparelho.
 */
@Component({
  selector: 'app-comunicados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, BotaoDocumento, EstadoVazio, FaixaAviso, SeloComunicado],
  template: `
    <main class="tela">
      <h1 tabindex="-1">Comunicados</h1>
      @if (comunicados.guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      @if (comunicados.lista(); as lista) {
        @if (lista.length === 0) {
          <app-estado-vazio texto="Nenhum comunicado no momento." />
        } @else {
          <ul class="lista">
            @for (c of lista; track c.id) {
              <li class="comunicado" [class.novo]="!c.lido">
                <h2 class="titulo">{{ c.titulo }}</h2>
                <div class="selos">
                  @if (!c.lido) {
                    <app-selo-comunicado tipo="novo" />
                  }
                  <app-selo-comunicado [tipo]="c.visibilidade === 'INTERNO' ? 'interno' : 'publico'" />
                </div>
                <p class="apoio">
                  Publicado em {{ diaMes(c.publicadoEm) }}@if (c.validoAte) { · Válido até {{ data(c.validoAte) }} }
                </p>
                @if (c.documentoTamanhoBytes; as bytes) {
                  <app-botao-documento [comunicadoId]="c.id" [tamanhoBytes]="bytes" [pedir]="baixar" />
                }
                @if (aberto(c.id)) {
                  <p class="texto" [id]="'texto-' + c.id">{{ c.texto }}</p>
                }
                <button
                  appBotao
                  variante="secundario"
                  type="button"
                  [attr.aria-expanded]="aberto(c.id)"
                  [attr.aria-controls]="'texto-' + c.id"
                  (click)="alternar(c.id)"
                >
                  {{ aberto(c.id) ? 'Fechar' : 'Ler' }}<span class="oculto">: {{ c.titulo }}</span>
                </button>
              </li>
            }
          </ul>
        }
      } @else if (comunicados.erro(); as mensagem) {
        <app-faixa-aviso [variante]="comunicados.semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="comunicados.carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .comunicado {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid transparent;
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .comunicado.novo {
      border-color: var(--feira-info);
      background: var(--feira-info-fundo);
    }
    .titulo {
      font-size: var(--feira-fonte-secao);
      overflow-wrap: anywhere;
    }
    .selos {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .texto {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class Comunicados {
  private readonly api = inject(ApiService);
  protected readonly comunicados = inject(ComunicadosFeirante);
  protected readonly baixar = (id: number) => this.api.documentoDoFeirante(id);
  protected readonly data = formatarData;
  protected readonly diaMes = formatarDiaMes;
  private readonly abertos = signal<ReadonlySet<number>>(new Set());

  constructor() {
    void this.comunicados.carregar();
  }

  protected aberto(id: number): boolean {
    return this.abertos().has(id);
  }

  /** Abrir marca como lido; fechar não desmarca. */
  protected alternar(id: number): void {
    const abrindo = !this.aberto(id);
    this.abertos.update((s) => {
      const novo = new Set(s);
      if (abrindo) {
        novo.add(id);
      } else {
        novo.delete(id);
      }
      return novo;
    });
    if (abrindo) {
      void this.comunicados.marcarLido(id);
    }
  }
}
