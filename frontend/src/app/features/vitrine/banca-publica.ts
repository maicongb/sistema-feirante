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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AoVivo } from '../../core/ao-vivo/ao-vivo';
import { ConexaoService } from '../../core/conexao.service';
import { ApiService, BancaPublica as DadosDaBanca, enderecoDaFoto } from '../../core/http/api.service';
import { paraErroApi } from '../../core/http/erro-api';
import { temHistorico } from '../../core/historico/historico-do-cliente';
import { AtualizadoEm } from '../../shared/ui/atualizado-em';
import { Botao } from '../../shared/ui/botao';
import { EstadoVazio } from '../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { FaixaConexao } from '../../shared/ui/faixa-conexao';
import { Icone } from '../../shared/ui/icone';
import { SeloDisponibilidade } from '../../shared/ui/selo-disponibilidade';
import { formatarData, nomeDoDia } from '../../shared/util/data';
import { linkDoBoxNoMapa, linkDoMapa } from '../../shared/util/mapa';
import { momentoDoCarimbo } from './recente';
import { textoDoPreco } from '../../shared/util/unidade';

/**
 * T-C2: página pública da banca (US-25). "Falar no WhatsApp" só aparece quando a banca tem número.
 * Banca oculta ou inexistente: "Banca não encontrada", sem dizer por quê.
 * FI-S4: "Onde encontrar" lista os dias da banca com o lugar, o box de cada lugar e o mapa.
 */
@Component({
  selector: 'app-banca-publica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, EstadoVazio, FaixaAviso, FaixaConexao, Icone, RouterLink, SeloDisponibilidade],
  template: `
    <app-faixa-conexao />
    <main class="tela">
      <a class="voltar" routerLink="/">Voltar para a vitrine</a>
      @if (temHistorico) {
        <a class="voltar minhas" routerLink="/minhas-reservas"><app-icone nome="cesta" /> Minhas reservas</a>
      }
      <p class="oculto" role="status" aria-live="polite">{{ mudancas() }}</p>
      @if (banca(); as b) {
        @if (b.fotoId) {
          <img class="foto-banca" [src]="foto(b.fotoId, 'grande')" [alt]="'Foto da banca ' + b.nome" width="1280" height="960" />
        }
        <h1>{{ b.nome }}</h1>
        @if (carimbo(); as momento) {
          <app-atualizado-em [momento]="momento" />
        }
        @if (b.descricao) {
          <p>{{ b.descricao }}</p>
        }
        @if (b.onde?.length) {
          <section class="secao" aria-labelledby="titulo-onde">
            <h2 id="titulo-onde">Onde encontrar</h2>
            @if (b.proximaData; as p) {
              <p class="proxima">
                <strong>Próxima feira da banca:</strong> {{ nomeDoDia(p.diaSemana) }}, {{ formatarData(p.data) }}, das {{ p.abertura }} às
                {{ p.fechamento }}{{ p.local ? ', ' + p.local.nome : '' }}
              </p>
            }
            <ul class="itens">
              @for (o of b.onde; track o.diaSemana) {
                <li class="item">
                  <span class="nome">{{ nomeDoDia(o.diaSemana) }}{{ o.local ? ': ' + o.local.nome : '' }}</span>
                  @for (box of o.boxes; track $index) {
                    <span class="apoio">Box {{ box.numero }} · {{ box.setor }}</span>
                    @if (linkDoBox(box); as ver) {
                      <a class="mapa" [href]="ver" target="_blank" rel="noopener">Ver o box no mapa <span class="oculto">(box {{ box.numero }})</span></a>
                    }
                  }
                  @if (o.desde) {
                    <span class="apoio">A partir de {{ formatarData(o.desde) }}</span>
                  }
                  @if (o.ate) {
                    <span class="apoio">Até {{ formatarData(o.ate) }}</span>
                  }
                  @if (o.local?.endereco; as endereco) {
                    <a class="mapa" [href]="mapa(endereco)" target="_blank" rel="noopener">Ver no mapa <span class="oculto">({{ o.local!.nome }})</span></a>
                  }
                </li>
              }
            </ul>
          </section>
        } @else {
          @for (box of b.boxes; track $index) {
            <p class="box">
              <strong>Box {{ box.numero }}</strong> · {{ box.setor }}{{ box.local ? ' · ' + box.local : '' }}
              @if (linkDoBox(box); as ver) {
                <a class="mapa" [href]="ver" target="_blank" rel="noopener">Ver o box no mapa <span class="oculto">(box {{ box.numero }})</span></a>
              }
            </p>
          }
        }
        @if (b.aceitaReserva) {
          <a appBotao variante="principal" [routerLink]="['/bancas', b.id, 'reservar']">Reservar produtos</a>
        } @else {
          <app-faixa-aviso variante="info">Esta banca não está aceitando reservas agora.</app-faixa-aviso>
        }
        @if (linkWhatsapp(); as link) {
          <a appBotao variante="secundario" [href]="link" target="_blank" rel="noopener noreferrer"><app-icone nome="conversa" /> Falar no WhatsApp</a>
        }
        <section class="secao" aria-labelledby="titulo-produtos">
          <h2 id="titulo-produtos">Produtos</h2>
          <ul class="itens">
            @for (p of b.produtos; track p.id) {
              <li class="item" [class.indisponivel]="!p.disponivel" [class.com-foto]="!!p.fotoId">
                @if (p.fotoId) {
                  <img class="miniatura" [src]="foto(p.fotoId)" alt="" width="80" height="80" loading="lazy" decoding="async" />
                }
                <span class="nome">{{ p.nome }}</span>
                <span class="apoio">{{ p.categoria }}@if (textoDoPreco(p); as preco) { · {{ preco }} }</span>
                @if (p.descricaoCurta) {
                  <span class="apoio">{{ p.descricaoCurta }}</span>
                }
                <app-selo-disponibilidade [disponivel]="p.disponivel" />
              </li>
            }
          </ul>
        </section>
      } @else if (naoEncontrada()) {
        <app-estado-vazio texto="Banca não encontrada">
          <a appBotao variante="secundario" routerLink="/">Ver a vitrine</a>
        </app-estado-vazio>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    .voltar {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .minhas {
      gap: var(--feira-espaco-2);
    }
    h1 {
      overflow-wrap: anywhere;
    }
    .box,
    .proxima {
      font-size: var(--feira-fonte-corpo);
    }
    .mapa {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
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
    .indisponivel .nome {
      text-decoration: line-through;
    }
    /* F2-S3: foto da banca no topo (até 240 px de altura) e miniatura de 80 px nos produtos, com tamanho fixo. */
    .foto-banca {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 4 / 3;
      max-height: 240px;
      object-fit: cover;
      border-radius: var(--feira-raio);
      background: var(--feira-neutro-fundo);
    }
    .item.com-foto {
      grid-template-columns: 80px minmax(0, 1fr);
      column-gap: var(--feira-espaco-3);
    }
    .item.com-foto > :not(.miniatura) {
      grid-column: 2;
    }
    .miniatura {
      grid-column: 1;
      grid-row: 1 / span 4;
      width: 80px;
      height: 80px;
      object-fit: cover;
      border-radius: var(--feira-raio);
      background: var(--feira-neutro-fundo);
    }
  `,
})
export class BancaPublica {
  /** HC-18: o link "Minhas reservas" só aparece quando o aparelho tem alguma reserva guardada. */
  protected readonly temHistorico = temHistorico();
  private readonly api = inject(ApiService);
  private readonly conexao = inject(ConexaoService);

  /** Parâmetro da rota (`withComponentInputBinding`). */
  readonly id = input.required<string>();

  /** Endereço público da foto (F2-S3): a grande só no topo, a miniatura na lista. */
  protected readonly foto = enderecoDaFoto;
  protected readonly mapa = linkDoMapa;
  protected readonly linkDoBox = linkDoBoxNoMapa;
  protected readonly nomeDoDia = nomeDoDia;
  protected readonly formatarData = formatarData;
  /** Preço em número e unidade (etapa 2 do Pix da banca), com o texto livre ao lado. */
  protected readonly textoDoPreco = textoDoPreco;

  protected readonly banca = signal<DadosDaBanca | null>(null);
  protected readonly naoEncontrada = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  private readonly geradoEm = signal<Date | null>(null);
  protected readonly carimbo = computed(() => momentoDoCarimbo(this.conexao, this.geradoEm()));
  protected readonly linkWhatsapp = computed(() => {
    const banca = this.banca();
    const numero = banca?.whatsappComercial?.replace(/\D/g, '');
    // US-35: a conversa já abre com o nome da banca.
    return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(`Olá! Vi a banca ${banca?.nome} na vitrine da feira.`)}` : null;
  });

  /** Dito aos leitores de tela quando um produto da banca muda de disponibilidade com a página aberta. */
  protected readonly mudancas = signal('');

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.carregar());
    });
    // Ao vivo: só os avisos desta banca interessam. Os produtos mudam no lugar, sem a página piscar.
    const canal = inject(AoVivo).abrirVitrine(
      () => void this.atualizarEmSilencio(),
      (bancaId) => bancaId === Number(this.id()),
    );
    inject(DestroyRef).onDestroy(() => canal.fechar());
  }

  private async atualizarEmSilencio(): Promise<void> {
    const antes = this.banca();
    const id = Number(this.id());
    if (!antes || !Number.isInteger(id) || id <= 0) {
      return;
    }
    try {
      const r = await firstValueFrom(this.api.banca(id, true));
      if (Number(this.id()) !== id) {
        return; // o cliente já foi para outra banca
      }
      this.banca.set(r.dados);
      this.geradoEm.set(r.geradoEm);
      this.mudancas.set(descreverMudancas(antes.produtos, r.dados.produtos));
    } catch (e) {
      // Banca que saiu da vitrine: a página diz "não encontrada". Qualquer outra falha deixa a página como está.
      if (paraErroApi(e).status === 404) {
        this.banca.set(null);
        this.naoEncontrada.set(true);
        this.mudancas.set('Esta banca saiu da vitrine.');
      }
    }
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    this.naoEncontrada.set(false);
    this.banca.set(null);
    const id = Number(this.id());
    if (!Number.isInteger(id) || id <= 0) {
      this.naoEncontrada.set(true);
      return;
    }
    try {
      const r = await firstValueFrom(this.api.banca(id));
      this.banca.set(r.dados);
      this.geradoEm.set(r.geradoEm);
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.status === 404) {
        this.naoEncontrada.set(true);
        return;
      }
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }
}

/**
 * "Tomate ficou indisponível. Alface: de R$ 3,00 o maço para R$ 3,50 o maço. Couve é nova na banca." para o leitor de
 * tela; vazio quando nada mudou de disponibilidade, preço ou da lista de produtos.
 */
export function descreverMudancas(antes: DadosDaBanca['produtos'], depois: DadosDaBanca['produtos']): string {
  const eram = new Map(antes.map((p) => [p.id, p]));
  const frases: string[] = [];
  for (const p of depois) {
    const era = eram.get(p.id);
    if (!era) {
      frases.push(`${p.nome} é novo na banca.`);
      continue;
    }
    if (era.disponivel !== p.disponivel) {
      frases.push(`${p.nome} ${p.disponivel ? 'voltou' : 'ficou indisponível'}.`);
    }
    const eraPreco = textoDoPreco(era);
    const agoraPreco = textoDoPreco(p);
    if (eraPreco !== agoraPreco) {
      frases.push(
        eraPreco && agoraPreco
          ? `${p.nome}: de ${eraPreco} para ${agoraPreco}.`
          : agoraPreco
            ? `${p.nome} agora custa ${agoraPreco}.`
            : `${p.nome} ficou sem preço informado.`,
      );
    }
  }
  const continuam = new Set(depois.map((p) => p.id));
  for (const p of antes) {
    if (!continuam.has(p.id)) {
      frases.push(`${p.nome} saiu da banca.`);
    }
  }
  return frases.join(' ');
}
