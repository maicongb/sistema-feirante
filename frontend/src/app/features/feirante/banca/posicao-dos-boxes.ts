import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, BoxDoFeirante } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { arredondarCoordenada, lerCoordenada, textoDaCoordenada } from '../../../shared/util/coordenada';
import { linkDoBoxNoMapa } from '../../../shared/util/mapa';

/** Pede a posição do aparelho e devolve o ponto ou a frase para a tela (negado, sem sinal, demorou). */
export function posicaoDoAparelho(): Promise<{ latitude: number; longitude: number; precisao: number }> {
  return new Promise((resolver, rejeitar) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      rejeitar(new Error('Este aparelho não informa a localização. Digite a latitude e a longitude.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolver({ latitude: p.coords.latitude, longitude: p.coords.longitude, precisao: p.coords.accuracy }),
      (e) =>
        rejeitar(
          new Error(
            e.code === 1
              ? 'Sem permissão para usar a localização. Libere nas configurações do navegador ou digite a latitude e a longitude.'
              : e.code === 3
                ? 'Não consegui a localização a tempo. Vá para um lugar aberto e tente de novo, ou digite a latitude e a longitude.'
                : 'Não consegui a localização agora. Tente de novo ou digite a latitude e a longitude.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

/** Um box do feirante: a posição de hoje, o botão de usar a localização do aparelho e os campos para digitar. */
@Component({
  selector: 'app-posicao-do-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, FaixaAviso],
  template: `
    <section class="box" [attr.aria-label]="'Box ' + box().numero + ', ' + box().local">
      <h2>Box {{ box().numero }}</h2>
      <p class="apoio">{{ box().local }} · {{ box().setor }}</p>
      <p class="apoio" role="status">
        @if (guardada(); as g) {
          Posição marcada: {{ g.latitude }}, {{ g.longitude }}.
          @if (link(); as ver) {
            <a [href]="ver" target="_blank" rel="noopener">Ver no mapa <span class="oculto">(box {{ box().numero }})</span></a>
          }
        } @else {
          Ainda sem posição.
        }
      </p>
      <button appBotao variante="secundario" type="button" [carregando]="localizando()" textoCarregando="Buscando..."
        (click)="usarMinhaLocalizacao()">
        Usar minha localização agora
      </button>
      <form (submit)="salvar($event)" novalidate>
        <app-campo rotulo="Latitude" [(valor)]="latitude" modoDeEntrada="text" [maximo]="12" autocompletar="off"
          dica="Ex.: -15,876500" [erro]="erros()['latitude'] ?? null" />
        <app-campo rotulo="Longitude" [(valor)]="longitude" modoDeEntrada="text" [maximo]="13" autocompletar="off"
          dica="Ex.: -48,098700" [erro]="erros()['longitude'] ?? null" />
        <div role="status">
          @if (aviso(); as texto) {
            <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
          }
        </div>
        @if (erro(); as mensagem) {
          <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        }
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Salvar posição
          </button>
          @if (guardada()) {
            <button appBotao variante="secundario" type="button" [desabilitado]="salvando()" (click)="apagar()">
              Apagar posição
            </button>
          }
        </div>
      </form>
    </section>
  `,
  styles: `
    .box {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
    }
    h2,
    p {
      margin: 0;
    }
    form {
      display: grid;
      gap: var(--feira-espaco-3);
    }
  `,
})
export class PosicaoDoBox {
  private readonly api = inject(ApiService);

  readonly box = input.required<BoxDoFeirante>();
  /** Avisa a tela, com o box já atualizado, para ela trocar o da lista. */
  readonly mudou = output<BoxDoFeirante>();

  protected readonly latitude = signal('');
  protected readonly longitude = signal('');
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly salvando = signal(false);
  protected readonly localizando = signal(false);

  protected readonly guardada = computed(() => {
    const b = this.box();
    return b.latitude === undefined || b.longitude === undefined
      ? null
      : { latitude: textoDaCoordenada(b.latitude), longitude: textoDaCoordenada(b.longitude) };
  });
  protected readonly link = computed(() => linkDoBoxNoMapa(this.box()));

  constructor() {
    // Os campos começam com a posição guardada, para o feirante só corrigir o que mudou.
    queueMicrotask(() => this.preencher(this.box()));
  }

  private preencher(b: BoxDoFeirante): void {
    this.latitude.set(textoDaCoordenada(b.latitude));
    this.longitude.set(textoDaCoordenada(b.longitude));
  }

  /** Preenche os campos com a localização do aparelho; quem confere e toca em "Salvar posição" é o feirante. */
  protected async usarMinhaLocalizacao(): Promise<void> {
    if (this.localizando()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.semConexao.set(false);
    this.localizando.set(true);
    try {
      const p = await posicaoDoAparelho();
      this.latitude.set(textoDaCoordenada(arredondarCoordenada(p.latitude)));
      this.longitude.set(textoDaCoordenada(arredondarCoordenada(p.longitude)));
      this.erros.set({});
      this.aviso.set(
        p.precisao > 50
          ? `Localização pegou, com erro de uns ${Math.round(p.precisao)} metros. Se puder, vá para um lugar aberto e toque de novo. Depois toque em Salvar posição.`
          : 'Localização pegou. Toque em Salvar posição.',
      );
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não consegui a localização agora.');
    } finally {
      this.localizando.set(false);
    }
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.semConexao.set(false);
    const lat = lerCoordenada(this.latitude(), 'latitude');
    const lon = lerCoordenada(this.longitude(), 'longitude');
    const erros: Record<string, string> = {};
    if ('erro' in lat) {
      erros['latitude'] = lat.erro;
    }
    if ('erro' in lon) {
      erros['longitude'] = lon.erro;
    }
    this.erros.set(erros);
    if ('erro' in lat || 'erro' in lon) {
      return;
    }
    this.salvando.set(true);
    try {
      const salvo = await firstValueFrom(this.api.posicionarBox(this.box().id, lat.valor, lon.valor));
      this.mudou.emit(salvo);
      this.preencher(salvo);
      this.aviso.set('Posição salva.');
    } catch (e) {
      this.tratar(e);
    } finally {
      this.salvando.set(false);
    }
  }

  protected async apagar(): Promise<void> {
    if (this.salvando()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.semConexao.set(false);
    this.salvando.set(true);
    try {
      await firstValueFrom(this.api.apagarPosicaoDoBox(this.box().id));
      const { latitude, longitude, ...semPosicao } = this.box();
      void latitude;
      void longitude;
      this.mudou.emit(semPosicao);
      this.preencher(semPosicao);
      this.aviso.set('Posição apagada.');
    } catch (e) {
      this.tratar(e);
    } finally {
      this.salvando.set(false);
    }
  }

  private tratar(e: unknown): void {
    const erro = paraErroApi(e);
    this.semConexao.set(erro.semConexao);
    if (erro.campos) {
      this.erros.set(erro.campos);
    }
    this.erro.set(erro.semConexao ? 'Sem conexão. O que você digitou fica aqui; toque de novo quando voltar.' : erro.mensagem);
  }
}

/**
 * A posição de cada box do feirante no mapa. Serve para ele achar o ponto e para o cliente saber qual é o box e
 * chegar nele (docs/plano-posicao-do-box.md). Só funciona com conexão, fora da fila de envio: é um ajuste raro.
 */
@Component({
  selector: 'app-posicao-dos-boxes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, PosicaoDoBox, RouterLink],
  template: `
    <main class="tela">
      <a class="voltar" routerLink="/minha-banca">Voltar para a minha banca</a>
      <h1>Posição dos meus boxes</h1>
      <p class="apoio">
        Marque onde fica cada box no mapa. O cliente vê o botão "Ver o box no mapa" na sua banca e na reserva.
        Fique em pé na frente do box e toque em "Usar minha localização agora". Dá para trocar a posição quando quiser.
      </p>
      @if (boxes(); as lista) {
        @if (lista.length === 0) {
          <app-faixa-aviso variante="info">
            Você ainda não tem box vinculado. Fale com a Diretoria para vincular o seu box.
          </app-faixa-aviso>
        }
        @for (b of lista; track b.id) {
          <app-posicao-do-box [box]="b" (mudou)="trocar($event)" />
        }
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    h1,
    p {
      margin: 0;
    }
  `,
})
export class PosicaoDosBoxes {
  private readonly api = inject(ApiService);

  protected readonly boxes = signal<BoxDoFeirante[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.boxes.set(await firstValueFrom(this.api.boxesDoFeirante()));
    } catch (e) {
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }

  protected trocar(box: BoxDoFeirante): void {
    this.boxes.update((l) => (l ?? []).map((b) => (b.id === box.id ? box : b)));
  }
}
