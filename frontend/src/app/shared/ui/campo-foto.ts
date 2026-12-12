import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { ConexaoService } from '../../core/conexao.service';
import { paraErroApi } from '../../core/http/erro-api';
import { ReduzirFoto, lerComoDataUrl } from '../util/reduzir-foto';
import { Botao } from './botao';
import { FaixaAviso } from './faixa-aviso';

export const FOTO_NAO_E_FOTO = 'Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG.';
export const FOTO_GRANDE_DEMAIS = 'A foto é grande demais. Escolha outra foto.';
export const FOTO_NAO_ENVIADA = 'Foto não enviada.';
export const FOTO_SEM_CONEXAO = 'Sem conexão. Para salvar a foto é preciso internet.';

let proximo = 0;

/** Textos do campo; a foto do produto e da banca usa {@link TEXTOS_DA_FOTO}, o comprovante (F2-S4) os seus. */
export interface TextosDoCampoFoto {
  semFoto: string;
  carregando: string;
  alt: string;
  /** Nome acessível do seletor de arquivo; nulo = "Escolher arquivo da" + rótulo. */
  escolherArquivo: string | null;
  escolher: string;
  salvar: string;
  remover: string;
  salva: string;
  removida: string;
  naoEnviada: string;
  semConexao: string;
}

export const TEXTOS_DA_FOTO: TextosDoCampoFoto = {
  semFoto: 'Sem foto.',
  carregando: 'Carregando a foto...',
  alt: 'Prévia da foto',
  escolherArquivo: null,
  escolher: 'Escolher foto',
  salvar: 'Salvar foto',
  remover: 'Remover foto',
  salva: 'Foto salva.',
  removida: 'Foto removida.',
  naoEnviada: FOTO_NAO_ENVIADA,
  semConexao: FOTO_SEM_CONEXAO,
};

/** O que a tela devolve depois de salvar ou remover: o recurso com o `fotoId` novo. */
export interface ComFoto {
  fotoId?: string | null;
}

/**
 * Campo de foto do feirante (F2-S3): prévia, "Escolher foto", "Salvar foto" e "Remover foto". A foto é reduzida no
 * aparelho antes de subir e só sobe com conexão, fora da fila de escrita (DF-7). Se o envio falhar por rede, a
 * prévia continua na tela com "Tentar de novo" e a foto salva antes não muda.
 */
@Component({
  selector: 'app-campo-foto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso],
  template: `
    <section class="campo-foto" [attr.aria-labelledby]="idTitulo">
      <h2 [id]="idTitulo">{{ rotulo() }}</h2>
      @if (previa(); as endereco) {
        <img
          class="campo-foto__previa"
          [class.campo-foto__previa--retrato]="retrato()"
          [src]="endereco"
          [attr.alt]="textos().alt"
          width="160"
          [attr.height]="retrato() ? 240 : 120"
        />
      } @else if (carregando()) {
        <p class="apoio" role="status">{{ textos().carregando }}</p>
      } @else {
        <p class="apoio">{{ textos().semFoto }}</p>
      }
      <input
        #arquivo
        hidden
        type="file"
        accept="image/*"
        [id]="idArquivo"
        [attr.aria-label]="textos().escolherArquivo ?? 'Escolher arquivo da ' + rotulo().toLowerCase()"
        (change)="escolher($event)"
      />
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      @if ((escolhida() || atual()) && !online()) {
        <app-faixa-aviso variante="offline">{{ textos().semConexao }}</app-faixa-aviso>
      }
      <div class="campo-foto__acoes">
        @if (escolhida()) {
          @if (falhou()) {
            <button
              appBotao
              type="button"
              [carregando]="enviando()"
              textoCarregando="Enviando..."
              [attr.aria-disabled]="online() ? null : 'true'"
              (click)="salvar()"
            >
              Tentar de novo
            </button>
          } @else {
            <button
              appBotao
              type="button"
              [carregando]="enviando()"
              textoCarregando="Enviando..."
              [attr.aria-disabled]="online() ? null : 'true'"
              (click)="salvar()"
            >
              {{ textos().salvar }}
            </button>
          }
        }
        <button
          appBotao
          variante="secundario"
          type="button"
          [attr.aria-disabled]="ocupado() ? 'true' : null"
          (click)="!ocupado() && arquivo.click()"
        >
          {{ textos().escolher }}
        </button>
        @if (atual() && !escolhida()) {
          <button
            appBotao
            variante="perigo"
            type="button"
            [carregando]="removendo()"
            textoCarregando="Removendo..."
            [attr.aria-disabled]="online() ? null : 'true'"
            (click)="remover()"
          >
            {{ textos().remover }}
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    .campo-foto {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    h2 {
      font-size: var(--feira-fonte-secao);
      font-weight: 600;
      margin: 0;
    }
    .campo-foto__previa {
      width: 160px;
      max-width: 100%;
      height: 120px;
      object-fit: cover;
      border-radius: var(--feira-raio);
      background: var(--feira-neutro-fundo);
    }
    .campo-foto__previa--retrato {
      height: 240px;
      object-fit: contain;
    }
    .campo-foto__acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    [aria-disabled='true'] {
      opacity: 0.6;
      cursor: not-allowed;
    }
  `,
})
export class CampoFoto {
  private readonly reducao = inject(ReduzirFoto);
  private readonly conexao = inject(ConexaoService);

  /** Título da seção, por exemplo "Foto do produto". */
  readonly rotulo = input.required<string>();
  /** Foto salva hoje; nula sem foto. */
  readonly fotoId = input<string | null | undefined>(null);
  /** Busca a foto salva (a do próprio feirante, mesmo com a banca fora da vitrine). */
  readonly carregar = input.required<() => Observable<Blob>>();
  readonly enviar = input.required<(foto: Blob) => Observable<ComFoto>>();
  readonly apagar = input.required<() => Observable<ComFoto>>();
  /** Textos dos botões, avisos e prévia; o padrão é o da foto do produto e da banca. */
  readonly textos = input<TextosDoCampoFoto>(TEXTOS_DA_FOTO);
  /** Prévia mais alta e sem corte, para print de tela (comprovante). */
  readonly retrato = input(false);
  /** Avisa a tela do `fotoId` novo depois de salvar ou remover. */
  readonly trocou = output<string | null>();

  protected readonly idTitulo = `campo-foto-${++proximo}`;
  protected readonly idArquivo = `${this.idTitulo}-arquivo`;
  protected readonly online = this.conexao.online;

  /** Prévia da foto salva (data URL). */
  protected readonly atual = signal<string | null>(null);
  /** Foto escolhida e reduzida, ainda não salva. */
  protected readonly escolhida = signal<{ foto: Blob; previa: string } | null>(null);
  protected readonly carregando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly removendo = signal(false);
  protected readonly preparando = signal(false);
  protected readonly falhou = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly previa = computed(() => this.escolhida()?.previa ?? this.atual());
  protected readonly ocupado = computed(() => this.enviando() || this.removendo() || this.preparando());
  private carregadoPara: string | null = null;

  constructor() {
    effect(() => {
      const id = this.fotoId() ?? null;
      untracked(() => void this.mostrarSalva(id));
    });
  }

  protected async escolher(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.falhou.set(false);
    this.preparando.set(true);
    try {
      const foto = await this.reducao.reduzir(arquivo);
      if (!foto) {
        this.escolhida.set(null);
        this.erro.set(FOTO_NAO_E_FOTO);
        return;
      }
      this.escolhida.set({ foto, previa: await lerComoDataUrl(foto) });
    } catch {
      this.escolhida.set(null);
      this.erro.set(FOTO_NAO_E_FOTO);
    } finally {
      this.preparando.set(false);
    }
  }

  protected async salvar(): Promise<void> {
    const escolhida = this.escolhida();
    if (!escolhida || this.enviando() || !this.online()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.enviando.set(true);
    try {
      const resposta = await firstValueFrom(this.enviar()(escolhida.foto));
      const novo = resposta.fotoId ?? null;
      this.carregadoPara = novo;
      this.atual.set(escolhida.previa);
      this.escolhida.set(null);
      this.falhou.set(false);
      this.aviso.set(this.textos().salva);
      this.trocou.emit(novo);
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao || erro.status >= 500 || erro.status === 429 || erro.status < 0) {
        // A prévia fica; a foto salva antes não mudou.
        this.falhou.set(true);
        const naoEnviada = this.textos().naoEnviada;
        this.erro.set(erro.status === 429 ? `${naoEnviada} ${erro.mensagem}` : naoEnviada);
      } else {
        this.escolhida.set(null);
        this.falhou.set(false);
        this.erro.set(this.mensagemDeRecusa(erro.status, erro.codigo, erro.mensagem));
      }
    } finally {
      this.enviando.set(false);
    }
  }

  protected async remover(): Promise<void> {
    if (this.removendo() || !this.online()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.removendo.set(true);
    try {
      await firstValueFrom(this.apagar()());
      this.carregadoPara = null;
      this.atual.set(null);
      this.aviso.set(this.textos().removida);
      this.trocou.emit(null);
    } catch (e) {
      const erro = paraErroApi(e);
      this.erro.set(erro.semConexao ? this.textos().semConexao : erro.mensagem);
    } finally {
      this.removendo.set(false);
    }
  }

  private mensagemDeRecusa(status: number, codigo: string | undefined, mensagem: string): string {
    if (status === 413 || codigo === 'FOTO_GRANDE_DEMAIS') {
      return FOTO_GRANDE_DEMAIS;
    }
    if (codigo === 'FOTO_INVALIDA') {
      return FOTO_NAO_E_FOTO;
    }
    return mensagem;
  }

  /** Mostra a foto salva; sem foto, limpa a prévia. Não busca de novo a que já está na tela. */
  private async mostrarSalva(id: string | null): Promise<void> {
    if (id === this.carregadoPara) {
      return;
    }
    this.carregadoPara = id;
    if (!id) {
      this.atual.set(null);
      return;
    }
    this.carregando.set(true);
    try {
      const foto = await firstValueFrom(this.carregar()());
      if (this.carregadoPara === id) {
        this.atual.set(await lerComoDataUrl(foto));
      }
    } catch {
      // Sem rede ou sem foto: a tela continua; o feirante pode escolher outra.
      if (this.carregadoPara === id) {
        this.atual.set(null);
      }
    } finally {
      this.carregando.set(false);
    }
  }
}
