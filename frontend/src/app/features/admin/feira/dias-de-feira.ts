import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, DiaDeFeira, LugarDaFeira } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { NOMES_DOS_DIAS } from '../../../shared/util/data';
import { focarPrimeiroErro } from '../../../shared/util/foco';

interface LinhaDoDia {
  diaSemana: number;
  nome: string;
  ativo: boolean;
  abertura: string;
  fechamento: string;
  localId: number | null;
  erro: string | null;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * T-A6 (S2): dias e horários de funcionamento da feira (US-10). Dia desativado não aparece na vitrine. Na feira
 * itinerante (FI-S1), cada dia tem o seu lugar de costume.
 */
@Component({
  selector: 'app-dias-de-feira',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <h1>Dias de feira</h1>
      <p class="apoio">Marque os dias em que a feira funciona, o horário e o lugar de cada um. Dia desmarcado não aparece na vitrine.</p>
      <p class="apoio">
        Para cadastrar um lugar ou mudar a feira de uma data (cancelada ou em outro lugar), use
        <a routerLink="/diretoria/lugares">Lugares e mudanças</a>.
      </p>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      @if (carregado()) {
        <form (submit)="salvar($event)" novalidate>
          @for (l of linhas(); track l.diaSemana; let i = $index) {
            <fieldset [attr.aria-describedby]="l.erro ? 'erro-dia-' + l.diaSemana : null">
              <legend class="oculto">{{ l.nome }}</legend>
              <label class="dia">
                <input type="checkbox" [checked]="l.ativo" (change)="alterar(i, 'ativo', $any($event.target).checked)" />
                {{ l.nome }}
              </label>
              <div class="horas">
                <label [for]="'abertura-' + l.diaSemana">Abre <span class="oculto">({{ l.nome }})</span></label>
                <input
                  type="time"
                  class="controle"
                  [id]="'abertura-' + l.diaSemana"
                  [value]="l.abertura"
                  [disabled]="!l.ativo"
                  [attr.aria-invalid]="l.erro ? 'true' : null"
                  (change)="alterar(i, 'abertura', $any($event.target).value)"
                />
                <label [for]="'fechamento-' + l.diaSemana">Fecha <span class="oculto">({{ l.nome }})</span></label>
                <input
                  type="time"
                  class="controle"
                  [id]="'fechamento-' + l.diaSemana"
                  [value]="l.fechamento"
                  [disabled]="!l.ativo"
                  [attr.aria-invalid]="l.erro ? 'true' : null"
                  (change)="alterar(i, 'fechamento', $any($event.target).value)"
                />
              </div>
              <div class="lugar">
                <label [for]="'lugar-' + l.diaSemana">Lugar <span class="oculto">({{ l.nome }})</span></label>
                <select
                  class="controle"
                  [id]="'lugar-' + l.diaSemana"
                  [disabled]="!l.ativo"
                  (change)="alterar(i, 'localId', $any($event.target).value)"
                >
                  @if (l.localId === null) {
                    <option value="" selected>Escolha o lugar</option>
                  }
                  @for (lugar of opcoes(l); track lugar.id) {
                    <option [value]="lugar.id" [selected]="lugar.id === l.localId">{{ lugar.nome }}</option>
                  }
                </select>
              </div>
              @if (l.erro; as mensagem) {
                <p class="erro" [id]="'erro-dia-' + l.diaSemana" role="alert">{{ mensagem }}</p>
              }
            </fieldset>
          }
          <div class="tela__acoes">
            <button appBotao type="submit" [carregando]="salvando()" textoCarregando="Salvando...">Salvar dias de feira</button>
          </div>
        </form>
      }
    </main>
  `,
  styles: `
    form {
      display: grid;
      gap: var(--feira-espaco-3);
      max-width: 560px;
    }
    fieldset {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: var(--feira-espaco-3);
      border: none;
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .dia {
      display: flex;
      gap: var(--feira-espaco-2);
      align-items: center;
      min-height: 48px;
      font-weight: 600;
    }
    /* A área de toque é o rótulo inteiro (48 px); a caixa só fica maior para ser vista. */
    .dia input {
      margin: 0 var(--feira-espaco-2);
      transform: scale(1.5);
      accent-color: var(--feira-primaria);
    }
    /* No celular, abertura e fechamento ficam um embaixo do outro: lado a lado não cabem em 360 px. */
    .horas {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: var(--feira-espaco-2);
      align-items: center;
    }
    @media (min-width: 480px) {
      .horas {
        grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 1fr);
      }
    }
    .lugar {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: var(--feira-espaco-2);
      align-items: center;
    }
    .lugar select:disabled,
    .horas input:disabled {
      opacity: 0.5;
    }
    .erro {
      margin: 0;
      color: var(--feira-erro);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
  `,
})
export class DiasDeFeira implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly linhas = signal<LinhaDoDia[]>([]);
  protected readonly lugares = signal<LugarDaFeira[]>([]);
  protected readonly carregado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  ngOnInit(): void {
    void this.carregar();
  }

  /** Os lugares ativos e, se o dia está num lugar desativado, também esse (para não sumir da tela). */
  protected opcoes(l: LinhaDoDia): LugarDaFeira[] {
    return this.lugares().filter((lugar) => lugar.ativo || lugar.id === l.localId);
  }

  protected alterar(
    indice: number,
    campo: 'ativo' | 'abertura' | 'fechamento' | 'localId',
    valor: string | boolean,
  ): void {
    this.aviso.set(null);
    this.linhas.update((linhas) =>
      linhas.map((l, i) => {
        if (i !== indice) {
          return l;
        }
        const nova: LinhaDoDia =
          campo === 'localId'
            ? { ...l, localId: valor ? Number(valor) : null, erro: null }
            : { ...l, [campo]: valor, erro: null };
        if (campo === 'ativo' && valor === true) {
          nova.abertura ||= '06:00';
          nova.fechamento ||= '12:00';
          nova.localId ??= this.lugares().find((lugar) => lugar.ativo)?.id ?? null;
        }
        return nova;
      }),
    );
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    const validadas = this.linhas().map((l) => ({ ...l, erro: this.validar(l) }));
    this.linhas.set(validadas);
    if (validadas.some((l) => l.erro)) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    // Só vai para o servidor o dia que tem horário: um dia nunca configurado e desmarcado não existe.
    const dias: DiaDeFeira[] = validadas
      .filter((l) => l.ativo || (l.abertura && l.fechamento))
      .map((l) => {
        const dia: DiaDeFeira = { diaSemana: l.diaSemana, abertura: l.abertura, fechamento: l.fechamento, ativo: l.ativo };
        if (l.localId !== null) {
          dia.localId = l.localId;
        }
        return dia;
      });
    this.salvando.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    try {
      this.preencher(await firstValueFrom(this.api.salvarDiasDeFeira(dias)));
      this.aviso.set('Dias de feira salvos.');
    } catch (e) {
      const erro = paraErroApi(e);
      this.erro.set(erro.mensagem);
    } finally {
      this.salvando.set(false);
    }
  }

  private validar(l: LinhaDoDia): string | null {
    if (!l.ativo) {
      return null;
    }
    if (!HORA.test(l.abertura) || !HORA.test(l.fechamento)) {
      return `Informe a abertura e o fechamento de ${l.nome.toLowerCase()}.`;
    }
    if (l.fechamento <= l.abertura) {
      return 'O fechamento precisa ser depois da abertura.';
    }
    return null;
  }

  private async carregar(): Promise<void> {
    try {
      const [dias, lugares] = await Promise.all([
        firstValueFrom(this.api.diasDeFeira()),
        firstValueFrom(this.api.lugares()),
      ]);
      this.lugares.set(lugares);
      this.preencher(dias);
      this.carregado.set(true);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    }
  }

  private preencher(dias: DiaDeFeira[]): void {
    this.linhas.set(
      NOMES_DOS_DIAS.map((nome, i) => {
        const dia = dias.find((d) => d.diaSemana === i + 1);
        return {
          diaSemana: i + 1,
          nome,
          ativo: dia?.ativo ?? false,
          abertura: dia?.abertura ?? '',
          fechamento: dia?.fechamento ?? '',
          localId: dia?.localId ?? null,
          erro: null,
        };
      }),
    );
  }
}
