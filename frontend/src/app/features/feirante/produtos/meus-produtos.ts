import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AoVivo } from '../../../core/ao-vivo/ao-vivo';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, MeuProduto } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_PRODUTOS } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AlternarDisponibilidade } from '../../../shared/ui/alternar-disponibilidade';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { Botao } from '../../../shared/ui/botao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { SeloFila } from '../../../shared/ui/selo-fila';
import { textoDoPreco } from '../../../shared/util/unidade';

/** Sem o canal ao vivo (4G ruim, proxy que corta), a lista se atualiza sozinha neste intervalo. */
const CONSULTA_DA_BANCA_MS = 10_000;

/**
 * T-F5: produtos do feirante com o controle de disponibilidade de um toque (US-28). Sem rede, a lista vem
 * do aparelho e continua alternável: o toque entra na fila e mostra "Pendente de envio".
 */
@Component({
  selector: 'app-meus-produtos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlternarDisponibilidade, AtualizadoEm, Botao, EstadoVazio, FaixaAviso, Icone, RouterLink, SeloFila],
  template: `
    <main class="tela">
      <h1>Meus produtos</h1>
      @if (guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      @if (produtos(); as lista) {
        @if (lista.length === 0) {
          <app-estado-vazio texto="Nenhum produto cadastrado" />
        } @else {
          <ul class="lista">
            @for (p of lista; track p.id) {
              <li class="produto">
                <div class="dados">
                  <a class="nome" [routerLink]="['/produtos', p.id]">{{ p.nome }}</a>
                  <span class="apoio">{{ p.categoria }}@if (textoDoPreco(p); as preco) { · {{ preco }} }</span>
                  @switch (fila.selo(p.id)) {
                    @case ('pendente') {
                      <app-selo-fila estado="pendente" />
                    }
                    @case ('enviado') {
                      <app-selo-fila estado="enviado" />
                    }
                  }
                </div>
                <app-alternar-disponibilidade
                  [produto]="p.nome"
                  [disponivel]="fila.disponivel(p)"
                  (alternar)="alternar(p, $event)"
                />
                @if (fila.selo(p.id) === 'falhou') {
                  <div class="falhou" role="alert">
                    <p class="motivo">{{ fila.motivoDaFalha(p.id) }}</p>
                    <button appBotao variante="perigo" type="button" (click)="fila.tentarDeNovo(p.id)">
                      <app-icone nome="exclamacao" /> Falhou. Toque para tentar de novo
                    </button>
                    <button appBotao variante="secundario" type="button" (click)="fila.descartar(p.id)">Descartar</button>
                  </div>
                }
              </li>
            }
          </ul>
        }
        <div class="tela__acoes">
          <a appBotao variante="principal" routerLink="/produtos/novo"><app-icone nome="mais" /> Novo produto</a>
        </div>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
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
    .produto {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: var(--feira-espaco-3);
      align-items: center;
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .dados {
      display: grid;
      gap: var(--feira-espaco-1);
      justify-items: start;
      min-width: 0;
    }
    .nome {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .falhou {
      grid-column: 1 / -1;
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .motivo {
      color: var(--feira-erro);
      font-weight: 600;
    }
  `,
})
export class MeusProdutos {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  protected readonly fila = inject(FilaDeEnvio);
  /** Preço em número e unidade (etapa 2 do Pix da banca), com o texto livre ao lado. */
  protected readonly textoDoPreco = textoDoPreco;

  protected readonly produtos = signal<MeuProduto[] | null>(null);
  protected readonly guardadoEm = signal<Date | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);

  constructor() {
    void this.carregar();
    // Ao vivo: outro aparelho do mesmo feirante mudou algo; a lista é buscada de novo, sem piscar a tela.
    const canal = inject(AoVivo).abrir({
      url: '/api/v1/feirante/banca/eventos',
      comToken: true,
      deveBuscar: (evento) => evento === 'banca-do-feirante-mudou',
      aoBuscar: () => void this.atualizarEmSilencio(),
      consultaMs: CONSULTA_DA_BANCA_MS,
    });
    inject(DestroyRef).onDestroy(() => canal.fechar());
  }

  /**
   * Busca a lista de novo sem "Carregando..." e sem erro na tela: se falhar, a lista de agora fica. O que está na fila
   * deste aparelho continua "Pendente de envio" (a fila se sobrepõe à lista).
   */
  private async atualizarEmSilencio(): Promise<void> {
    if (this.produtos() === null) {
      return; // a primeira carga ainda não terminou, ou falhou: o botão "Tentar de novo" cuida disso
    }
    const dono = this.sessoes.associadoId();
    try {
      const lista = await firstValueFrom(this.api.meusProdutos());
      this.fila.esquecerConfirmados();
      this.produtos.set(lista);
      this.guardadoEm.set(null);
      this.erro.set(null);
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_PRODUTOS, { associadoId: dono, valor: lista, gravadoEm: Date.now() });
      }
    } catch {
      // Sem rede ou erro passageiro: a tela segue com o que tem, e o próximo aviso tenta de novo.
    }
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    const dono = this.sessoes.associadoId();
    try {
      const lista = await firstValueFrom(this.api.meusProdutos());
      this.fila.esquecerConfirmados();
      this.produtos.set(lista);
      this.guardadoEm.set(null);
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_PRODUTOS, { associadoId: dono, valor: lista, gravadoEm: Date.now() });
      }
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<MeuProduto[]>(CHAVE_PRODUTOS);
        if (guardado && guardado.associadoId === dono) {
          this.produtos.set(guardado.valor);
          this.guardadoEm.set(new Date(guardado.gravadoEm));
          return;
        }
        this.semConexao.set(true);
        this.erro.set('Sem conexão. Tente novamente.');
        return;
      }
      this.erro.set(erro.mensagem);
    }
  }

  protected alternar(p: MeuProduto, disponivel: boolean): void {
    void this.fila.alternar(p.id, disponivel);
  }
}
