import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, Carteirinha as DadosCarteirinha } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import {
  ArmazenamentoLocal,
  CHAVE_CARTEIRINHA,
  CHAVE_FOTO_CARTEIRINHA,
} from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { ComunicadosFeirante } from '../comunicados/comunicados-feirante';
import { CobrancaFeirante } from '../mensalidades/cobranca-feirante';
import { Icone } from '../../../shared/ui/icone';
import { lerComoDataUrl } from '../../../shared/util/reduzir-foto';
import { formatarData, nomeDoDia } from '../../../shared/util/data';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';

/** A miniatura da foto (F2-S5) guardada no aparelho, com o id dela para saber se ainda é a atual. */
interface FotoGuardada {
  fotoId: string;
  dataUrl: string;
}

/**
 * T-F3: carteirinha, para mostrar na feira. Legível ao sol e sem rolagem em 360 × 640 px.
 * Sem rede, abre a última carteirinha guardada no aparelho, com "Atualizado em" (S9, US-37). "Sair" apaga do aparelho a banca, os produtos e a fila
 * do feirante; com ações pendentes, pergunta antes (S3). Com foto (F2-S5, US-07), ela fica ao lado do nome; a miniatura
 * é guardada no aparelho para aparecer sem rede e sai com o resto ao sair do app.
 */
@Component({
  selector: 'app-carteirinha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, BadgeStatus, Botao, Cartao, DialogoConfirmacao, FaixaAviso, Icone, RouterLink],
  template: `
    <main class="tela">
      <header class="topo">
        <h1>Carteirinha</h1>
        <button appBotao variante="secundario" type="button" (click)="pedirSaida()">
          <app-icone nome="sair" /> Sair
        </button>
      </header>
      @if (dados(); as c) {
        <app-cartao class="carteira">
          <p class="faixa-marca"><span>Feira Livre <span class="noturna">Noturna</span></span><span>Associado</span></p>
          <div class="corpo">
            <div class="identidade">
              @if (foto(); as src) {
                <img class="foto" [src]="src" [alt]="'Foto de ' + c.nome" width="88" height="110" />
              }
              <div class="identidade__texto">
                <p class="nome">{{ c.nome }}</p>
                <p class="telefone">{{ telefone(c.telefone) }}</p>
              </div>
            </div>
            <app-badge-status [status]="c.status" />
            @if (atualizadoEm(); as momento) {
              <app-atualizado-em [momento]="momento" />
            }
            @if (c.boxes.length === 0) {
              <p class="apoio">Boxes: nenhum box vinculado</p>
            } @else {
              <ul class="boxes" [attr.aria-label]="c.boxes.length === 1 ? 'Box' : 'Boxes'">
                @for (b of c.boxes; track $index) {
                  <li><strong>Box {{ b.numero }}</strong> · {{ b.setor }}{{ variosLugares() && b.local ? ' · ' + b.local : '' }}</li>
                }
              </ul>
            }
            @let dias = c.dias ?? [];
            @if (dias.length > 0) {
              <ul class="dias" aria-label="Seus dias na feira">
                @for (d of dias; track d.diaSemana) {
                  <li>{{ descreverDia(d) }}</li>
                }
              </ul>
            }
            @let semIr = c.ausencias ?? [];
            @if (semIr.length > 0) {
              <p class="apoio">Não vai em: {{ datasSemIr(semIr) }}</p>
            }
          </div>
        </app-cartao>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
      <div class="tela__acoes acoes-duplas">
        <a appBotao variante="secundario" routerLink="/mensalidades">Mensalidades</a>
        <a appBotao variante="secundario" routerLink="/comunicados">
          Comunicados
          @if (comunicados.novos(); as n) {
            <span class="contagem">{{ n }}<span class="oculto"> {{ n === 1 ? 'novo' : 'novos' }}</span></span>
          } @else {
            <span class="oculto">Nenhum novo</span>
          }
        </a>
      </div>
    </main>
    @if (confirmandoSaida()) {
      <app-dialogo-confirmacao
        titulo="Sair do app?"
        [texto]="textoPendencias()"
        rotuloConfirmar="Sair mesmo assim"
        rotuloCancelar="Ficar"
        textoCarregando="Saindo..."
        variante="perigo"
        (confirmada)="sair()"
        (cancelar)="confirmandoSaida.set(false)"
      />
    }
  `,
  styles: `
    /* Cara de carteirinha: faixa verde-mata com o nome da feira, número do box em destaque. */
    .carteira {
      padding: 0;
      overflow: hidden;
    }
    .faixa-marca {
      display: flex;
      justify-content: space-between;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-1) var(--feira-espaco-3);
      background: var(--feira-marca);
      color: var(--feira-sobre-marca);
      font-size: var(--feira-fonte-apoio);
      font-weight: 700;
    }
    .faixa-marca .noturna {
      color: var(--feira-destaque);
    }
    .corpo {
      display: grid;
      gap: var(--feira-espaco-2);
      justify-items: start;
      padding: var(--feira-espaco-2) var(--feira-espaco-3) var(--feira-espaco-3);
    }
    .identidade {
      display: flex;
      align-items: center;
      gap: var(--feira-espaco-3);
      width: 100%;
    }
    .identidade__texto {
      display: grid;
      gap: var(--feira-espaco-1);
      min-width: 0;
    }
    .foto {
      flex: none;
      width: 88px;
      height: 110px;
      object-fit: cover;
      border-radius: var(--feira-raio);
      border: 2px solid var(--feira-primaria);
    }
    .nome {
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-secao);
      font-weight: 900;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    .telefone {
      font-size: var(--feira-fonte-corpo);
      color: var(--feira-texto-2);
      font-variant-numeric: tabular-nums;
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
    }
    .contagem {
      min-width: 1.75em;
      padding: 0 var(--feira-espaco-2);
      border-radius: var(--feira-raio-pilula);
      background: var(--feira-destaque);
      color: var(--feira-sobre-destaque);
      font-weight: 800;
    }
    .acoes-duplas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--feira-espaco-3);
    }
    .boxes {
      display: grid;
      gap: var(--feira-espaco-1);
      width: 100%;
      margin: 0;
      padding: var(--feira-espaco-2) 0 0;
      border-top: 1px dashed var(--feira-superficie-borda);
      list-style: none;
      font-size: var(--feira-fonte-corpo);
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .boxes strong {
      color: var(--feira-primaria);
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-secao);
      font-weight: 900;
    }
    .dias {
      display: grid;
      gap: var(--feira-espaco-1);
      width: 100%;
      margin: 0;
      padding: var(--feira-espaco-1) var(--feira-espaco-2);
      border-radius: var(--feira-raio);
      background: var(--feira-pagina);
      color: var(--feira-texto-2);
      list-style: none;
      font-size: var(--feira-fonte-apoio);
      overflow-wrap: anywhere;
    }
  `,
})
export class Carteirinha {
  private readonly api = inject(ApiService);
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly destruido = inject(DestroyRef);
  private readonly fila = inject(FilaDeEnvio);
  private readonly cobranca = inject(CobrancaFeirante);
  private readonly comunicados = inject(ComunicadosFeirante);
  private readonly armazenamento = inject(ArmazenamentoLocal);

  protected readonly dados = signal<DadosCarteirinha | null>(null);
  protected readonly erro = signal<string | null>(null);
  /** Preenchido só quando a carteirinha veio do aparelho (sem rede). */
  protected readonly atualizadoEm = signal<Date | null>(null);
  /** Miniatura da foto em data URL; nula sem foto ou quando não deu para buscá-la (C-8). */
  protected readonly foto = signal<string | null>(null);
  protected readonly telefone = formatarTelefoneGuardado;
  protected readonly confirmandoSaida = signal(false);

  /** FI-S3: "Quinta · Estacionamento de Samambaia", com "a partir de" ou "até" quando houver. */
  protected descreverDia(d: NonNullable<DadosCarteirinha['dias']>[number]): string {
    const partes = [nomeDoDia(d.diaSemana), d.local].filter(Boolean).join(' · ');
    const desde = d.desde ? `, a partir de ${formatarData(d.desde)}` : '';
    const ate = d.ate ? `, até ${formatarData(d.ate)}` : '';
    return partes + desde + ate;
  }

  protected datasSemIr(datas: string[]): string {
    return datas.map(formatarData).join(', ');
  }
  /** O lugar só aparece quando os boxes estão em mais de um lugar, para a carteirinha caber na tela. */
  protected readonly variosLugares = computed(
    () => new Set((this.dados()?.boxes ?? []).map((b) => b.local ?? '')).size > 1,
  );

  protected readonly textoPendencias = computed(() => {
    const n = this.fila.acoes().length;
    return n === 1
      ? 'Você tem 1 alteração pendente de envio. Se sair agora, ela será descartada.'
      : `Você tem ${n} alterações pendentes de envio. Se sair agora, elas serão descartadas.`;
  });

  constructor() {
    // O cartão já conta os novos: a faixa não repete na carteirinha, que precisa caber em 360 × 640 sem rolagem.
    this.comunicados.semFaixa.set(true);
    this.destruido.onDestroy(() => this.comunicados.semFaixa.set(false));
    this.carregar();
  }

  protected carregar(): void {
    this.erro.set(null);
    this.api
      .carteirinha()
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (c) => {
          this.atualizadoEm.set(null);
          this.dados.set(c);
          const dono = this.sessoes.associadoId();
          if (dono !== null) {
            void this.armazenamento.gravarDado(CHAVE_CARTEIRINHA, { associadoId: dono, valor: c, gravadoEm: Date.now() });
          }
          void this.atualizarFoto(c.fotoId ?? null, dono);
        },
        error: (e: unknown) => {
          const erro = paraErroApi(e);
          // 401 já foi tratado pelo interceptor (sessão acabou). Aqui ficam rede e falhas.
          if (erro.semConexao) {
            void this.mostrarGuardada();
          } else {
            this.erro.set(erro.mensagem);
          }
        },
      });
  }

  /** Sem rede: a última carteirinha do próprio feirante, ou o aviso padrão se nunca foi aberta. */
  private async mostrarGuardada(): Promise<void> {
    const guardado = await this.armazenamento.lerDado<DadosCarteirinha>(CHAVE_CARTEIRINHA);
    if (guardado && guardado.associadoId === this.sessoes.associadoId()) {
      this.dados.set(guardado.valor);
      this.atualizadoEm.set(new Date(guardado.gravadoEm));
      this.foto.set((await this.fotoGuardada(guardado.valor.fotoId ?? null, guardado.associadoId)) ?? null);
      return;
    }
    this.erro.set('Sem conexão. Tente novamente.');
  }

  /**
   * Com rede: sem foto, apaga a guardada; com a mesma foto já guardada, usa ela; com foto nova, busca a miniatura e
   * guarda. Se a busca falhar, a carteirinha segue sem foto (C-8).
   */
  private async atualizarFoto(fotoId: string | null, dono: number | null): Promise<void> {
    if (!fotoId) {
      this.foto.set(null);
      await this.armazenamento.apagarDado(CHAVE_FOTO_CARTEIRINHA);
      return;
    }
    const guardada = await this.fotoGuardada(fotoId, dono);
    if (guardada) {
      this.foto.set(guardada);
      return;
    }
    this.api
      .fotoDaCarteirinha()
      .pipe(takeUntilDestroyed(this.destruido))
      .subscribe({
        next: (imagem) => void this.mostrarEGuardar(imagem, fotoId, dono),
        error: () => this.foto.set(null),
      });
  }

  private async mostrarEGuardar(imagem: Blob, fotoId: string, dono: number | null): Promise<void> {
    const dataUrl = await lerComoDataUrl(imagem);
    this.foto.set(dataUrl);
    if (dono !== null) {
      const valor: FotoGuardada = { fotoId, dataUrl };
      await this.armazenamento.gravarDado(CHAVE_FOTO_CARTEIRINHA, { associadoId: dono, valor, gravadoEm: Date.now() });
    }
  }

  /** A miniatura guardada, só se for do mesmo feirante e da mesma foto. */
  private async fotoGuardada(fotoId: string | null, dono: number | null): Promise<string | null> {
    if (!fotoId || dono === null) {
      return null;
    }
    const guardada = await this.armazenamento.lerDado<FotoGuardada>(CHAVE_FOTO_CARTEIRINHA);
    return guardada && guardada.associadoId === dono && guardada.valor.fotoId === fotoId ? guardada.valor.dataUrl : null;
  }

  /** Com ações na fila, pergunta antes: sair apaga tudo do aparelho (seção 6.5). */
  protected pedirSaida(): void {
    if (this.fila.acoes().length > 0) {
      this.confirmandoSaida.set(true);
      return;
    }
    void this.sair();
  }

  protected async sair(): Promise<void> {
    this.confirmandoSaida.set(false);
    this.sessoes.sair();
    this.cobranca.limpar();
    this.comunicados.limpar();
    await this.fila.limpar();
    void this.router.navigateByUrl('/entrar');
  }
}
