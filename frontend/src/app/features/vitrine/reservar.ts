import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { AoVivo, CanalAberto } from '../../core/ao-vivo/ao-vivo';
import {
  ApiService,
  BancaPublica as DadosDaBanca,
  FeiraPublica,
  PedidoDeReserva,
  ProdutoDaBanca,
  ReservaCriada,
} from '../../core/http/api.service';
import { paraErroApi } from '../../core/http/erro-api';
import { daReservaCriada, gravarNoHistorico, linkDaReserva } from '../../core/historico/historico-do-cliente';
import { Botao } from '../../shared/ui/botao';
import { Campo } from '../../shared/ui/campo';
import { CampoTelefone } from '../../shared/ui/campo-telefone';
import { EstadoVazio } from '../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
import { formatarDinheiro } from '../../shared/util/dinheiro';
import { linkDoBoxNoMapa, linkDoMapa } from '../../shared/util/mapa';
import { formatarData, nomeDoDia } from '../../shared/util/data';
import { focarPrimeiroErro } from '../../shared/util/foco';
import { telefoneValido } from '../../shared/util/telefone';
import { EnviarLink } from './enviar-link';
import {
  dadosDaUnidade,
  lerQuantidade,
  precoPorUnidade,
  quantidadeComUnidade,
  subtotal,
  textoDoPreco,
} from '../../shared/util/unidade';

/** Reenvios automáticos depois da primeira tentativa, com espera crescente (Arquitetura 5.4). */
export const ESPERAS_DO_REENVIO_MS = [800, 1_500, 2_500];
const TEMPO_LIMITE_MS = 15_000;
const PREFIXO_RASCUNHO = 'feira:reserva:';

/** O que fica na aba até a reserva ser enviada: o formulário e a chave de idempotência (P-6). */
interface Rascunho {
  chave: string;
  /** Pedido da última tentativa, para saber se o formulário mudou desde então. */
  impressao: string | null;
  nome: string;
  telefone: string;
  horario: string;
  observacao: string;
  quantidades: Record<number, string>;
}

function novaChave(): string {
  return crypto.randomUUID();
}

/**
 * T-C3: reserva sem cadastro (US-30). A chave de idempotência nasce ao abrir a tela e vale para todas as
 * tentativas do mesmo pedido: se a resposta se perder no 4G, reenviar devolve a mesma reserva. O formulário
 * fica guardado só na aba (sessionStorage), nunca em armazenamento durável.
 */
@Component({
  selector: 'app-reservar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, CampoTelefone, EnviarLink, EstadoVazio, FaixaAviso, FaixaConexao, Icone, RouterLink],
  template: `
    <app-faixa-conexao />
    <main class="tela">
      <a class="voltar" [routerLink]="['/bancas', id()]">Voltar para a banca</a>
      @if (resultado(); as r) {
        <h1>Reserva enviada</h1>
        <app-faixa-aviso variante="sucesso">
          Aguarde o feirante confirmar. Mostre este código na banca.
        </app-faixa-aviso>
        <p class="codigo" aria-label="Código da reserva">{{ r.codigo }}</p>
        <dl class="dados">
          <dt>Retirada</dt>
          <dd>{{ formatarData(r.diaFeira) }} às {{ r.retiradaHorario }}</dd>
          @if (r.local; as l) {
            <dt>Onde</dt>
            <dd>
              {{ l.nome }}{{ l.endereco ? ', ' + l.endereco : '' }}
              @if (l.endereco; as endereco) {
                <a class="mapa" [href]="mapa(endereco)" target="_blank" rel="noopener">Ver no mapa <span class="oculto">({{ l.nome }})</span></a>
              }
            </dd>
          }
          @if (r.boxes?.length) {
            <dt>{{ r.boxes!.length > 1 ? 'Seus boxes' : 'Seu box' }}</dt>
            @for (box of r.boxes!; track $index) {
              <dd>
                {{ box.numero }} · {{ box.setor }}
                @if (linkDoBox(box); as ver) {
                  <a class="mapa" [href]="ver" target="_blank" rel="noopener">Ver o box no mapa <span class="oculto">(box {{ box.numero }})</span></a>
                }
              </dd>
            }
          }
          <dt>Itens</dt>
          @for (i of r.itens; track $index) {
            <dd>
              {{ i.quantidade }} de {{ i.nome }}@if (i.subtotal != null) {: {{ dinheiro(i.subtotal) }} }
            </dd>
          }
          @if (r.somaDosItens != null) {
            <dt>{{ r.itensSemPreco ? 'Soma dos itens com preço' : 'Total estimado' }}</dt>
            <dd class="total">{{ dinheiro(r.somaDosItens) }}</dd>
          }
        </dl>
        @if (r.somaDosItens != null) {
          <p class="apoio">
            {{ r.itensSemPreco ? 'O feirante informa o total dos outros itens ao confirmar.' : 'O feirante confirma o total e pode dar desconto.' }}
          </p>
        }
        <div class="acompanhar">
          <p>Guarde este link para ver se o feirante confirmou:</p>
          <p class="link" aria-label="Link da reserva">{{ linkAcompanhar() }}</p>
          <a appBotao variante="principal" [routerLink]="['/reserva', r.codigo]">Acompanhar a reserva</a>
        </div>
        @if (noHistorico()) {
          <p class="historico">
            <app-icone nome="info" /> Esta reserva fica em
            <a routerLink="/minhas-reservas">Minhas reservas</a> neste celular.
          </p>
        }
        <app-enviar-link
          [codigo]="r.codigo"
          [banca]="banca()?.nome ?? ''"
          [diaFeira]="r.diaFeira"
          [retiradaHorario]="r.retiradaHorario"
        />
        <div class="tela__acoes">
          @if (linkWhatsapp(); as link) {
            <a appBotao [href]="link" target="_blank" rel="noopener noreferrer">
              <app-icone nome="conversa" /> Falar no WhatsApp
            </a>
          }
          <a appBotao variante="secundario" routerLink="/">Voltar para a vitrine</a>
        </div>
      } @else if (banca(); as b) {
        <h1>Reservar em {{ b.nome }}</h1>
        @if (!b.aceitaReserva) {
          <app-estado-vazio texto="Esta banca não está aceitando reservas agora">
            <a appBotao variante="secundario" [routerLink]="['/bancas', b.id]">Ver a banca</a>
          </app-estado-vazio>
        } @else {
          @if (quando(); as texto) {
            <app-faixa-aviso variante="info">Retirada na feira: {{ texto }}</app-faixa-aviso>
          }
          <div role="status" aria-live="polite">
            @if (avisoDeProdutos(); as aviso) {
              <app-faixa-aviso variante="alerta">{{ aviso }}</app-faixa-aviso>
            }
          </div>
          <form (submit)="enviar($event)" novalidate>
            <fieldset class="produtos">
              <legend>Quanto você quer de cada produto?</legend>
              @for (p of disponiveis(); track p.id) {
                @if (comPreco(p); as u) {
                  <app-campo
                    [rotulo]="'Quantidade de ' + p.nome + ' (' + u.plural + ')'"
                    [valor]="quantidades()[p.id] ?? ''"
                    (valorChange)="definirQuantidade(p.id, $event)"
                    modoDeEntrada="decimal"
                    [maximo]="8"
                    [dica]="dicaComPreco(p)"
                    [erro]="erros()['quantidade-' + p.id] ?? null"
                  />
                } @else {
                  <app-campo
                    [rotulo]="'Quantidade de ' + p.nome"
                    [valor]="quantidades()[p.id] ?? ''"
                    (valorChange)="definirQuantidade(p.id, $event)"
                    [maximo]="30"
                    [dica]="dicaSemPreco(p)"
                  />
                }
              }
              @if (erros()['itens']; as mensagem) {
                <p class="erro-itens" role="alert">{{ mensagem }}</p>
              }
              @if (conta(); as c) {
                <p class="conta" aria-live="polite">
                  <span>{{ c.semPreco ? 'Soma dos itens com preço' : 'Total estimado' }}: <strong>{{ dinheiro(c.soma) }}</strong></span>
                  @if (c.semPreco) {
                    <span class="apoio">O feirante informa o total dos outros itens.</span>
                  }
                </p>
              }
            </fieldset>
            <app-campo
              rotulo="Seu nome"
              [(valor)]="nome"
              [maximo]="60"
              autocompletar="name"
              [erro]="erros()['clienteNome'] ?? null"
            />
            <app-campo-telefone
              rotulo="Seu WhatsApp"
              [(valor)]="telefone"
              [erro]="erros()['clienteTelefone'] ?? null"
            />
            <app-campo
              rotulo="Horário de retirada"
              tipo="time"
              [(valor)]="horario"
              [dica]="dicaDoHorario()"
              [erro]="erros()['retiradaHorario'] ?? null"
            />
            <app-campo
              rotulo="Observação (opcional)"
              [(valor)]="observacao"
              [linhas]="2"
              [maximo]="300"
              [erro]="erros()['observacao'] ?? null"
            />
            <!-- Campo isca: invisível para gente. Quem o preenche é robô, e a reserva é descartada em silêncio. -->
            <div class="isca" aria-hidden="true">
              <input
                type="text"
                name="contato"
                tabindex="-1"
                autocomplete="off"
                aria-label="Deixe em branco"
                [value]="isca()"
                (input)="isca.set($any($event.target).value)"
              />
            </div>
            <p class="privacidade apoio">
              <app-icone nome="info" /> Usamos seu nome e telefone só para esta reserva. Eles são apagados em 30
              dias.
            </p>
            @if (erro(); as mensagem) {
              <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
            }
            <!-- Fixo no rodapé: com muitos produtos o botão não fica a várias telas de distância (UX-014). -->
            <div class="tela__acoes acoes-fixas">
              <!-- O total já é anunciado acima (aria-live); aqui é só para quem enxerga. -->
              <p class="resumo-fixo" aria-hidden="true">
                {{ escolhidos() === 0 ? 'Nenhum produto escolhido' : escolhidos() === 1 ? '1 produto' : escolhidos() + ' produtos' }}@if (conta(); as c) { · {{ c.semPreco ? 'a partir de' : 'total' }} {{ dinheiro(c.soma) }} }
              </p>
              <button appBotao variante="principal" type="submit" [carregando]="enviando()" textoCarregando="Enviando...">
                {{ semConexao() ? 'Tentar de novo' : 'Reservar' }}
              </button>
            </div>
          </form>
        }
      } @else if (naoEncontrada()) {
        <app-estado-vazio texto="Banca não encontrada">
          <a appBotao variante="secundario" routerLink="/">Ver a vitrine</a>
        </app-estado-vazio>
      } @else if (erroCarga(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .mapa {
      display: inline-block;
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    h1 {
      overflow-wrap: anywhere;
    }
    form {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-4);
      flex: 1;
    }
    .produtos {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-3);
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: var(--feira-espaco-2);
      padding: 0;
      font-weight: 700;
    }
    .acoes-fixas {
      position: sticky;
      bottom: 0;
      z-index: 1;
      margin-inline: calc(var(--feira-espaco-4) * -1);
      padding: var(--feira-espaco-3) var(--feira-espaco-4);
      background: var(--feira-fundo);
      border-top: 1px solid var(--feira-superficie-borda);
    }
    .resumo-fixo {
      margin: 0;
      font-weight: 700;
      text-align: center;
    }
    .conta {
      display: grid;
      gap: var(--feira-espaco-1);
      margin: 0;
    }
    .total {
      font-size: var(--feira-fonte-destaque);
    }
    .erro-itens {
      color: var(--feira-erro);
      font-weight: 600;
    }
    .isca {
      position: absolute;
      left: -10000px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .privacidade {
      display: flex;
      gap: var(--feira-espaco-2);
      align-items: flex-start;
    }
    .codigo {
      margin: 0;
      padding: var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      font-size: var(--feira-fonte-destaque);
      font-weight: 700;
      letter-spacing: 0.2em;
      text-align: center;
    }
    .dados {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--feira-espaco-1);
      margin: 0;
    }
    dt {
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--feira-espaco-2);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .tela__acoes {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    .acompanhar {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .acompanhar p {
      margin: 0;
    }
    .historico {
      display: flex;
      gap: var(--feira-espaco-2);
      align-items: flex-start;
      margin: 0;
    }
    .historico a {
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .link {
      font-weight: 700;
      overflow-wrap: anywhere;
      user-select: all;
    }
  `,
})
export class Reservar {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Parâmetro da rota (`withComponentInputBinding`). */
  readonly id = input.required<string>();

  protected readonly banca = signal<DadosDaBanca | null>(null);
  private readonly feira = signal<FeiraPublica | null>(null);
  protected readonly naoEncontrada = signal(false);
  protected readonly erroCarga = signal<string | null>(null);

  protected readonly nome = signal('');
  protected readonly telefone = signal('');
  protected readonly horario = signal('');
  protected readonly observacao = signal('');
  protected readonly quantidades = signal<Record<number, string>>({});
  protected readonly isca = signal('');
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly enviando = signal(false);
  protected readonly resultado = signal<ReservaCriada | null>(null);
  /** HC-1: a reserva ficou guardada no aparelho (falso se o navegador não deixa guardar). */
  protected readonly noHistorico = signal(false);
  protected readonly formatarData = formatarData;
  /** Link completo para o cliente guardar (F2-S9, P-3): a página T-C4 mostra o estado sem login. */
  protected readonly linkAcompanhar = computed(() => {
    const r = this.resultado();
    return r ? linkDaReserva(r.codigo) : '';
  });

  private chave = novaChave();
  private impressao: string | null = null;
  private carregado = false;

  protected readonly disponiveis = computed<ProdutoDaBanca[]>(
    () => this.banca()?.produtos.filter((p) => p.disponivel) ?? [],
  );

  protected readonly dinheiro = formatarDinheiro;

  /** Etapa 2 do Pix da banca: produto com preço em número pede a quantidade em número, na unidade do preço. */
  protected comPreco(p: ProdutoDaBanca) {
    return p.preco != null ? dadosDaUnidade(p.unidade) : null;
  }

  protected dicaComPreco(p: ProdutoDaBanca): string {
    const exemplo = this.comPreco(p)?.fracionaria ? '1,5' : '2';
    const extra = p.precoInfo ? ` (${p.precoInfo})` : '';
    return `${precoPorUnidade(p.preco!, p.unidade!)}${extra}. Ex.: ${exemplo}. Deixe em branco se não quer.`;
  }

  protected dicaSemPreco(p: ProdutoDaBanca): string {
    const preco = textoDoPreco(p);
    return (preco ? `${preco}. ` : '') + 'Ex.: 2 kg. Deixe em branco se não quer.';
  }

  /**
   * Conta ao vivo dos itens com preço em número (C-14). O servidor faz a mesma conta com o preço guardado;
   * esta é só para o cliente ver enquanto escolhe. Sem item com preço preenchido, não aparece.
   */
  protected readonly conta = computed(() => {
    const q = this.quantidades();
    let soma = 0;
    let comPreco = 0;
    let semPreco = 0;
    for (const p of this.disponiveis()) {
      const texto = (q[p.id] ?? '').trim();
      if (!texto) {
        continue;
      }
      const leitura = this.comPreco(p) ? lerQuantidade(texto, p.unidade!) : null;
      if (leitura && 'valor' in leitura) {
        soma += subtotal(p.preco!, leitura.valor);
        comPreco++;
      } else {
        semPreco++;
      }
    }
    return comPreco ? { soma: Math.round(soma * 100) / 100, semPreco } : null;
  });

  /** Quantos produtos já têm quantidade: aparece ao lado do botão fixo (UX-014). */
  protected readonly escolhidos = computed(
    () => this.disponiveis().filter((p) => (this.quantidades()[p.id] ?? '').trim() !== '').length,
  );

  /** FI-S4 (DI-9): a reserva vai para a próxima data da banca; sem ela, a próxima feira (como antes). */
  private readonly proxima = computed(() => this.banca()?.proximaData ?? this.feira()?.proximaFeira ?? null);

  protected readonly quando = computed(() => {
    const p = this.proxima();
    if (!p) {
      return null;
    }
    const lugar = p.local ? `, ${p.local.nome}` : '';
    return `${nomeDoDia(p.diaSemana)}, ${formatarData(p.data)}, das ${p.abertura} às ${p.fechamento}${lugar}`;
  });

  protected readonly dicaDoHorario = computed(() => {
    const p = this.proxima();
    return p ? `A feira funciona das ${p.abertura} às ${p.fechamento}.` : null;
  });
  protected readonly mapa = linkDoMapa;
  protected readonly linkDoBox = linkDoBoxNoMapa;

  protected readonly linkWhatsapp = computed(() => {
    const r = this.resultado();
    const numero = r?.whatsappBanca?.replace(/\D/g, '');
    if (!r || !numero) {
      return null;
    }
    // HC-4: a mensagem leva o link além do código, para a reserva ficar na conversa com a banca.
    const texto =
      `Olá! Fiz a reserva ${r.codigo} na banca ${this.banca()?.nome ?? ''} para retirar às ${r.retiradaHorario}. ` +
      `Link da reserva: ${linkDaReserva(r.codigo)}`;
    return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  });

  /** O que saiu da reserva porque o feirante acabou de marcar como indisponível (ou voltou), dito na tela. */
  protected readonly avisoDeProdutos = signal<string | null>(null);
  private canal: CanalAberto | null = null;

  constructor() {
    const aoVivo = inject(AoVivo);
    inject(DestroyRef).onDestroy(() => this.canal?.fechar());
    effect(() => {
      this.id();
      untracked(() => void this.carregar());
    });
    // Ao vivo: enquanto o formulário está aberto, a lista de produtos acompanha o que o feirante liga e desliga.
    // O que o cliente já digitou fica; um produto que acabou some do pedido e a tela diz qual foi.
    effect(() => {
      const aberto = this.banca() !== null && this.resultado() === null;
      untracked(() => {
        if (aberto && !this.canal) {
          this.canal = aoVivo.abrirVitrine(
            () => void this.atualizarProdutos(),
            (bancaId) => bancaId === Number(this.id()),
          );
        } else if (!aberto && this.canal) {
          this.canal.fechar();
          this.canal = null;
        }
      });
    });
    // Guarda o formulário na aba a cada mudança, até a reserva ser enviada.
    effect(() => {
      const rascunho: Rascunho = {
        chave: this.chave,
        impressao: this.impressao,
        nome: this.nome(),
        telefone: this.telefone(),
        horario: this.horario(),
        observacao: this.observacao(),
        quantidades: this.quantidades(),
      };
      if (this.carregado && !this.resultado()) {
        untracked(() => this.guardar(rascunho));
      }
    });
  }

  protected definirQuantidade(produtoId: number, valor: string): void {
    this.quantidades.update((q) => ({ ...q, [produtoId]: valor }));
  }

  /**
   * O feirante mudou algo na banca (produto ligado ou desligado, preço, produto novo ou removido): busca a banca de
   * novo (revalidando no servidor) e troca a lista e o total. Nada do que o cliente digitou é apagado, com uma
   * exceção: se a unidade do produto mudou (de kg para maço), a quantidade antiga não vale mais e só aquele campo é
   * limpo, com aviso. O que ele tinha pedido e acabou sai do pedido (`disponiveis()` já esconde o produto
   * indisponível) e a tela diz qual foi; se voltar, a quantidade que ele digitou volta junto. Preço que mudou num
   * produto que ele pediu aparece na faixa de aviso. O servidor confere tudo de novo ao enviar.
   */
  private async atualizarProdutos(): Promise<void> {
    const antes = this.banca();
    const id = Number(this.id());
    if (!antes || this.resultado() || this.enviando()) {
      return;
    }
    try {
      const r = await firstValueFrom(this.api.banca(id, true));
      if (Number(this.id()) !== id || this.resultado()) {
        return;
      }
      const digitado = this.quantidades();
      const pedidos = antes.produtos.filter((p) => p.disponivel && (digitado[p.id] ?? '').trim() !== '');
      const sairam = pedidos
        .filter((p) => !r.dados.produtos.some((n) => n.id === p.id && n.disponivel))
        .map((p) => p.nome);
      const avisos: string[] = [];
      if (sairam.length === 1) {
        avisos.push(`${sairam[0]} acabou de ficar indisponível e saiu da sua reserva.`);
      } else if (sairam.length > 1) {
        avisos.push(`${sairam.join(', ')} acabaram de ficar indisponíveis e saíram da sua reserva.`);
      }
      const limpar: number[] = [];
      for (const era of pedidos) {
        const agora = r.dados.produtos.find((n) => n.id === era.id && n.disponivel);
        if (!agora) {
          continue;
        }
        const unidadeEra = era.preco != null ? era.unidade : null;
        const unidadeAgora = agora.preco != null ? agora.unidade : null;
        if (unidadeEra !== unidadeAgora) {
          limpar.push(era.id);
          avisos.push(
            `${agora.nome} mudou de ${textoDoPreco(era) ?? 'sem preço'} para ${textoDoPreco(agora) ?? 'sem preço'}. ` +
              'Informe a quantidade de novo.',
          );
        } else if (textoDoPreco(era) !== textoDoPreco(agora)) {
          avisos.push(
            `O preço de ${agora.nome} mudou de ${textoDoPreco(era) ?? 'sem preço'} para ${textoDoPreco(agora) ?? 'sem preço'}.`,
          );
        }
      }
      if (limpar.length > 0) {
        this.quantidades.update((q) => {
          const novo = { ...q };
          limpar.forEach((id) => delete novo[id]);
          return novo;
        });
      }
      this.banca.set(r.dados);
      this.avisoDeProdutos.set(avisos.length === 0 ? null : avisos.join(' '));
    } catch (e) {
      if (paraErroApi(e).status === 404 && Number(this.id()) === id && !this.resultado()) {
        // A banca saiu da vitrine (a Diretoria a ocultou): não recebe mais reservas. O rascunho fica guardado na aba.
        this.banca.set(null);
        this.naoEncontrada.set(true);
      }
      // Sem rede ou erro passageiro: o formulário segue como está; o servidor confere de novo ao enviar.
    }
  }

  protected async carregar(): Promise<void> {
    this.erroCarga.set(null);
    this.naoEncontrada.set(false);
    this.banca.set(null);
    const id = Number(this.id());
    if (!Number.isInteger(id) || id <= 0) {
      this.naoEncontrada.set(true);
      return;
    }
    this.restaurar(id);
    try {
      const [banca, feira] = await Promise.all([
        firstValueFrom(this.api.banca(id)),
        firstValueFrom(this.api.feira()).catch(() => null),
      ]);
      this.feira.set(feira?.dados ?? null);
      this.banca.set(banca.dados);
      this.carregado = true;
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.status === 404) {
        this.naoEncontrada.set(true);
        return;
      }
      this.semConexao.set(erro.semConexao);
      this.erroCarga.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.enviando()) {
      return;
    }
    this.erro.set(null);
    this.semConexao.set(false);
    const erros = this.conferir();
    this.erros.set(erros);
    if (Object.keys(erros).length) {
      this.erro.set(erros['itens'] ?? null);
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    const pedido = this.montar();
    // Mudou algo desde a tentativa anterior: é outro pedido, então precisa de outra chave.
    const impressao = JSON.stringify(pedido);
    if (this.impressao !== null && this.impressao !== impressao) {
      this.chave = novaChave();
    }
    this.impressao = impressao;
    this.guardar(this.rascunhoAtual());

    this.enviando.set(true);
    try {
      for (let tentativa = 0; ; tentativa++) {
        try {
          const criada = await firstValueFrom(
            this.api.reservar(Number(this.id()), this.chave, pedido).pipe(timeout(TEMPO_LIMITE_MS)),
          );
          this.resultado.set(criada);
          this.apagarRascunho();
          this.guardarNoHistorico(criada);
          return;
        } catch (e) {
          const erro = paraErroApi(e);
          const podeRepetir = erro.semConexao || erro.status >= 500;
          if (podeRepetir && tentativa < ESPERAS_DO_REENVIO_MS.length) {
            await new Promise((ok) => setTimeout(ok, ESPERAS_DO_REENVIO_MS[tentativa]));
            continue;
          }
          this.tratar(erro.status, erro.codigo, erro.mensagem, erro.campos, erro.semConexao);
          return;
        }
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private tratar(
    status: number,
    codigo: string | undefined,
    mensagem: string,
    campos: Record<string, string> | undefined,
    semConexao: boolean,
  ): void {
    if (semConexao) {
      // O formulário e a chave ficam como estão: tocar de novo reenvia o mesmo pedido.
      this.semConexao.set(true);
      this.erro.set('Sem conexão. Toque para tentar de novo.');
      return;
    }
    if (codigo === 'IDEMPOTENCY_KEY_REUSADA') {
      this.chave = novaChave();
    }
    if (status === 400 && campos) {
      this.erros.set(campos);
      this.erro.set(campos['itens'] ?? null);
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.erro.set(mensagem);
  }

  private conferir(): Record<string, string> {
    const erros: Record<string, string> = {};
    if (this.nome().trim().length < 2) {
      erros['clienteNome'] = 'Informe seu nome.';
    }
    if (!telefoneValido(this.telefone())) {
      erros['clienteTelefone'] = 'Telefone inválido. Use DDD e número.';
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(this.horario())) {
      erros['retiradaHorario'] = 'Escolha o horário de retirada.';
    }
    const q = this.quantidades();
    for (const p of this.disponiveis()) {
      const leitura = this.comPreco(p) ? lerQuantidade(q[p.id] ?? '', p.unidade!) : null;
      if (leitura && 'erro' in leitura) {
        erros['quantidade-' + p.id] = leitura.erro;
      }
    }
    if (this.itens().length === 0) {
      erros['itens'] = 'Informe a quantidade de pelo menos um produto.';
    }
    return erros;
  }

  private itens(): PedidoDeReserva['itens'] {
    const q = this.quantidades();
    const itens: PedidoDeReserva['itens'] = [];
    for (const p of this.disponiveis()) {
      const texto = (q[p.id] ?? '').trim();
      if (!texto) {
        continue;
      }
      const leitura = this.comPreco(p) ? lerQuantidade(texto, p.unidade!) : null;
      if (leitura && 'valor' in leitura) {
        // O texto vai pronto ("1,5 kg") para quem lê a reserva; a conta usa o número.
        itens.push({
          produtoId: p.id,
          quantidade: quantidadeComUnidade(leitura.valor, p.unidade!),
          quantidadeNumero: leitura.valor,
        });
      } else {
        itens.push({ produtoId: p.id, quantidade: texto });
      }
    }
    return itens;
  }

  private montar(): PedidoDeReserva {
    const pedido: PedidoDeReserva = {
      clienteNome: this.nome().trim(),
      clienteTelefone: this.telefone(),
      retiradaHorario: this.horario(),
      itens: this.itens(),
    };
    if (this.observacao().trim()) {
      pedido.observacao = this.observacao().trim();
    }
    if (this.isca().trim()) {
      pedido.contato = this.isca();
    }
    return pedido;
  }

  /** HC-1: guarda o resumo no aparelho na hora, sem o cliente tocar em nada. Sem nome, telefone nem observação. */
  private guardarNoHistorico(criada: ReservaCriada): void {
    const b = this.banca();
    this.noHistorico.set(
      gravarNoHistorico(daReservaCriada(criada, { id: b?.id ?? Number(this.id()), nome: b?.nome ?? '' })),
    );
  }

  // ----- Rascunho na aba (sessionStorage) -----

  private rascunhoAtual(): Rascunho {
    return {
      chave: this.chave,
      impressao: this.impressao,
      nome: this.nome(),
      telefone: this.telefone(),
      horario: this.horario(),
      observacao: this.observacao(),
      quantidades: this.quantidades(),
    };
  }

  private restaurar(bancaId: number): void {
    this.chave = novaChave();
    this.impressao = null;
    try {
      const bruto = sessionStorage.getItem(PREFIXO_RASCUNHO + bancaId);
      if (!bruto) {
        return;
      }
      const r = JSON.parse(bruto) as Rascunho;
      this.chave = r.chave;
      this.impressao = r.impressao;
      this.nome.set(r.nome ?? '');
      this.telefone.set(r.telefone ?? '');
      this.horario.set(r.horario ?? '');
      this.observacao.set(r.observacao ?? '');
      this.quantidades.set(r.quantidades ?? {});
    } catch {
      // Sem sessionStorage ou rascunho ilegível: começa em branco.
    }
  }

  private guardar(r: Rascunho): void {
    try {
      sessionStorage.setItem(PREFIXO_RASCUNHO + this.id(), JSON.stringify(r));
    } catch {
      // Sem sessionStorage: o formulário só não sobrevive a recarregar a página.
    }
  }

  private apagarRascunho(): void {
    try {
      sessionStorage.removeItem(PREFIXO_RASCUNHO + this.id());
    } catch {
      // nada a apagar
    }
  }
}
