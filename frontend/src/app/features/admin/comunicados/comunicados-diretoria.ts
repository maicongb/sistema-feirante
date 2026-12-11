import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  ComunicadoAdmin,
  PedidoDeComunicado,
  SituacaoComunicado,
  VisibilidadeComunicado,
} from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { SeloComunicado } from '../../../shared/ui/selo-comunicado';
import { formatarData, formatarDiaMes } from '../../../shared/util/data';
import { focarPrimeiroErro } from '../../../shared/util/foco';

const TAMANHO = 20;
const MAX_TITULO = 120;
const MAX_TEXTO = 2000;

type Filtro = SituacaoComunicado | null;
type Erros = Partial<Record<'titulo' | 'texto' | 'visibilidade' | 'validoAte', string>>;

const FILTROS: { rotulo: string; valor: Filtro }[] = [
  { rotulo: 'Todos', valor: null },
  { rotulo: 'Vigentes', valor: 'VIGENTE' },
  { rotulo: 'Vencidos', valor: 'VENCIDO' },
  { rotulo: 'Retirados', valor: 'RETIRADO' },
];

/**
 * T-A10: a Diretoria publica, edita e retira comunicados (US-20). O formulário abre na própria tela. Retirar é
 * definitivo e some na hora para todos. Mudar um comunicado de "só associados" para "todo mundo" pede confirmação.
 * Tela só com rede: sem conexão o salvar falha na hora, sem deixar nada pendente (Arquitetura 5.3).
 */
@Component({
  selector: 'app-comunicados-diretoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, DialogoConfirmacao, EstadoVazio, FaixaAviso, SeloComunicado],
  template: `
    <main class="tela tela--larga">
      <h1 tabindex="-1">Comunicados</h1>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }

      @if (formAberto()) {
        <form (submit)="salvar($event)" novalidate aria-labelledby="titulo-form">
          <h2 id="titulo-form">{{ editandoId() === null ? 'Novo comunicado' : 'Editar comunicado' }}</h2>
          @if (erroForm(); as mensagem) {
            <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
          }
          <app-campo
            rotulo="Título"
            [(valor)]="campoTitulo"
            [erro]="erros().titulo ?? null"
            [dica]="campoTitulo().length + ' de ' + maxTitulo + ' letras'"
            autocompletar="off"
          />
          <app-campo
            rotulo="Texto"
            [(valor)]="campoTexto"
            [erro]="erros().texto ?? null"
            [dica]="campoTexto().length + ' de ' + maxTexto + ' letras'"
            [linhas]="6"
          />
          <fieldset class="publico" [attr.aria-describedby]="erros().visibilidade ? 'erro-visibilidade' : null">
            <legend>Quem pode ler</legend>
            <label class="opcao">
              <input type="radio" name="visibilidade" value="INTERNO" [checked]="visibilidade() === 'INTERNO'" (change)="visibilidade.set('INTERNO')" />
              Só associados
            </label>
            <label class="opcao">
              <input type="radio" name="visibilidade" value="PUBLICO" [checked]="visibilidade() === 'PUBLICO'" (change)="visibilidade.set('PUBLICO')" />
              Todo mundo, inclusive sem login
            </label>
            @if (erros().visibilidade; as mensagem) {
              <p id="erro-visibilidade" class="erro" role="alert">{{ mensagem }}</p>
            }
          </fieldset>
          @if (visibilidade() === 'PUBLICO') {
            <app-faixa-aviso variante="alerta">
              Qualquer pessoa vai poder ler. Não escreva telefone, endereço ou outro dado pessoal.
            </app-faixa-aviso>
          }
          <app-campo
            rotulo="Validade (opcional)"
            tipo="date"
            [(valor)]="validoAte"
            [erro]="erros().validoAte ?? null"
            dica="Vale durante esse dia."
          />
          <button appBotao type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            {{ editandoId() === null ? 'Publicar' : 'Salvar' }}
          </button>
          <button appBotao variante="secundario" type="button" (click)="fecharForm()">Cancelar</button>
        </form>
      } @else {
        <button appBotao type="button" (click)="novo()">Novo comunicado</button>
      }

      <div class="filtros" role="group" aria-label="Situação">
        @for (f of filtros; track f.rotulo) {
          <button type="button" class="filtro" [attr.aria-pressed]="filtro() === f.valor" (click)="filtrar(f.valor)">
            {{ f.rotulo }}
          </button>
        }
      </div>

      @if (erroLista(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar(true)">Tentar de novo</button>
      } @else if (carregando() && itens().length === 0) {
        <p class="apoio" role="status">Carregando...</p>
      } @else if (itens().length === 0) {
        <app-estado-vazio texto="Nenhum comunicado aqui." />
      } @else {
        <ul class="lista">
          @for (c of itens(); track c.id) {
            <li class="comunicado">
              <h2 class="titulo">{{ c.titulo }}</h2>
              <div class="selos">
                <app-selo-comunicado [tipo]="c.visibilidade === 'INTERNO' ? 'interno' : 'publico'" />
                <app-selo-comunicado [tipo]="selo(c.situacao)" />
              </div>
              <p class="apoio">
                Publicado em {{ diaMes(c.publicadoEm) }} ·
                @if (c.validoAte) { Válido até {{ data(c.validoAte) }} } @else { Sem validade }
              </p>
              <p class="apoio">Lido por {{ c.leituras }} de {{ c.totalAssociados }} associados</p>
              <div class="acoes">
                @if (c.situacao !== 'RETIRADO') {
                  <button appBotao variante="secundario" type="button" (click)="editar(c)">Editar</button>
                  <button appBotao variante="secundario" type="button" (click)="retirando.set(c)">Retirar</button>
                }
              </div>
            </li>
          }
        </ul>
        @if (itens().length < total()) {
          <button appBotao variante="secundario" type="button" [carregando]="carregando()" textoCarregando="Carregando..." (click)="verMais()">
            Ver mais
          </button>
        }
      }
    </main>

    @if (retirando(); as c) {
      <app-dialogo-confirmacao
        titulo="Retirar comunicado?"
        [texto]="'Retirar o comunicado “' + c.titulo + '”? Ele some agora para todos.'"
        rotuloConfirmar="Retirar"
        textoCarregando="Retirando..."
        variante="perigo"
        [erro]="erroDialogo()"
        [carregando]="salvando()"
        (confirmada)="retirar(c)"
        (cancelar)="retirando.set(null)"
      />
    }
    @if (confirmandoPublico()) {
      <app-dialogo-confirmacao
        titulo="Mostrar na vitrine?"
        texto="Este comunicado vai passar a aparecer na vitrine, para qualquer pessoa. Continuar?"
        rotuloConfirmar="Continuar"
        textoCarregando="Salvando..."
        [erro]="erroDialogo()"
        [carregando]="salvando()"
        (confirmada)="enviar()"
        (cancelar)="confirmandoPublico.set(false)"
      />
    }
  `,
  styles: `
    form {
      display: grid;
      gap: var(--feira-espaco-4);
      max-width: 560px;
    }
    .publico {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      font-weight: 600;
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: var(--feira-espaco-3);
      min-height: var(--feira-alvo);
    }
    .opcao input {
      width: 1.5em;
      height: 1.5em;
      flex: none;
    }
    .erro {
      color: var(--feira-erro);
      font-weight: 600;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .filtro {
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-texto);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
      cursor: pointer;
    }
    .filtro[aria-pressed='true'] {
      border-color: var(--feira-primaria);
      background: var(--feira-primaria);
      color: var(--feira-sobre-primaria);
    }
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
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
    }
    .titulo {
      font-size: var(--feira-fonte-secao);
      overflow-wrap: anywhere;
    }
    .selos,
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class ComunicadosDiretoria {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly filtros = FILTROS;
  protected readonly maxTitulo = MAX_TITULO;
  protected readonly maxTexto = MAX_TEXTO;
  protected readonly data = formatarData;
  protected readonly diaMes = formatarDiaMes;

  protected readonly itens = signal<ComunicadoAdmin[]>([]);
  protected readonly total = signal(0);
  protected readonly filtro = signal<Filtro>(null);
  protected readonly carregando = signal(false);
  protected readonly erroLista = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  private pagina = 0;
  /** Só a resposta do pedido mais recente vale. */
  private ultimoPedido = 0;

  protected readonly formAberto = signal(false);
  protected readonly editandoId = signal<number | null>(null);
  protected readonly campoTitulo = signal('');
  protected readonly campoTexto = signal('');
  protected readonly visibilidade = signal<VisibilidadeComunicado>('INTERNO');
  protected readonly validoAte = signal('');
  protected readonly erros = signal<Erros>({});
  protected readonly erroForm = signal<string | null>(null);
  protected readonly salvando = signal(false);
  private visibilidadeOriginal: VisibilidadeComunicado | null = null;

  protected readonly retirando = signal<ComunicadoAdmin | null>(null);
  protected readonly confirmandoPublico = signal(false);
  protected readonly erroDialogo = signal<string | null>(null);

  constructor() {
    void this.carregar(true);
  }

  protected selo(s: SituacaoComunicado): 'vigente' | 'vencido' | 'retirado' {
    return s === 'VIGENTE' ? 'vigente' : s === 'VENCIDO' ? 'vencido' : 'retirado';
  }

  protected filtrar(valor: Filtro): void {
    this.filtro.set(valor);
    void this.carregar(true);
  }

  protected verMais(): void {
    void this.carregar(false);
  }

  /** `reiniciar` volta à primeira página; senão acrescenta a próxima. */
  protected async carregar(reiniciar: boolean): Promise<void> {
    const pedido = ++this.ultimoPedido;
    const pagina = reiniciar ? 0 : this.pagina + 1;
    this.erroLista.set(null);
    this.carregando.set(true);
    try {
      const resposta = await firstValueFrom(this.api.comunicadosAdmin(this.filtro(), pagina, TAMANHO));
      if (pedido !== this.ultimoPedido) {
        return;
      }
      this.pagina = pagina;
      this.itens.set(reiniciar ? resposta.content : [...this.itens(), ...resposta.content]);
      this.total.set(resposta.totalElements);
    } catch (e) {
      if (pedido === this.ultimoPedido) {
        this.erroLista.set(paraErroApi(e).mensagem);
      }
    } finally {
      if (pedido === this.ultimoPedido) {
        this.carregando.set(false);
      }
    }
  }

  protected novo(): void {
    this.abrirForm(null, '', '', 'INTERNO', '');
  }

  protected editar(c: ComunicadoAdmin): void {
    this.abrirForm(c.id, c.titulo, c.texto, c.visibilidade, c.validoAte ?? '');
  }

  private abrirForm(id: number | null, titulo: string, texto: string, v: VisibilidadeComunicado, validade: string): void {
    this.aviso.set(null);
    this.editandoId.set(id);
    this.campoTitulo.set(titulo);
    this.campoTexto.set(texto);
    this.visibilidade.set(v);
    this.visibilidadeOriginal = id === null ? null : v;
    this.validoAte.set(validade);
    this.erros.set({});
    this.erroForm.set(null);
    this.formAberto.set(true);
  }

  protected fecharForm(): void {
    this.formAberto.set(false);
    this.editandoId.set(null);
  }

  /** Confere o que dá para conferir no aparelho; o servidor repete as mesmas regras. */
  private conferir(): Erros {
    const erros: Erros = {};
    const titulo = this.campoTitulo().trim();
    const texto = this.campoTexto().trim();
    if (!titulo) {
      erros.titulo = 'Escreva um título.';
    } else if (titulo.length > MAX_TITULO) {
      erros.titulo = `O título passa de ${MAX_TITULO} letras.`;
    }
    if (!texto) {
      erros.texto = 'Escreva o texto.';
    } else if (texto.length > MAX_TEXTO) {
      erros.texto = `O texto passa de ${MAX_TEXTO} letras.`;
    }
    return erros;
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.erroForm.set(null);
    const erros = this.conferir();
    this.erros.set(erros);
    if (Object.keys(erros).length > 0) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    // Passar de "só associados" para "todo mundo" muda quem lê: pede confirmação.
    if (this.editandoId() !== null && this.visibilidadeOriginal === 'INTERNO' && this.visibilidade() === 'PUBLICO') {
      this.erroDialogo.set(null);
      this.confirmandoPublico.set(true);
      return;
    }
    void this.enviar();
  }

  protected async enviar(): Promise<void> {
    const pedido: PedidoDeComunicado = {
      titulo: this.campoTitulo().trim(),
      texto: this.campoTexto().trim(),
      visibilidade: this.visibilidade(),
      validoAte: this.validoAte() || null,
    };
    const id = this.editandoId();
    this.salvando.set(true);
    try {
      await firstValueFrom(id === null ? this.api.publicarComunicado(pedido) : this.api.editarComunicado(id, pedido));
      this.confirmandoPublico.set(false);
      this.fecharForm();
      this.aviso.set(id === null ? 'Comunicado publicado.' : 'Comunicado salvo.');
      await this.carregar(true);
      this.focarTitulo();
    } catch (e) {
      const erro = paraErroApi(e);
      this.confirmandoPublico.set(false);
      if (erro.campos) {
        this.erros.set(erro.campos as Erros);
        focarPrimeiroErro(this.host.nativeElement);
      } else {
        this.erroForm.set(erro.codigo === 'COMUNICADO_NAO_ENCONTRADO' ? 'Este comunicado não existe mais.' : erro.mensagem);
      }
    } finally {
      this.salvando.set(false);
    }
  }

  protected async retirar(c: ComunicadoAdmin): Promise<void> {
    this.salvando.set(true);
    this.erroDialogo.set(null);
    try {
      await firstValueFrom(this.api.retirarComunicado(c.id));
      this.retirando.set(null);
      this.aviso.set('Comunicado retirado.');
      await this.carregar(true);
      this.focarTitulo();
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.status === 404) {
        // Já não existe: a lista é que estava velha.
        this.retirando.set(null);
        await this.carregar(true);
      } else {
        this.erroDialogo.set(erro.mensagem);
      }
    } finally {
      this.salvando.set(false);
    }
  }

  /** Depois de publicar ou retirar, o foco volta ao título da lista. */
  private focarTitulo(): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('h1')?.focus(), 0);
  }
}
