import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, AssociadoResumo, Pagina } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { SeloInformado } from '../../../shared/ui/selo-informado';
import { formatarDinheiro } from '../../../shared/util/dinheiro';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';
import { DialogoRedefinirPin } from './dialogo-redefinir-pin';
import { FluxoAssociado } from './fluxo-associado';

const TAMANHO = 20;

/** T-A2: lista de associados (cartões no celular, tabela a partir de 1024 px), paginada. */
@Component({
  selector: 'app-lista-associados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeStatus, Botao, DialogoRedefinirPin, EstadoVazio, FaixaAviso, Icone, RouterLink, SeloInformado],
  template: `
    <main class="tela tela--larga">
      <header class="topo">
        <h1>Associados</h1>
        <a appBotao variante="principal" routerLink="/diretoria/associados/novo" class="novo">
          <app-icone nome="mais" /> Novo associado
        </a>
        <a appBotao variante="secundario" routerLink="/diretoria/cartazes" class="novo">Cartazes das bancas</a>
      </header>

      <div class="filtro">
        <button
          appBotao
          type="button"
          [variante]="soEmAtraso() ? 'principal' : 'secundario'"
          [attr.aria-pressed]="soEmAtraso()"
          (click)="alternarAtraso()"
        >
          Em atraso
        </button>
        <button
          appBotao
          type="button"
          [variante]="soInformados() ? 'principal' : 'secundario'"
          [attr.aria-pressed]="soInformados()"
          (click)="alternarInformados()"
        >
          Pagamento informado
        </button>
      </div>

      @if (fluxo.aviso(); as aviso) {
        <app-faixa-aviso variante="sucesso">{{ aviso }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar(pagina())">Tentar de novo</button>
      }

      @if (dados(); as d) {
        @if (d.totalElements === 0) {
          <app-estado-vazio texto="Nenhum associado cadastrado">
            <a appBotao variante="principal" routerLink="/diretoria/associados/novo">Novo associado</a>
          </app-estado-vazio>
        } @else {
          <table>
            <caption class="oculto">Associados cadastrados</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Telefone</th>
                <th scope="col">Status</th>
                <th scope="col">Em aberto</th>
                <th scope="col">Vencido</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              @for (a of d.content; track a.id) {
                <tr>
                  <td data-rotulo="Nome" class="nome"><a [routerLink]="['/diretoria/associados', a.id]">{{ a.nome }}</a></td>
                  <td data-rotulo="Telefone">{{ telefone(a.telefone) }}</td>
                  <td data-rotulo="Status">
                    <app-badge-status [status]="a.status" />
                    @if (a.status === 'inadimplente') {
                      <span class="apoio">{{ a.visivelNaVitrine ? 'Banca na vitrine' : 'Banca oculta' }}</span>
                    }
                    @if (a.pagamentoInformado) {
                      <app-selo-informado />
                    }
                  </td>
                  <td data-rotulo="Em aberto">{{ dinheiro(a.valorEmAberto) }}</td>
                  <td data-rotulo="Vencido">
                    @if (a.emAtraso) {
                      <strong class="atraso">{{ dinheiro(a.valorVencido) }} (em atraso)</strong>
                    } @else {
                      {{ dinheiro(a.valorVencido) }}
                    }
                  </td>
                  <td data-rotulo="Ações">
                    <button appBotao variante="secundario" type="button" (click)="abrirDialogo(a)">
                      Redefinir PIN
                      <span class="oculto">de {{ a.nome }}</span>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          @if (totalPaginas() > 1) {
            <nav class="paginacao" aria-label="Páginas">
              <button appBotao type="button" [attr.disabled]="d.page === 0 ? '' : null" (click)="carregar(d.page - 1)">
                Anterior
              </button>
              <span class="apoio">Página {{ d.page + 1 }} de {{ totalPaginas() }}</span>
              <button
                appBotao
                type="button"
                [attr.disabled]="d.page + 1 >= totalPaginas() ? '' : null"
                (click)="carregar(d.page + 1)"
              >
                Próxima
              </button>
            </nav>
          }
        }
      } @else if (!erro()) {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>

    @if (selecionado(); as a) {
      <app-dialogo-redefinir-pin
        [associado]="a"
        [erro]="erroDialogo()"
        [carregando]="redefinindo()"
        (confirmada)="redefinir($event)"
        (cancelar)="fecharDialogo()"
      />
    }
  `,
  styles: `
    .topo {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-3);
      align-items: center;
      justify-content: space-between;
    }
    .novo {
      width: auto;
    }
    .filtro {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .filtro button {
      width: auto;
    }
    .atraso {
      color: var(--feira-erro);
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th {
      text-align: left;
      padding: var(--feira-espaco-3);
      border-bottom: var(--feira-borda-controle) solid var(--feira-borda);
    }
    td {
      padding: var(--feira-espaco-3);
      border-bottom: 1px solid var(--feira-borda);
      vertical-align: middle;
    }
    .nome {
      font-weight: 700;
    }
    .nome a {
      color: var(--feira-primaria);
    }
    .paginacao {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
    /* Abaixo de 1024 px a tabela vira cartões empilhados (plano S1, T-A2). */
    @media (max-width: 1023.98px) {
      thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      table,
      tbody,
      tr,
      td {
        display: block;
      }
      tr {
        margin-bottom: var(--feira-espaco-3);
        padding: var(--feira-espaco-4);
        border-radius: var(--feira-raio);
        background: var(--feira-superficie);
        box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      }
      td {
        display: flex;
        flex-wrap: wrap;
        gap: var(--feira-espaco-2);
        align-items: center;
        justify-content: space-between;
        padding: var(--feira-espaco-2) 0;
        border: 0;
      }
      td::before {
        content: attr(data-rotulo);
        font-size: var(--feira-fonte-apoio);
        color: var(--feira-texto-2);
      }
      td.nome::before {
        content: none;
      }
      td button {
        width: 100%;
      }
    }
  `,
})
export class ListaAssociados {
  private readonly api = inject(ApiService);
  private readonly destruido = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly fluxo = inject(FluxoAssociado);

  protected readonly dados = signal<Pagina<AssociadoResumo> | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly pagina = signal(0);
  protected readonly selecionado = signal<AssociadoResumo | null>(null);
  protected readonly erroDialogo = signal<string | null>(null);
  protected readonly redefinindo = signal(false);
  protected readonly telefone = formatarTelefoneGuardado;
  protected readonly dinheiro = formatarDinheiro;
  protected readonly soEmAtraso = signal(false);
  protected readonly soInformados = signal(false);
  protected readonly totalPaginas = computed(() => {
    const d = this.dados();
    return d ? Math.max(1, Math.ceil(d.totalElements / d.size)) : 1;
  });

  constructor() {
    this.carregar(0);
  }

  protected carregar(pagina: number): void {
    this.erro.set(null);
    this.pagina.set(pagina);
    this.api
      .associados(pagina, TAMANHO, this.soEmAtraso(), this.soInformados())
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (d) => this.dados.set(d),
        error: (e: unknown) => this.erro.set(paraErroApi(e).mensagem),
      });
  }

  protected alternarAtraso(): void {
    this.soEmAtraso.update((v) => !v);
    this.carregar(0);
  }

  protected alternarInformados(): void {
    this.soInformados.update((v) => !v);
    this.carregar(0);
  }

  protected abrirDialogo(associado: AssociadoResumo): void {
    this.fluxo.aviso.set(null);
    this.erroDialogo.set(null);
    this.selecionado.set(associado);
  }

  protected fecharDialogo(): void {
    this.selecionado.set(null);
  }

  protected async redefinir(pinNovo: string | undefined): Promise<void> {
    const associado = this.selecionado();
    if (!associado || this.redefinindo()) {
      return;
    }
    this.redefinindo.set(true);
    this.erroDialogo.set(null);
    try {
      const resposta = await firstValueFrom(this.api.redefinirPin(associado.id, pinNovo));
      this.selecionado.set(null);
      if (resposta?.pinGerado) {
        this.fluxo.pinGerado.set({ nome: associado.nome, pin: resposta.pinGerado, contexto: 'redefinicao' });
        await this.router.navigateByUrl('/diretoria/associados/pin-gerado');
      } else {
        this.fluxo.aviso.set(`PIN de ${associado.nome} redefinido.`);
      }
    } catch (erro) {
      this.erroDialogo.set(paraErroApi(erro).mensagem);
    } finally {
      this.redefinindo.set(false);
    }
  }
}
