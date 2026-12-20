import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AoVivo } from '../../core/ao-vivo/ao-vivo';
import { ConexaoService } from '../../core/conexao.service';
import {
  ApiService,
  BancaResumo,
  DataDaFeira,
  enderecoDaFoto,
  Categoria,
  FeiraPublica,
  Leitura,
  Pagina,
  ProdutoPublico,
} from '../../core/http/api.service';
import { paraErroApi } from '../../core/http/erro-api';
import { temHistorico } from '../../core/historico/historico-do-cliente';
import { AtualizadoEm } from '../../shared/ui/atualizado-em';
import { AvisosDaFeira } from './avisos-da-feira';
import { Botao } from '../../shared/ui/botao';
import { Campo } from '../../shared/ui/campo';
import { EstadoVazio } from '../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
import { Marca } from '../../shared/ui/marca';
import { SeloDisponibilidade } from '../../shared/ui/selo-disponibilidade';
import { formatarData, nomeDoDia } from '../../shared/util/data';
import { linkDoMapa } from '../../shared/util/mapa';
import { momentoDoCarimbo } from './recente';
import { textoDoPreco } from '../../shared/util/unidade';

const TAMANHO = 20;
const BUSCA_INVALIDA = 'Digite de 2 a 60 letras para buscar.';

interface Lista<T> {
  itens: T[];
  total: number;
  pagina: number;
}

/**
 * T-C1: vitrine pública (US-23, US-24). Sem filtro, mostra as bancas; com busca ou categoria, os produtos
 * e as bancas que combinam. A busca e a categoria ficam no endereço (`?q=`, `?categoria=`), para voltar da
 * página da banca sem perder o filtro. Lida do cache do Service Worker quando não há rede.
 * FI-S4: a data da feira também (`?data=`); sem data, "Todas as bancas", para quem chega pelo QR ou por um link.
 */
@Component({
  selector: 'app-vitrine',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AtualizadoEm,
    AvisosDaFeira,
    Botao,
    Campo,
    EstadoVazio,
    FaixaAviso,
    FaixaConexao,
    Icone,
    Marca,
    NgTemplateOutlet,
    RouterLink,
    SeloDisponibilidade,
  ],
  template: `
    <app-faixa-conexao />
    <!-- Cabeçalho com a cara do cartaz do Instagram: verde-mata, toldo listrado e o convite. -->
    <header class="hero">
      <div class="toldo" aria-hidden="true"></div>
      <div class="hero__miolo">
        <div class="topo">
          <h1><app-marca [sobreEscuro]="true" /></h1>
          <a class="feirante" routerLink="/entrar">Sou feirante</a>
        </div>
        <p class="convite">Vem pra feira noturna!</p>
        <p>Sabores, encontros e produtos fresquinhos esperam por você.</p>
      </div>
    </header>
    <main class="tela">
      @if (temHistorico) {
        <a class="link minhas" routerLink="/minhas-reservas"><app-icone nome="cesta" /> Minhas reservas</a>
      }

      @if (feira(); as f) {
        <section class="dias" aria-labelledby="titulo-dias">
          <h2 id="titulo-dias" class="oculto">Dias e horários</h2>
          @if (f.proximaFeira; as p) {
            <p class="proxima">
              <strong>Próxima feira:</strong> {{ nomeDoDia(p.diaSemana) }}, {{ dataCurta(p.data) }}, das
              {{ p.abertura }} às {{ p.fechamento }}@if (p.local; as l) {, {{ l.nome }} }
            </p>
            @if (p.local?.endereco; as endereco) {
              <a class="link" [href]="mapa(endereco)" target="_blank" rel="noopener">
                Ver no mapa <span class="oculto">({{ p.local!.nome }})</span>
              </a>
            }
          }
          @if (f.dias.length) {
            <ul class="lista-dias">
              @for (d of f.dias; track d.diaSemana) {
                <li>{{ nomeDoDia(d.diaSemana) }}: {{ d.abertura }} às {{ d.fechamento }}@if (d.local; as l) {, {{ l.nome }} }</li>
              }
            </ul>
          }
          @if (f.mudancas?.length) {
            <h3 class="titulo-mudancas">Mudanças</h3>
            <ul class="lista-dias mudancas">
              @for (m of f.mudancas; track m.data) {
                <li>
                  <strong>{{ nomeDoDia(m.diaSemana) }}, {{ dataCurta(m.data) }}:</strong>
                  @if (m.tipo === 'CANCELADA') {
                    não tem feira
                  } @else {
                    feira em outro lugar, {{ m.local?.nome }}
                    @if (m.local?.endereco; as endereco) {
                      <a class="link" [href]="mapa(endereco)" target="_blank" rel="noopener">
                        Ver no mapa <span class="oculto">({{ m.local!.nome }})</span>
                      </a>
                    }
                  }
                </li>
              }
            </ul>
          }
        </section>
      }

      <form class="busca" role="search" (submit)="buscar($event)" novalidate>
        <app-campo
          rotulo="Buscar produto ou banca"
          [(valor)]="texto"
          [maximo]="60"
          [erro]="erroBusca()"
          autocompletar="off"
        />
        <button appBotao variante="secundario" type="submit"><app-icone nome="busca" /> Buscar</button>
      </form>

      @if (datas().length) {
        <div class="categorias dias-da-feira" role="group" aria-label="Dia da feira">
          <button type="button" class="filtro" [attr.aria-pressed]="!dataEscolhida()" (click)="escolherData(null)">Todas as bancas</button>
          @for (d of datas(); track d.data) {
            <!-- Data em cima e lugar embaixo; o " · " fica só para o leitor de tela (e o texto segue "Qua 14/04 · Lugar"). -->
            <button type="button" class="filtro filtro--dia" [attr.aria-pressed]="dataEscolhida() === d.data" (click)="escolherData(d.data)">
              <strong>@if (dataEscolhida() === d.data) {<app-icone nome="confere" />}{{ diaCurto(d) }}</strong>@if (d.local) {<span class="oculto"> · </span><span>{{ d.local.nome }}</span>}
            </button>
          }
        </div>
      }

      @if (categorias().length) {
        <div class="categorias" role="group" aria-label="Categorias">
          <button type="button" class="filtro" [attr.aria-pressed]="!categoriaId()" (click)="filtrar(null)">@if (!categoriaId()) {<app-icone nome="confere" />}Todas</button>
          @for (c of categorias(); track c.id) {
            <button
              type="button"
              class="filtro"
              [attr.aria-pressed]="categoriaId() === c.id"
              (click)="filtrar(c.id)"
            >
              @if (categoriaId() === c.id) {<app-icone nome="confere" />}{{ c.nome }}
            </button>
          }
        </div>
      }

      <!-- Avisos depois da busca e dos filtros: quem veio achar um produto não atravessa os avisos antes (UX-007). -->
      <app-avisos-da-feira />

      @if (carimbo(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }

      @if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else if (carregando() && !bancas()) {
        <p class="apoio" role="status">Carregando...</p>
      } @else if (filtrando()) {
        @if (nadaEncontrado()) {
          <app-estado-vazio texto="Nada encontrado">
            <button appBotao variante="secundario" type="button" (click)="limpar()">Limpar busca</button>
          </app-estado-vazio>
        } @else {
          @if (produtos(); as lista) {
            @if (lista.itens.length) {
              <section class="secao" aria-labelledby="titulo-produtos">
                <h2 id="titulo-produtos">Produtos</h2>
                <ul class="itens">
                  @for (p of lista.itens; track p.id) {
                    <li class="item" [class.indisponivel]="!p.disponivel" [class.com-foto]="!!p.fotoId">
                      @if (p.fotoId) {
                        <img class="miniatura" [src]="foto(p.fotoId)" alt="" width="56" height="56" loading="lazy" decoding="async" />
                      }
                      <span class="nome">{{ p.nome }}</span>
                      <span class="apoio">{{ p.categoria }}@if (textoDoPreco(p); as preco) { · {{ preco }} }</span>
                      <app-selo-disponibilidade [disponivel]="p.disponivel" />
                      <a class="link" [routerLink]="['/bancas', p.banca.id]">{{ p.banca.nome }}</a>
                    </li>
                  }
                </ul>
                @if (lista.itens.length < lista.total) {
                  <button appBotao variante="secundario" type="button" [carregando]="carregandoMais()" textoCarregando="Carregando..." (click)="verMaisProdutos()">
                    Ver mais produtos
                  </button>
                }
              </section>
            }
          }
          @if (bancas(); as lista) {
            @if (lista.itens.length) {
              <ng-container [ngTemplateOutlet]="listaDeBancas" />
            }
          }
        }
      } @else {
        @if (bancas(); as lista) {
          @if (lista.itens.length) {
            <ng-container [ngTemplateOutlet]="listaDeBancas" />
          } @else if (dataEscolhida()) {
            <app-estado-vazio texto="Nenhuma banca nesta data">
              <button appBotao variante="secundario" type="button" (click)="escolherData(null)">Ver todas as bancas</button>
            </app-estado-vazio>
          } @else {
            <app-estado-vazio texto="Nenhuma banca na vitrine ainda" />
          }
        }
      }

      <ng-template #listaDeBancas>
        @if (bancas(); as lista) {
          <section class="secao" aria-labelledby="titulo-bancas">
            <h2 id="titulo-bancas">Bancas</h2>
            <ul class="itens">
              @for (b of lista.itens; track b.id) {
                <li class="item" [class.com-foto]="!!b.fotoId" [class.com-inicial]="!b.fotoId">
                  @if (b.fotoId) {
                    <img class="miniatura" [src]="foto(b.fotoId)" alt="" width="56" height="56" loading="lazy" decoding="async" />
                  } @else {
                    <span class="miniatura inicial" aria-hidden="true">{{ b.nome.charAt(0) }}</span>
                  }
                  <a class="nome link" [routerLink]="['/bancas', b.id]">{{ b.nome }}</a>
                  @for (box of b.boxes; track $index) {
                    <span class="apoio">Box {{ box.numero }} · {{ box.setor }}{{ box.local ? ' · ' + box.local : '' }}</span>
                  }
                </li>
              }
            </ul>
            @if (lista.itens.length < lista.total) {
              <button appBotao variante="secundario" type="button" [carregando]="carregandoMais()" textoCarregando="Carregando..." (click)="verMaisBancas()">
                Ver mais bancas
              </button>
            }
          </section>
        }
      </ng-template>
    </main>
  `,
  styles: `
    .hero {
      background: var(--feira-marca);
      color: var(--feira-sobre-marca);
    }
    .hero__miolo {
      display: grid;
      gap: var(--feira-espaco-2);
      max-width: 720px;
      margin: 0 auto;
      padding: var(--feira-espaco-1) var(--feira-espaco-4) var(--feira-espaco-5);
    }
    .hero :focus-visible {
      outline-color: var(--feira-destaque);
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
    .convite {
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-titulo);
      font-weight: 900;
      line-height: 1.1;
    }
    .hero .feirante {
      color: var(--feira-sobre-marca);
      text-underline-offset: 3px;
    }
    .link.minhas {
      gap: var(--feira-espaco-2);
    }
    .feirante,
    .link {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    /* A próxima feira é o destaque da tela: cartão amarelo-claro com contorno amarelo. */
    .dias {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid var(--feira-destaque);
      border-radius: var(--feira-raio);
      background: var(--feira-destaque-fundo);
    }
    .dias .link {
      color: var(--feira-primaria-forte);
    }
    .proxima {
      font-size: var(--feira-fonte-corpo);
    }
    .proxima strong {
      color: var(--feira-laranja-texto);
    }
    .titulo-mudancas {
      margin: 0;
      font-size: var(--feira-fonte-apoio);
    }
    .mudancas {
      color: var(--feira-texto);
    }
    .lista-dias {
      display: grid;
      gap: var(--feira-espaco-1);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--feira-fonte-apoio);
      color: var(--feira-texto-2);
    }
    .busca {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .categorias {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    /* Filtros em pílula; o escolhido fica verde e com o ✓, além do aria-pressed: nunca só pela cor. */
    .filtro {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-1);
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio-pilula);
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
      font-weight: 800;
    }
    /* Dias da feira em duas colunas: data em cima, lugar embaixo. */
    .dias-da-feira {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .filtro--dia {
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 0;
      padding: var(--feira-espaco-1) var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      text-align: left;
      overflow-wrap: anywhere;
    }
    .filtro--dia strong {
      display: inline-flex;
      align-items: center;
      gap: var(--feira-espaco-1);
    }
    .filtro--dia span:not(.oculto) {
      font-weight: 400;
    }
    .secao {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .itens {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: grid;
      gap: var(--feira-espaco-1);
      justify-items: start;
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .item .nome {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    a.nome {
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-corpo);
      font-weight: 900;
    }
    .indisponivel .nome {
      text-decoration: line-through;
    }
    /* F2-S3: miniatura à esquerda, com tamanho fixo para a página não pular quando a foto chega. */
    .item.com-foto,
    .item.com-inicial {
      grid-template-columns: 56px minmax(0, 1fr);
      column-gap: var(--feira-espaco-3);
    }
    .item.com-foto > :not(.miniatura),
    .item.com-inicial > :not(.miniatura) {
      grid-column: 2;
    }
    .miniatura {
      grid-column: 1;
      grid-row: 1 / span 4;
      width: 56px;
      height: 56px;
      object-fit: cover;
      border-radius: var(--feira-raio);
      background: var(--feira-neutro-fundo);
    }
    /* Banca sem foto: a inicial do nome no lugar da miniatura, para a lista não ficar desalinhada. */
    .inicial {
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--feira-sucesso-fundo);
      color: var(--feira-marca);
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-destaque);
      font-weight: 900;
    }
  `,
})
export class Vitrine {
  /** HC-18: o link "Minhas reservas" só aparece quando o aparelho tem alguma reserva guardada. */
  protected readonly temHistorico = temHistorico();
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  /** Miniatura pública da foto (F2-S3): só aparece quando há `fotoId`. */
  protected readonly foto = (id: string) => enderecoDaFoto(id);
  private readonly conexao = inject(ConexaoService);
  /** Preço em número e unidade (etapa 2 do Pix da banca), com o texto livre ao lado. */
  protected readonly textoDoPreco = textoDoPreco;

  /** Parâmetros do endereço (`withComponentInputBinding`). */
  readonly q = input<string>();
  readonly categoria = input<string>();
  readonly data = input<string>();

  protected readonly feira = signal<FeiraPublica | null>(null);
  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly bancas = signal<Lista<BancaResumo> | null>(null);
  protected readonly produtos = signal<Lista<ProdutoPublico> | null>(null);
  protected readonly texto = signal('');
  protected readonly erroBusca = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly carregando = signal(false);
  protected readonly carregandoMais = signal(false);
  private readonly geradoEm = signal<Date | null>(null);
  /** Só a resposta da busca mais recente vale: uma resposta atrasada de busca anterior é descartada. */
  private ultimaBusca = 0;

  protected readonly termo = computed(() => (this.q() ?? '').trim());
  protected readonly categoriaId = computed(() => Number(this.categoria()) || null);
  /** Só vale uma data no formato da API; qualquer outra coisa no endereço vira "Todas as bancas". */
  protected readonly dataEscolhida = computed(() => {
    const d = this.data() ?? '';
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  });
  protected readonly datas = computed<DataDaFeira[]>(() => {
    const datas = this.feira()?.datas ?? [];
    const escolhida = this.dataEscolhida();
    // Uma data que saiu da lista (passou ou foi cancelada) continua no botão enquanto está escolhida.
    return escolhida && !datas.some((d) => d.data === escolhida) && this.feira()
      ? [...datas, { data: escolhida, diaSemana: diaDaSemana(escolhida), abertura: '', fechamento: '' }]
      : datas;
  });
  protected readonly filtrando = computed(() => !!this.termo() || this.categoriaId() !== null);
  protected readonly nadaEncontrado = computed(
    () => this.produtos()?.total === 0 && this.bancas()?.total === 0,
  );
  protected readonly carimbo = computed(() => momentoDoCarimbo(this.conexao, this.geradoEm()));
  protected readonly nomeDoDia = nomeDoDia;
  protected readonly dataCurta = (iso: string) => formatarData(iso).slice(0, 5);
  protected readonly mapa = linkDoMapa;

  constructor() {
    void this.carregarFeira();
    effect(() => {
      const termo = this.termo();
      this.categoriaId();
      this.dataEscolhida();
      untracked(() => {
        this.texto.set(termo);
        void this.carregar();
      });
    });
    // Ao vivo: quando um feirante liga ou desliga um produto, a lista é buscada de novo sem piscar nem perder a página.
    const canal = inject(AoVivo).abrirVitrine(() => void this.recarregarEmSilencio());
    inject(DestroyRef).onDestroy(() => canal.fechar());
  }

  /**
   * Busca de novo as páginas que já estão na tela (revalidando no servidor, porque a leitura pública fica 60 s em
   * cache) e troca os dados no lugar: a rolagem, o filtro e o "ver mais" continuam. Se falhar, a lista de agora fica.
   */
  private async recarregarEmSilencio(): Promise<void> {
    const bancasAtuais = this.bancas();
    const produtosAtuais = this.produtos();
    if (!bancasAtuais || this.carregando() || this.carregandoMais()) {
      return;
    }
    const busca = this.ultimaBusca;
    const filtro = this.filtroAtual();
    const paginas = (ate: number) => Array.from({ length: ate + 1 }, (_, i) => i);
    try {
      const [bancas, produtos] = await Promise.all([
        Promise.all(paginas(bancasAtuais.pagina).map((i) => firstValueFrom(this.api.bancas({ ...filtro, page: i }, true)))),
        produtosAtuais
          ? Promise.all(
              paginas(produtosAtuais.pagina).map((i) => firstValueFrom(this.api.produtos({ ...filtro, page: i }, true))),
            )
          : Promise.resolve(null),
      ]);
      if (busca !== this.ultimaBusca || this.carregando() || this.carregandoMais()) {
        return; // o cliente mudou o filtro ou pediu mais enquanto a busca andava: a resposta velha não vale
      }
      this.bancas.set(juntar(bancas.map((b) => b.dados)));
      this.produtos.set(produtos ? juntar(produtos.map((p) => p.dados)) : null);
      this.geradoEm.set(maisAntigo(...bancas, ...(produtos ?? [])));
      this.erro.set(null);
      this.semConexao.set(false);
    } catch {
      // Sem rede ou erro passageiro: a lista segue como está, e o próximo aviso tenta de novo.
    }
  }

  protected async carregar(): Promise<void> {
    const busca = ++this.ultimaBusca;
    this.erro.set(null);
    this.semConexao.set(false);
    this.carregando.set(true);
    const filtro = this.filtroAtual();
    try {
      const [bancas, produtos] = await Promise.all([
        firstValueFrom(this.api.bancas(filtro)),
        this.filtrando() ? firstValueFrom(this.api.produtos(filtro)) : Promise.resolve(null),
      ]);
      if (busca !== this.ultimaBusca) {
        return;
      }
      this.bancas.set(lista(bancas.dados));
      this.produtos.set(produtos ? lista(produtos.dados) : null);
      this.geradoEm.set(maisAntigo(bancas, produtos));
    } catch (e) {
      if (busca !== this.ultimaBusca) {
        return;
      }
      const erro = paraErroApi(e);
      this.bancas.set(null);
      this.produtos.set(null);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    } finally {
      if (busca === this.ultimaBusca) {
        this.carregando.set(false);
      }
    }
  }

  protected buscar(evento: Event): void {
    evento.preventDefault();
    const termo = this.texto().trim();
    if (termo && (termo.length < 2 || termo.length > 60)) {
      this.erroBusca.set(BUSCA_INVALIDA);
      return;
    }
    this.erroBusca.set(null);
    this.navegar(termo || null, this.categoriaId(), this.dataEscolhida());
  }

  protected filtrar(categoriaId: number | null): void {
    this.navegar(this.termo() || null, categoriaId, this.dataEscolhida());
  }

  protected escolherData(data: string | null): void {
    this.navegar(this.termo() || null, this.categoriaId(), data);
  }

  /** "Qui 15/04 · Samambaia". */
  /** "Qua 14/04": a data do botão de dia; o lugar vai embaixo, no mesmo botão. */
  protected diaCurto(d: DataDaFeira): string {
    return `${nomeDoDia(d.diaSemana).slice(0, 3)} ${this.dataCurta(d.data)}`;
  }

  protected limpar(): void {
    this.texto.set('');
    this.erroBusca.set(null);
    this.navegar(null, null, this.dataEscolhida());
  }

  protected async verMaisBancas(): Promise<void> {
    const atual = this.bancas();
    if (!atual) {
      return;
    }
    await this.mais(async (filtro) => {
      const r = await firstValueFrom(this.api.bancas({ ...filtro, page: atual.pagina + 1 }));
      return () =>
        this.bancas.set({ itens: [...atual.itens, ...r.dados.content], total: r.dados.totalElements, pagina: r.dados.page });
    });
  }

  protected async verMaisProdutos(): Promise<void> {
    const atual = this.produtos();
    if (!atual) {
      return;
    }
    await this.mais(async (filtro) => {
      const r = await firstValueFrom(this.api.produtos({ ...filtro, page: atual.pagina + 1 }));
      return () =>
        this.produtos.set({ itens: [...atual.itens, ...r.dados.content], total: r.dados.totalElements, pagina: r.dados.page });
    });
  }

  private filtroAtual(): { q?: string; categoriaId?: number; data?: string; size: number } {
    return {
      q: this.termo() || undefined,
      categoriaId: this.categoriaId() ?? undefined,
      data: this.dataEscolhida() ?? undefined,
      size: TAMANHO,
    };
  }

  private async mais(
    buscar: (filtro: { q?: string; categoriaId?: number; data?: string; size: number }) => Promise<() => void>,
  ): Promise<void> {
    const busca = this.ultimaBusca;
    this.carregandoMais.set(true);
    try {
      const aplicar = await buscar(this.filtroAtual());
      if (busca === this.ultimaBusca) {
        aplicar();
      }
    } catch (e) {
      if (busca !== this.ultimaBusca) {
        return;
      }
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    } finally {
      this.carregandoMais.set(false);
    }
  }

  private async carregarFeira(): Promise<void> {
    try {
      const [feira, categorias] = await Promise.all([
        firstValueFrom(this.api.feira()),
        firstValueFrom(this.api.categorias()),
      ]);
      this.feira.set(feira.dados);
      this.categorias.set(categorias.dados);
    } catch {
      // A lista de bancas mostra o erro; dias e categorias só não aparecem.
    }
  }

  private navegar(q: string | null, categoria: number | null, data: string | null): void {
    void this.router.navigate([], { queryParams: { q, categoria, data }, replaceUrl: true });
  }
}

/** Dia da semana ISO (1 = segunda) de "2026-12-11", sem passar pelo fuso do aparelho. */
function diaDaSemana(iso: string): number {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const domingoZero = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  return domingoZero === 0 ? 7 : domingoZero;
}

function lista<T>(p: Pagina<T>): Lista<T> {
  return { itens: p.content, total: p.totalElements, pagina: p.page };
}

/** Junta páginas 0..N em uma lista só (o total e a página vêm da última). */
function juntar<T>(paginas: Pagina<T>[]): Lista<T> {
  const ultima = paginas[paginas.length - 1];
  return { itens: paginas.flatMap((p) => p.content), total: ultima.totalElements, pagina: ultima.page };
}

function maisAntigo(...leituras: (Leitura<unknown> | null)[]): Date | null {
  const momentos = leituras.map((l) => l?.geradoEm).filter((d): d is Date => !!d);
  return momentos.length ? new Date(Math.min(...momentos.map((d) => d.getTime()))) : null;
}
