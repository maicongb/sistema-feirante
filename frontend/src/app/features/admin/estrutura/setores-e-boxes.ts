import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, Box, LugarDaFeira, Setor } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { formatarDinheiro, lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { lerCoordenada, textoDaCoordenada } from '../../../shared/util/coordenada';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';

interface GrupoDeBoxes {
  setor: Setor;
  boxes: Box[];
}

/**
 * T-A5 (S2): setores e boxes numerados (US-08). Vincular a associado fica na ficha do associado (US-09).
 * FI-S2: cada lugar da feira tem os seus setores e boxes; a Diretoria escolhe o lugar no alto da tela.
 */
@Component({
  selector: 'app-setores-e-boxes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, DialogoConfirmacao, EstadoVazio, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <h1>Setores e boxes</h1>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      }

      @if (lugares().length > 0) {
        <div class="campo lugar">
          <label for="lugar-dos-setores">Lugar</label>
          <select id="lugar-dos-setores" class="controle" [value]="lugarId()" (change)="escolherLugar($any($event.target).value)">
            @for (l of lugaresParaEscolher(); track l.id) {
              <option [value]="l.id">{{ l.nome }}{{ l.ativo ? '' : ' (desativado)' }}</option>
            }
          </select>
          <p class="apoio">Cada lugar tem os seus setores e boxes. O mesmo número de box pode existir em outro lugar.</p>
        </div>
      }

      <section aria-labelledby="sec-setores">
        <h2 id="sec-setores">Setores</h2>
        <form (submit)="criarSetor($event)" novalidate>
          <app-campo rotulo="Nome do novo setor" [(valor)]="nomeSetor" [erro]="erroSetor()" [maximo]="80" autocompletar="off" />
          <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Adicionar setor
          </button>
        </form>
        @if (setoresDoLugar().length === 0 && carregado()) {
          <p class="apoio">Nenhum setor cadastrado. Comece pelos setores: todo box pertence a um.</p>
        } @else {
          <ul class="lista">
            @for (s of setoresDoLugar(); track s.id) {
              <li>
                @if (editandoSetor()?.id === s.id) {
                  <form class="edicao" (submit)="salvarSetor($event, s)" novalidate>
                    <app-campo rotulo="Novo nome do setor" [(valor)]="nomeEdicao" [erro]="erroEdicao()" [maximo]="80" autocompletar="off" />
                    <div class="botoes">
                      <button appBotao variante="secundario" type="submit">Salvar nome</button>
                      <button appBotao variante="secundario" type="button" (click)="editandoSetor.set(null)">Cancelar</button>
                    </div>
                  </form>
                } @else {
                  <span><strong>{{ s.nome }}</strong>&ngsp;<span class="apoio">{{ contagem(s.id) }}</span></span>
                  <div class="botoes">
                    <button appBotao variante="secundario" type="button" (click)="editarSetor(s)">
                      Renomear <span class="oculto">setor {{ s.nome }}</span>
                    </button>
                    <button appBotao variante="secundario" type="button" (click)="removerSelecionado.set(s)">
                      Remover <span class="oculto">setor {{ s.nome }}</span>
                    </button>
                  </div>
                }
              </li>
            }
          </ul>
        }
      </section>

      <section aria-labelledby="sec-boxes">
        <h2 id="sec-boxes">Boxes</h2>
        @if (setoresDoLugar().length > 0) {
          <form (submit)="salvarBox($event)" novalidate>
            <app-campo
              [rotulo]="editandoBox() ? 'Número do box ' + editandoBox()!.numero : 'Número do novo box'"
              [(valor)]="numeroBox"
              [erro]="erroNumero()"
              [maximo]="20"
              autocompletar="off"
            />
            <div class="campo">
              <label for="setor-do-box">Setor do box</label>
              <select
                id="setor-do-box"
                class="controle"
                [value]="setorDoBox()"
                (change)="setorDoBox.set($any($event.target).value)"
                [attr.aria-invalid]="erroSetorDoBox() ? 'true' : null"
                [attr.aria-describedby]="erroSetorDoBox() ? 'setor-do-box-erro' : null"
              >
                <option value="">Escolha o setor</option>
                @for (s of setoresDoLugar(); track s.id) {
                  <option [value]="s.id">{{ s.nome }}</option>
                }
              </select>
              @if (erroSetorDoBox(); as mensagem) {
                <p class="erro" id="setor-do-box-erro" role="alert">{{ mensagem }}</p>
              }
            </div>
            <div class="botoes">
              <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
                {{ editandoBox() ? 'Salvar box' : 'Adicionar box' }}
              </button>
              @if (editandoBox()) {
                <button appBotao variante="secundario" type="button" (click)="cancelarBox()">Cancelar</button>
              }
            </div>
          </form>
        }
        @if (boxesDoLugar().length === 0 && carregado()) {
          <app-estado-vazio texto="Nenhum box cadastrado" />
        }
        @for (g of grupos(); track g.setor.id) {
          <h3>{{ g.setor.nome }}</h3>
          <ul class="lista">
            @for (b of g.boxes; track b.id) {
              <li>
                <span>
                  <strong>Box {{ b.numero }}</strong>
                  @if (b.titular; as t) {
                    · <a [routerLink]="['/diretoria/associados', t.id]">{{ t.nome }}</a>
                  } @else {
                    · <span class="apoio">Livre</span>
                  }
                </span>
                <span class="apoio">{{ valorDoBox(b) }}{{ b.latitude !== undefined ? ' · Com posição no mapa' : '' }}</span>
                <div class="botoes">
                  <button appBotao variante="secundario" type="button" (click)="abrirPosicao(b)">
                    Posição <span class="oculto">do box {{ b.numero }} no mapa</span>
                  </button>
                  <button appBotao variante="secundario" type="button" (click)="abrirValor(b)">
                    Valor <span class="oculto">do box {{ b.numero }}</span>
                  </button>
                  <button appBotao variante="secundario" type="button" (click)="editarBox(b)">
                    Alterar <span class="oculto">box {{ b.numero }}</span>
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </main>

    @if (valorSelecionado(); as b) {
      <app-dialogo-confirmacao
        [titulo]="'Valor do box ' + b.numero"
        texto="Vale para as próximas mensalidades. Zero isenta o box. Mensalidades já geradas não mudam."
        rotuloConfirmar="Salvar valor"
        textoCarregando="Salvando..."
        [erro]="erroValor()"
        [carregando]="salvando()"
        (confirmada)="salvarValor(b, false)"
        (cancelar)="valorSelecionado.set(null)"
      >
        <app-campo rotulo="Valor deste box (R$)" [(valor)]="valorTexto" modoDeEntrada="decimal" [maximo]="12" autocompletar="off" />
        <button appBotao variante="secundario" type="button" (click)="salvarValor(b, true)">Voltar ao valor padrão</button>
      </app-dialogo-confirmacao>
    }

    @if (posicaoSelecionada(); as b) {
      <app-dialogo-confirmacao
        [titulo]="'Posição do box ' + b.numero + ' no mapa'"
        texto="O cliente vê o botão Ver o box no mapa. O feirante dono do box também pode marcar a posição pelo celular dele. Para apagar, deixe os dois campos em branco."
        rotuloConfirmar="Salvar posição"
        textoCarregando="Salvando..."
        [erro]="erroPosicao()"
        [carregando]="salvando()"
        (confirmada)="salvarPosicao(b)"
        (cancelar)="posicaoSelecionada.set(null)"
      >
        <app-campo rotulo="Latitude" [(valor)]="latitudeTexto" modoDeEntrada="text" [maximo]="12" autocompletar="off" dica="Ex.: -15,876500" />
        <app-campo rotulo="Longitude" [(valor)]="longitudeTexto" modoDeEntrada="text" [maximo]="13" autocompletar="off" dica="Ex.: -48,098700" />
      </app-dialogo-confirmacao>
    }

    @if (removerSelecionado(); as s) {
      <app-dialogo-confirmacao
        [titulo]="'Remover o setor ' + s.nome + '?'"
        texto="Só dá para remover um setor sem boxes."
        rotuloConfirmar="Remover setor"
        textoCarregando="Removendo..."
        variante="perigo"
        [erro]="erroRemover()"
        [carregando]="salvando()"
        (confirmada)="removerSetor(s)"
        (cancelar)="removerSelecionado.set(null)"
      />
    }
  `,
  styles: `
    section {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .lugar {
      max-width: 480px;
    }
    .lugar .apoio {
      margin: 0;
    }
    h3 {
      margin: var(--feira-espaco-2) 0 0;
      font-size: var(--feira-fonte-corpo);
    }
    form {
      display: grid;
      gap: var(--feira-espaco-3);
      max-width: 480px;
    }
    .lista {
      display: grid;
      gap: var(--feira-espaco-2);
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
    .lista a {
      color: var(--feira-primaria);
      font-weight: 600;
    }
    .edicao {
      width: 100%;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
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
export class SetoresEBoxes implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly setores = signal<Setor[]>([]);
  protected readonly boxes = signal<Box[]>([]);
  protected readonly lugares = signal<LugarDaFeira[]>([]);
  /** O lugar escolhido no alto da tela; nulo antes de carregar. */
  protected readonly lugarId = signal<number | null>(null);
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);

  protected readonly nomeSetor = signal('');
  protected readonly erroSetor = signal<string | null>(null);
  protected readonly editandoSetor = signal<Setor | null>(null);
  protected readonly nomeEdicao = signal('');
  protected readonly erroEdicao = signal<string | null>(null);
  protected readonly removerSelecionado = signal<Setor | null>(null);
  protected readonly erroRemover = signal<string | null>(null);

  protected readonly valorSelecionado = signal<Box | null>(null);
  protected readonly valorTexto = signal('');
  protected readonly posicaoSelecionada = signal<Box | null>(null);
  protected readonly latitudeTexto = signal('');
  protected readonly longitudeTexto = signal('');
  protected readonly erroPosicao = signal<string | null>(null);
  protected readonly erroValor = signal<string | null>(null);

  protected readonly editandoBox = signal<Box | null>(null);
  protected readonly numeroBox = signal('');
  protected readonly setorDoBox = signal('');
  protected readonly erroNumero = signal<string | null>(null);
  protected readonly erroSetorDoBox = signal<string | null>(null);

  /** Lugares ativos e os desativados que ainda têm setores, para a Diretoria ver o que ficou neles. */
  protected readonly lugaresParaEscolher = computed(() =>
    this.lugares().filter((l) => l.ativo || this.setores().some((s) => s.localId === l.id)),
  );
  protected readonly setoresDoLugar = computed(() => this.setores().filter((s) => s.localId === this.lugarId()));
  protected readonly boxesDoLugar = computed(() => this.boxes().filter((b) => b.localId === this.lugarId()));

  protected readonly grupos = computed<GrupoDeBoxes[]>(() =>
    this.setoresDoLugar()
      .map((setor) => ({ setor, boxes: this.boxes().filter((b) => b.setorId === setor.id) }))
      .filter((g) => g.boxes.length > 0),
  );

  ngOnInit(): void {
    void this.carregar();
  }

  protected contagem(setorId: number): string {
    const total = this.boxes().filter((b) => b.setorId === setorId).length;
    return total === 1 ? '1 box' : `${total} boxes`;
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      const [setores, boxes, lugares] = await Promise.all([
        firstValueFrom(this.api.setores()),
        firstValueFrom(this.api.boxes()),
        firstValueFrom(this.api.lugares()),
      ]);
      this.setores.set(setores);
      this.boxes.set(boxes);
      this.lugares.set(lugares);
      const atual = this.lugarId();
      if (atual === null || !this.lugaresParaEscolher().some((l) => l.id === atual)) {
        // O mesmo lugar que o servidor usa quando o setor chega sem lugar: o ativo cadastrado primeiro.
        const ativos = this.lugaresParaEscolher().filter((l) => l.ativo).sort((x, y) => x.id - y.id);
        const primeiro = ativos[0] ?? this.lugaresParaEscolher()[0];
        this.lugarId.set(primeiro?.id ?? null);
      }
      this.carregado.set(true);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    }
  }

  protected escolherLugar(valor: string): void {
    this.lugarId.set(Number(valor));
    this.aviso.set(null);
    this.editandoSetor.set(null);
    this.cancelarBox();
  }

  protected async criarSetor(evento: Event): Promise<void> {
    evento.preventDefault();
    const nome = this.nomeSetor().trim();
    this.erroSetor.set(nome ? null : 'Informe o nome do setor.');
    if (!nome) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.criarSetor(nome, this.lugarId() ?? undefined));
      this.nomeSetor.set('');
      return `Setor ${nome} adicionado.`;
    }, (mensagem) => this.erroSetor.set(mensagem));
  }

  protected editarSetor(setor: Setor): void {
    this.aviso.set(null);
    this.erroEdicao.set(null);
    this.nomeEdicao.set(setor.nome);
    this.editandoSetor.set(setor);
  }

  protected async salvarSetor(evento: Event, setor: Setor): Promise<void> {
    evento.preventDefault();
    const nome = this.nomeEdicao().trim();
    this.erroEdicao.set(nome ? null : 'Informe o nome do setor.');
    if (!nome) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.editarSetor(setor.id, nome, setor.ordem));
      this.editandoSetor.set(null);
      return 'Setor renomeado.';
    }, (mensagem) => this.erroEdicao.set(mensagem));
  }

  protected async removerSetor(setor: Setor): Promise<void> {
    this.erroRemover.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.removerSetor(setor.id));
      this.removerSelecionado.set(null);
      return `Setor ${setor.nome} removido.`;
    }, (mensagem) => this.erroRemover.set(mensagem));
  }

  protected valorDoBox(b: Box): string {
    if (b.valorIndividual === undefined || b.valorIndividual === null) {
      return 'Valor padrão';
    }
    return b.valorIndividual === 0 ? 'Isento' : formatarDinheiro(b.valorIndividual);
  }

  protected abrirValor(b: Box): void {
    this.aviso.set(null);
    this.erroValor.set(null);
    this.valorTexto.set(b.valorIndividual === undefined || b.valorIndividual === null ? '' : valorParaCampo(b.valorIndividual));
    this.valorSelecionado.set(b);
  }

  /** `padrao` devolve o box ao valor padrão da configuração (valor nulo). */
  protected async salvarValor(b: Box, padrao: boolean): Promise<void> {
    if (this.salvando()) {
      return;
    }
    let valor: number | null = null;
    if (!padrao) {
      valor = lerDinheiro(this.valorTexto());
      if (valor === null) {
        this.erroValor.set('Informe um valor, como 120,00. Zero isenta o box.');
        return;
      }
    }
    this.erroValor.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.valorDoBox(b.id, valor));
      this.valorSelecionado.set(null);
      return padrao ? `Box ${b.numero} voltou ao valor padrão.` : `Valor do box ${b.numero} salvo.`;
    }, (mensagem) => this.erroValor.set(mensagem));
  }

  protected abrirPosicao(b: Box): void {
    this.aviso.set(null);
    this.erroPosicao.set(null);
    this.latitudeTexto.set(textoDaCoordenada(b.latitude));
    this.longitudeTexto.set(textoDaCoordenada(b.longitude));
    this.posicaoSelecionada.set(b);
  }

  /** As duas em branco apagam a posição; as duas preenchidas e válidas, marcam. */
  protected async salvarPosicao(b: Box): Promise<void> {
    if (this.salvando()) {
      return;
    }
    const textoLat = this.latitudeTexto().trim();
    const textoLon = this.longitudeTexto().trim();
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (textoLat || textoLon) {
      const lat = lerCoordenada(textoLat, 'latitude');
      const lon = lerCoordenada(textoLon, 'longitude');
      if ('erro' in lat || 'erro' in lon) {
        this.erroPosicao.set(`${'erro' in lat ? lat.erro : ''} ${'erro' in lon ? lon.erro : ''}`.trim());
        return;
      }
      latitude = lat.valor;
      longitude = lon.valor;
    }
    this.erroPosicao.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.posicaoDoBoxAdmin(b.id, latitude, longitude));
      this.posicaoSelecionada.set(null);
      return latitude === null ? `Posição do box ${b.numero} apagada.` : `Posição do box ${b.numero} salva.`;
    }, (mensagem) => this.erroPosicao.set(mensagem));
  }

  protected editarBox(box: Box): void {
    this.aviso.set(null);
    this.erroNumero.set(null);
    this.erroSetorDoBox.set(null);
    this.editandoBox.set(box);
    this.numeroBox.set(box.numero);
    this.setorDoBox.set(String(box.setorId));
  }

  protected cancelarBox(): void {
    this.editandoBox.set(null);
    this.numeroBox.set('');
    this.setorDoBox.set('');
    this.erroNumero.set(null);
    this.erroSetorDoBox.set(null);
  }

  protected async salvarBox(evento: Event): Promise<void> {
    evento.preventDefault();
    const numero = this.numeroBox().trim();
    const setorId = Number(this.setorDoBox());
    this.erroNumero.set(numero ? null : 'Informe o número do box.');
    this.erroSetorDoBox.set(setorId ? null : 'Escolha o setor.');
    if (!numero || !setorId) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    const editando = this.editandoBox();
    await this.executar(async () => {
      if (editando) {
        await firstValueFrom(this.api.editarBox(editando.id, numero, setorId));
      } else {
        await firstValueFrom(this.api.criarBox(numero, setorId));
      }
      this.cancelarBox();
      return editando ? `Box ${numero} salvo.` : `Box ${numero} adicionado.`;
    }, (mensagem) => this.erroNumero.set(mensagem));
  }

  /** Roda a ação, recarrega a lista e mostra o aviso. O erro vai para o campo que o causou. */
  private async executar(acao: () => Promise<string>, aoFalhar: (mensagem: string) => void): Promise<void> {
    if (this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.aviso.set(null);
    try {
      const aviso = await acao();
      await this.carregar();
      this.aviso.set(aviso);
    } catch (e) {
      aoFalhar(paraErroApi(e).mensagem);
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvando.set(false);
    }
  }
}
