import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  AusenciaDoAssociado,
  DiaDaBanca,
  DiaDeFeira,
  LugarDaFeira,
} from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { diaSeguinte, formatarData, hojeIso, nomeDoDia } from '../../../shared/util/data';
import { focarPrimeiroErro } from '../../../shared/util/foco';

/**
 * FI-S3 (feira itinerante): na ficha do associado, em quais dias da semana a banca vai e as datas em que ela não
 * vai. Só a Diretoria marca (DD-3, DI-1). Encerrar um dia guarda o histórico. A falta continua paga (DD-2).
 */
@Component({
  selector: 'app-dias-na-feira',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, DialogoConfirmacao, FaixaAviso],
  template: `
    <section aria-labelledby="sec-dias-na-feira">
      <h2 id="sec-dias-na-feira">Dias na feira</h2>
      <p class="apoio">Os dias da semana em que a banca vai. A carteirinha do feirante mostra esses dias.</p>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      @if (carregado()) {
        @if (vigentes().length === 0) {
          <app-faixa-aviso variante="alerta">Sem dias marcados. Marque em quais dias a banca vai.</app-faixa-aviso>
        } @else {
          <ul class="lista">
            @for (d of vigentes(); track d.id) {
              <li>
                <span class="dados">
                  <strong>{{ nomeDoDia(d.diaSemana) }}</strong>
                  <span>{{ d.local ?? 'Sem lugar' }}{{ d.diaAtivo ? '' : ' (a feira não tem mais este dia)' }}</span>
                  <span class="apoio">{{ periodo(d) }}</span>
                </span>
                @if (!d.fim) {
                  <button appBotao variante="secundario" type="button" (click)="pedirEncerramento(d)">
                    Encerrar <span class="oculto">{{ nomeDoDia(d.diaSemana) }}</span>
                  </button>
                } @else {
                  <span class="acoes-dia">
                    <span class="selo-encerrado">Encerrado</span>
                    <button appBotao variante="secundario" type="button" (click)="pedirDesfazer(d)">
                      Desfazer encerramento <span class="oculto">de {{ nomeDoDia(d.diaSemana) }}</span>
                    </button>
                  </span>
                }
              </li>
            }
          </ul>
        }

        @if (diasParaMarcar().length > 0) {
          <form (submit)="marcarDia($event)" novalidate>
            <div class="campo">
              <label for="dia-da-banca">Dia da semana</label>
              <select
                id="dia-da-banca"
                class="controle"
                [attr.aria-invalid]="erroDia() ? 'true' : null"
                [attr.aria-describedby]="erroDia() ? 'dia-da-banca-erro' : null"
                (change)="diaEscolhido.set($any($event.target).value)"
              >
                <option value="" [selected]="!diaEscolhido()">Escolha o dia</option>
                @for (d of diasParaMarcar(); track d.diaSemana) {
                  <option [value]="d.diaSemana" [selected]="diaEscolhido() === '' + d.diaSemana">
                    {{ nomeDoDia(d.diaSemana) }}{{ nomeDoLugar(d.localId) ? ' · ' + nomeDoLugar(d.localId) : '' }}
                  </option>
                }
              </select>
              @if (erroDia(); as mensagem) {
                <p class="erro" id="dia-da-banca-erro" role="alert">{{ mensagem }}</p>
              }
            </div>
            <app-campo rotulo="A partir de" tipo="date" [(valor)]="inicio" [erro]="erroInicio()" />
            <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
              Marcar dia
            </button>
          </form>
        }

        @if (encerrados().length > 0) {
          <details>
            <summary>Dias encerrados ({{ encerrados().length }})</summary>
            <ul class="historico">
              @for (d of encerrados(); track d.id) {
                <li>{{ nomeDoDia(d.diaSemana) }} · {{ periodo(d) }}</li>
              }
            </ul>
          </details>
        }

        <h3>Não vai nestas datas</h3>
        <p class="apoio">Quando o feirante avisa que não vai. A banca sai da vitrine nesta data, mas a data continua na conta.</p>
        @if (ausencias().length > 0) {
          <ul class="lista">
            @for (a of ausencias(); track a.id) {
              <li>
                <strong>{{ nomeDoDia(a.diaSemana) }}, {{ data(a.data) }}</strong>
                <button appBotao variante="secundario" type="button" (click)="apagarAusencia(a)">
                  Tirar <span class="oculto">a data {{ data(a.data) }}</span>
                </button>
              </li>
            }
          </ul>
        }
        <form (submit)="marcarAusencia($event)" novalidate>
          <app-campo rotulo="Data em que não vai" tipo="date" [(valor)]="dataAusencia" [erro]="erroAusencia()" />
          <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Adicionar data
          </button>
        </form>
      } @else if (!erro()) {
        <p class="apoio" role="status">Carregando...</p>
      }
    </section>

    @if (encerrando(); as d) {
      <app-dialogo-confirmacao
        [titulo]="'Encerrar ' + nomeDoDia(d.diaSemana) + '?'"
        [texto]="textoEncerramento(d)"
        rotuloConfirmar="Encerrar"
        textoCarregando="Encerrando..."
        [erro]="erroEncerrar()"
        [carregando]="salvando()"
        (confirmada)="encerrar(d)"
        (cancelar)="encerrando.set(null)"
      >
        <app-campo rotulo="Até" tipo="date" [(valor)]="fim" />
      </app-dialogo-confirmacao>
    }

    @if (desfazendo(); as d) {
      <app-dialogo-confirmacao
        [titulo]="'Desfazer o encerramento de ' + nomeDoDia(d.diaSemana) + '?'"
        [texto]="textoDesfazer(d)"
        rotuloConfirmar="Desfazer encerramento"
        textoCarregando="Desfazendo..."
        [erro]="erroDesfazer()"
        [carregando]="salvando()"
        (confirmada)="desfazer(d)"
        (cancelar)="desfazendo.set(null)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    section {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      justify-items: start;
    }
    form {
      display: grid;
      gap: var(--feira-espaco-3);
      width: 100%;
      max-width: 480px;
    }
    h3 {
      margin: var(--feira-espaco-2) 0 0;
    }
    .lista,
    .historico {
      display: grid;
      gap: var(--feira-espaco-2);
      width: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      align-items: center;
      justify-content: space-between;
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
    }
    .dados {
      display: grid;
      gap: var(--feira-espaco-1);
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .historico {
      padding-top: var(--feira-espaco-2);
    }
    .acoes-dia {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      align-items: center;
    }
    /* Vermelho e com texto: o estado não depende só da cor. */
    .selo-encerrado {
      padding: var(--feira-espaco-1) var(--feira-espaco-2);
      border: 2px solid var(--feira-erro);
      border-radius: var(--feira-raio);
      color: var(--feira-erro);
      font-weight: 700;
    }
    summary {
      min-height: var(--feira-alvo);
      display: flex;
      align-items: center;
      cursor: pointer;
      font-weight: 600;
    }
    .campo {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-2);
    }
    label {
      font-weight: 600;
    }
    .erro {
      color: var(--feira-erro);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
  `,
})
export class DiasNaFeira implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly associadoId = input.required<number>();

  protected readonly dias = signal<DiaDaBanca[]>([]);
  protected readonly ausencias = signal<AusenciaDoAssociado[]>([]);
  protected readonly diasDeFeira = signal<DiaDeFeira[]>([]);
  protected readonly lugares = signal<LugarDaFeira[]>([]);
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);

  protected readonly diaEscolhido = signal('');
  protected readonly inicio = signal(hojeIso());
  protected readonly erroDia = signal<string | null>(null);
  protected readonly erroInicio = signal<string | null>(null);
  protected readonly dataAusencia = signal('');
  protected readonly erroAusencia = signal<string | null>(null);
  protected readonly encerrando = signal<DiaDaBanca | null>(null);
  protected readonly fim = signal('');
  protected readonly erroEncerrar = signal<string | null>(null);
  protected readonly desfazendo = signal<DiaDaBanca | null>(null);
  protected readonly erroDesfazer = signal<string | null>(null);

  protected readonly nomeDoDia = nomeDoDia;
  protected readonly data = formatarData;

  /** Os que valem hoje ou vão valer: sem fim, ou com fim de hoje em diante. */
  protected readonly vigentes = computed(() => {
    const hoje = hojeIso();
    return this.dias().filter((d) => !d.fim || d.fim >= hoje);
  });
  protected readonly encerrados = computed(() => {
    const hoje = hojeIso();
    return this.dias().filter((d) => !!d.fim && d.fim < hoje);
  });
  /** Dias ativos da feira que ainda não estão marcados (sem fim) para ele. */
  protected readonly diasParaMarcar = computed(() => {
    const abertos = new Set(this.dias().filter((d) => !d.fim).map((d) => d.diaSemana));
    return this.diasDeFeira().filter((d) => d.ativo && !abertos.has(d.diaSemana));
  });

  ngOnInit(): void {
    void this.carregar();
  }

  protected nomeDoLugar(localId: number | undefined): string {
    return this.lugares().find((l) => l.id === localId)?.nome ?? '';
  }

  protected periodo(d: DiaDaBanca): string {
    const hoje = hojeIso();
    const desde = d.inicio > hoje ? `a partir de ${formatarData(d.inicio)}` : `desde ${formatarData(d.inicio)}`;
    return d.fim ? `${desde} até ${formatarData(d.fim)}` : desde;
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      const id = this.associadoId();
      const [dias, ausencias, diasDeFeira, lugares] = await Promise.all([
        firstValueFrom(this.api.diasDaBanca(id)),
        firstValueFrom(this.api.ausencias(id)),
        firstValueFrom(this.api.diasDeFeira()),
        firstValueFrom(this.api.lugares()),
      ]);
      this.dias.set(dias);
      this.ausencias.set(ausencias);
      this.diasDeFeira.set(diasDeFeira);
      this.lugares.set(lugares);
      this.carregado.set(true);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    }
  }

  protected async marcarDia(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.aviso.set(null);
    this.erro.set(null);
    this.erroDia.set(this.diaEscolhido() ? null : 'Escolha o dia.');
    this.erroInicio.set(this.inicio() ? null : 'Informe a data.');
    if (this.erroDia() || this.erroInicio()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.salvando.set(true);
    try {
      const dia = await firstValueFrom(
        this.api.marcarDiaDaBanca(this.associadoId(), Number(this.diaEscolhido()), this.inicio()),
      );
      this.diaEscolhido.set('');
      this.inicio.set(hojeIso());
      this.dias.set(await firstValueFrom(this.api.diasDaBanca(this.associadoId())));
      this.aviso.set(`Dia marcado: ${nomeDoDia(dia.diaSemana)}, a partir de ${formatarData(dia.inicio)}.`);
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.campos?.['diaSemana'] || erro.campos?.['inicio']) {
        this.erroDia.set(erro.campos?.['diaSemana'] ?? null);
        this.erroInicio.set(erro.campos?.['inicio'] ?? null);
      } else {
        this.erroDia.set(erro.mensagem);
      }
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvando.set(false);
    }
  }

  protected pedirEncerramento(d: DiaDaBanca): void {
    this.aviso.set(null);
    this.erroEncerrar.set(null);
    const hoje = hojeIso();
    this.fim.set(d.inicio > hoje ? d.inicio : hoje);
    this.encerrando.set(d);
  }

  protected async encerrar(d: DiaDaBanca): Promise<void> {
    if (this.salvando()) {
      return;
    }
    if (!this.fim()) {
      this.erroEncerrar.set('Informe até quando ele vai neste dia.');
      return;
    }
    this.salvando.set(true);
    this.erroEncerrar.set(null);
    try {
      const encerrado = await firstValueFrom(this.api.encerrarDiaDaBanca(this.associadoId(), d.id, this.fim()));
      this.dias.update((lista) => lista.map((x) => (x.id === encerrado.id ? encerrado : x)));
      this.encerrando.set(null);
      this.aviso.set(
        `Dia encerrado: ${nomeDoDia(d.diaSemana)}. O último dia é ${formatarData(encerrado.fim ?? this.fim())}.`,
      );
    } catch (e) {
      const erro = paraErroApi(e);
      this.erroEncerrar.set(erro.campos?.['fim'] ?? erro.mensagem);
    } finally {
      this.salvando.set(false);
    }
  }

  /** "às segundas", "aos sábados": para as frases dos diálogos. */
  private aoDia(diaSemana: number): string {
    return `${diaSemana >= 6 ? 'aos' : 'às'} ${nomeDoDia(diaSemana).toLowerCase()}s`;
  }

  /** O último dia vale (a data "até" é inclusiva): ele só deixa de ir a partir do dia seguinte. */
  protected textoEncerramento(d: DiaDaBanca): string {
    const fim = this.fim();
    if (!fim) {
      return 'Informe o último dia em que ele vai neste dia da semana. O histórico é guardado.';
    }
    const dia = this.aoDia(d.diaSemana);
    return (
      `Ele vai ${dia} até ${formatarData(fim)}; esse dia ainda vale. ` +
      `A partir de ${formatarData(diaSeguinte(fim))}, deixa de ir ${dia}: sai da carteirinha, ` +
      'da vitrine nesse dia e da cobrança por dia. O histórico é guardado.'
    );
  }

  protected textoDesfazer(d: DiaDaBanca): string {
    const dia = this.aoDia(d.diaSemana);
    return (
      `Hoje o último dia dele ${dia} é ${formatarData(d.fim ?? '')}. Ao desfazer, o dia volta a valer sem data final: ` +
      `ele continua indo ${dia} depois dessa data, com a banca na carteirinha, na vitrine e na cobrança por dia.`
    );
  }

  protected pedirDesfazer(d: DiaDaBanca): void {
    this.aviso.set(null);
    this.erroDesfazer.set(null);
    this.desfazendo.set(d);
  }

  protected async desfazer(d: DiaDaBanca): Promise<void> {
    if (this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.erroDesfazer.set(null);
    try {
      const reaberto = await firstValueFrom(this.api.desfazerEncerramentoDaBanca(this.associadoId(), d.id));
      this.dias.update((lista) => lista.map((x) => (x.id === reaberto.id ? reaberto : x)));
      this.desfazendo.set(null);
      this.aviso.set(`Encerramento desfeito: ${nomeDoDia(d.diaSemana)} volta a valer, sem data final.`);
    } catch (e) {
      this.erroDesfazer.set(paraErroApi(e).mensagem);
    } finally {
      this.salvando.set(false);
    }
  }

  protected async marcarAusencia(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.aviso.set(null);
    this.erro.set(null);
    const data = this.dataAusencia();
    this.erroAusencia.set(!data ? 'Informe a data.' : data < hojeIso() ? 'Escolha hoje ou uma data futura.' : null);
    if (this.erroAusencia()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.salvando.set(true);
    try {
      await firstValueFrom(this.api.marcarAusencia(this.associadoId(), data));
      this.dataAusencia.set('');
      this.ausencias.set(await firstValueFrom(this.api.ausencias(this.associadoId())));
      this.aviso.set(`Marcado: não vai em ${formatarData(data)}.`);
    } catch (e) {
      const erro = paraErroApi(e);
      this.erroAusencia.set(erro.campos?.['data'] ?? erro.mensagem);
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvando.set(false);
    }
  }

  protected async apagarAusencia(a: AusenciaDoAssociado): Promise<void> {
    if (this.salvando()) {
      return;
    }
    this.aviso.set(null);
    this.erro.set(null);
    this.salvando.set(true);
    try {
      await firstValueFrom(this.api.apagarAusencia(this.associadoId(), a.id));
      this.ausencias.update((lista) => lista.filter((x) => x.id !== a.id));
      this.aviso.set(`A data ${formatarData(a.data)} foi tirada: ele vai nesse dia.`);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    } finally {
      this.salvando.set(false);
    }
  }
}
