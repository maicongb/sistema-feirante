import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AoVivo } from '../../../core/ao-vivo/ao-vivo';
import { SomDeAviso } from '../../../core/ao-vivo/som-de-aviso';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, ReservaDoFeirante } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_RESERVAS } from '../../../core/offline/armazenamento-local';
import { podarReservasVencidas } from '../../../core/offline/retencao';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { Botao } from '../../../shared/ui/botao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { SeloFila } from '../../../shared/ui/selo-fila';
import { SeloReserva } from '../../../shared/ui/selo-reserva';
import { formatarData } from '../../../shared/util/data';
import { AVISO_DA_RESERVA } from './aviso-da-reserva';

type Filtro = 'pendentes' | 'confirmadas' | 'todas';

/** Sem o canal ao vivo (4G ruim, proxy que corta), a lista se atualiza sozinha neste intervalo. */
const CONSULTA_DA_BANCA_MS = 10_000;

/**
 * T-F7: reservas da banca, ordenadas por dia e horário de retirada (US-32). Sem rede, a lista vem do aparelho.
 * O estado mostrado já considera o que está na fila ("Pendente de envio").
 */
@Component({
  selector: 'app-reservas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, Botao, EstadoVazio, FaixaAviso, RouterLink, SeloFila, SeloReserva],
  template: `
    <main class="tela" (pointerdown)="som.preparar()">
      <h1>Reservas</h1>
      <button type="button" class="som" [attr.aria-pressed]="som.ligado()" (click)="som.alternar()">
        Som e vibração: {{ som.ligado() ? 'ligado' : 'desligado' }}
      </button>
      @if (guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      <div role="status">
        @if (novas() > 0) {
          <p class="nova">
            <span>{{ novas() === 1 ? 'Chegou uma reserva nova.' : 'Chegaram ' + novas() + ' reservas novas.' }}</span>
            <button type="button" class="entendi" (click)="novas.set(0)">Entendi</button>
          </p>
        }
      </div>
      @if (reservas()) {
        <div class="filtros" role="group" aria-label="Filtrar reservas">
          @for (f of filtros; track f.valor) {
            <button
              type="button"
              class="filtro"
              [class.ativo]="filtro() === f.valor"
              [attr.aria-pressed]="filtro() === f.valor"
              (click)="filtro.set(f.valor)"
            >
              {{ f.texto }}
            </button>
          }
        </div>
        @if (visiveis().length === 0) {
          <app-estado-vazio [texto]="vazio()" />
        } @else {
          <ul class="lista">
            @for (r of visiveis(); track r.id) {
              <li class="reserva">
                <a class="principal" [routerLink]="['/reservas', r.id]">
                  <span class="horario">{{ formatarData(r.diaFeira) }} às {{ r.retiradaHorario }}</span>
                  <span class="cliente">{{ r.clienteNome ?? 'Dados apagados' }} · {{ r.codigo }}</span>
                  @if (r.local) {
                    <span class="apoio">{{ r.local.nome }}</span>
                  }
                  <span class="apoio">{{ resumo(r) }}</span>
                  @if (r.aviso) {
                    <span class="aviso">{{ avisos[r.aviso] }}</span>
                  }
                </a>
                <div class="selos">
                  <app-selo-reserva [estado]="fila.estadoDaReserva(r)" />
                  @switch (fila.seloReserva(r.id)) {
                    @case ('pendente') {
                      <app-selo-fila estado="pendente" />
                    }
                    @case ('enviado') {
                      <app-selo-fila estado="enviado" />
                    }
                    @case ('falhou') {
                      <app-selo-fila estado="falhou" />
                    }
                  }
                </div>
              </li>
            }
          </ul>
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
    .aviso {
      color: var(--feira-erro);
      font-weight: 700;
    }
    .som {
      align-self: flex-start;
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-3);
      background: transparent;
      color: inherit;
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      font: inherit;
    }
    .nova {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-primaria);
      color: var(--feira-sobre-primaria);
      font-weight: 700;
    }
    .entendi {
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid var(--feira-sobre-primaria);
      border-radius: var(--feira-raio);
      background: transparent;
      color: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .filtros {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--feira-espaco-2);
    }
    .filtro {
      min-height: var(--feira-alvo);
      padding: 0 var(--feira-espaco-2);
      border: var(--feira-borda-controle) solid var(--feira-primaria);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-primaria);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
      cursor: pointer;
    }
    .filtro.ativo {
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
    .reserva {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .principal {
      display: grid;
      gap: var(--feira-espaco-1);
      min-height: var(--feira-alvo);
      color: var(--feira-texto);
      text-decoration: none;
    }
    .horario {
      color: var(--feira-primaria);
      font-weight: 700;
    }
    .cliente {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .selos {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class Reservas {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  protected readonly fila = inject(FilaDeEnvio);
  protected readonly formatarData = formatarData;
  protected readonly avisos = AVISO_DA_RESERVA;

  protected readonly filtros: { valor: Filtro; texto: string }[] = [
    { valor: 'pendentes', texto: 'Pendentes' },
    { valor: 'confirmadas', texto: 'Confirmadas' },
    { valor: 'todas', texto: 'Todas' },
  ];
  protected readonly filtro = signal<Filtro>('pendentes');
  protected readonly reservas = signal<ReservaDoFeirante[] | null>(null);
  protected readonly guardadoEm = signal<Date | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);

  protected readonly visiveis = computed(() => {
    const lista = this.reservas() ?? [];
    const f = this.filtro();
    return lista.filter((r) => {
      const estado = this.fila.estadoDaReserva(r);
      return f === 'todas' || (f === 'pendentes' ? estado === 'PENDENTE' : estado === 'CONFIRMADA');
    });
  });

  protected readonly vazio = computed(() =>
    this.filtro() === 'todas' ? 'Nenhuma reserva ainda' : `Nenhuma reserva ${this.filtro() === 'pendentes' ? 'pendente' : 'confirmada'}`,
  );

  /** Reservas que chegaram agora, enquanto a tela estava aberta (some quando o feirante toca em "Entendi"). */
  protected readonly novas = signal(0);
  protected readonly som = inject(SomDeAviso);

  constructor() {
    void this.carregar();
    // Ao vivo: o servidor avisa quando chega reserva ou ela muda; a lista é buscada de novo, sem piscar a tela.
    // Sem canal (4G ruim, proxy), a lista se atualiza sozinha a cada 10 s.
    const canal = inject(AoVivo).abrir({
      url: '/api/v1/feirante/reservas/eventos',
      comToken: true,
      // O canal do feirante também leva avisos de Produtos e Minha banca: a lista de reservas ignora esses.
      deveBuscar: (evento) => evento === 'reserva-mudou',
      aoBuscar: () => void this.atualizarEmSilencio(),
      consultaMs: CONSULTA_DA_BANCA_MS,
    });
    inject(DestroyRef).onDestroy(() => canal.fechar());
  }

  protected resumo(r: ReservaDoFeirante): string {
    return r.itens.map((i) => `${i.quantidade} de ${i.nome}`).join(', ');
  }

  /**
   * Busca a lista de novo sem "Carregando..." e sem erro na tela: se falhar, a lista de agora fica. Reservas com ids
   * que não estavam na lista viram o aviso de "nova reserva".
   */
  private async atualizarEmSilencio(): Promise<void> {
    if (this.reservas() === null) {
      return; // a primeira carga ainda não terminou, ou falhou: o botão "Tentar de novo" cuida disso
    }
    const dono = this.sessoes.associadoId();
    try {
      const lista = await firstValueFrom(this.api.reservasDoFeirante());
      const conhecidas = new Set((this.reservas() ?? []).map((r) => r.id));
      const chegaram = lista.filter((r) => !conhecidas.has(r.id)).length;
      this.fila.esquecerReservasConfirmadas();
      this.reservas.set(lista);
      this.guardadoEm.set(null);
      this.erro.set(null);
      if (chegaram > 0) {
        this.novas.update((n) => n + chegaram);
        this.som.tocar();
      }
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_RESERVAS, { associadoId: dono, valor: lista, gravadoEm: Date.now() });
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
      const lista = await firstValueFrom(this.api.reservasDoFeirante());
      this.fila.esquecerReservasConfirmadas();
      this.reservas.set(lista);
      this.guardadoEm.set(null);
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_RESERVAS, { associadoId: dono, valor: lista, gravadoEm: Date.now() });
      }
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<ReservaDoFeirante[]>(CHAVE_RESERVAS);
        if (guardado && guardado.associadoId === dono) {
          // O servidor já apagou nome e telefone de reservas com mais de 30 dias: o aparelho também apaga (Q-5).
          const valor = podarReservasVencidas(guardado.valor);
          if (valor !== guardado.valor) {
            await this.armazenamento.gravarDado(CHAVE_RESERVAS, { ...guardado, valor });
          }
          this.reservas.set(valor);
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
}
