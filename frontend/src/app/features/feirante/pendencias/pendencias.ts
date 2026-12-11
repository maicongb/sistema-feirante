import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConexaoService } from '../../../core/conexao.service';
import {
  ComunicadoDoFeirante,
  LancamentoDoFeirante,
  MeuProduto,
  ReservaDoFeirante,
} from '../../../core/http/api.service';
import {
  AcaoNaFila,
  ArmazenamentoLocal,
  CHAVE_COBRANCA,
  CHAVE_COMUNICADOS,
  CHAVE_PRODUTOS,
  CHAVE_RESERVAS,
} from '../../../core/offline/armazenamento-local';
import {
  NomesConhecidos,
  SEM_NOMES,
  competenciaCurta,
  consequenciaDoDescarte,
  descreverAcao,
} from '../../../core/offline/descricao-da-acao';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { Botao } from '../../../shared/ui/botao';
import { Cartao } from '../../../shared/ui/cartao';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { SeloFila } from '../../../shared/ui/selo-fila';

/**
 * T-F11: pendências (Arquitetura 5.3, regra 7). Lista a fila do aparelho em ordem de envio, com o estado de cada
 * ação, e deixa tentar de novo ou descartar o que falhou. Diz com franqueza que o envio só acontece com o app aberto.
 */
@Component({
  selector: 'app-pendencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Cartao, DialogoConfirmacao, EstadoVazio, FaixaAviso, RouterLink, SeloFila],
  template: `
    <main class="tela">
      <h1>Pendências</h1>
      <p class="apoio">
        O envio só acontece com o app aberto. Se você fechar o app, as ações esperam aqui até você abrir de novo.
      </p>
      @if (fila.pausada()) {
        <app-faixa-aviso variante="alerta">
          Entre de novo para enviar as ações. <a routerLink="/entrar">Entrar</a>
        </app-faixa-aviso>
      }
      @if (itens().length === 0) {
        <app-estado-vazio texto="Nenhuma pendência. Tudo foi enviado." />
      } @else {
        <ol class="lista" aria-label="Ações na fila">
          @for (item of itens(); track item.acao.id) {
            <li>
              <app-cartao>
                <div class="item">
                  <p class="descricao">{{ item.descricao }}</p>
                  <app-selo-fila [estado]="item.acao.estado === 'falhou' ? 'falhou' : 'pendente'" />
                  @if (item.acao.estado === 'falhou') {
                    <p class="motivo">{{ item.acao.ultimoErro }}</p>
                    <div class="botoes">
                      <button
                        appBotao
                        variante="principal"
                        type="button"
                        [attr.aria-label]="'Tentar de novo: ' + item.descricao"
                        (click)="tentarDeNovo(item.acao.id)"
                      >
                        Tentar de novo
                      </button>
                      <button
                        appBotao
                        variante="secundario"
                        type="button"
                        [attr.aria-label]="'Descartar: ' + item.descricao"
                        (click)="descartando.set(item.acao)"
                      >
                        Descartar
                      </button>
                    </div>
                  } @else {
                    <p class="apoio">{{ quando(item.acao) }}</p>
                    @if (conexao.online()) {
                      <button
                        appBotao
                        variante="secundario"
                        type="button"
                        [attr.aria-label]="'Tentar agora: ' + item.descricao"
                        (click)="fila.tentarAgora()"
                      >
                        Tentar agora
                      </button>
                    }
                  }
                </div>
              </app-cartao>
            </li>
          }
        </ol>
      }
      <p class="apoio">Ações da Diretoria não passam por aqui: ela trabalha com conexão.</p>
    </main>
    @if (descartando(); as acao) {
      <app-dialogo-confirmacao
        titulo="Descartar esta ação?"
        [texto]="consequencia(acao)"
        rotuloConfirmar="Descartar"
        rotuloCancelar="Voltar"
        textoCarregando="Descartando..."
        variante="perigo"
        (confirmada)="descartar(acao)"
        (cancelar)="descartando.set(null)"
      />
    }
  `,
  styles: `
    .lista {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: grid;
      gap: var(--feira-espaco-3);
      justify-items: start;
    }
    .descricao {
      font-size: var(--feira-fonte-secao);
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .motivo {
      overflow-wrap: anywhere;
    }
    .botoes {
      display: grid;
      gap: var(--feira-espaco-3);
      width: 100%;
    }
  `,
})
export class Pendencias implements OnInit {
  protected readonly fila = inject(FilaDeEnvio);
  protected readonly conexao = inject(ConexaoService);
  private readonly armazenamento = inject(ArmazenamentoLocal);

  private readonly nomes = signal<NomesConhecidos>(SEM_NOMES);
  protected readonly descartando = signal<AcaoNaFila | null>(null);
  protected readonly consequencia = consequenciaDoDescarte;

  protected readonly itens = computed(() =>
    this.fila.acoes().map((acao) => ({ acao, descricao: descreverAcao(acao, this.nomes()) })),
  );

  async ngOnInit(): Promise<void> {
    const [produtos, reservas, cobranca, comunicados] = await Promise.all([
      this.armazenamento.lerDado<MeuProduto[]>(CHAVE_PRODUTOS),
      this.armazenamento.lerDado<ReservaDoFeirante[]>(CHAVE_RESERVAS),
      this.armazenamento.lerDado<{ lancamentos: LancamentoDoFeirante[] }>(CHAVE_COBRANCA),
      this.armazenamento.lerDado<ComunicadoDoFeirante[]>(CHAVE_COMUNICADOS),
    ]);
    const competencias = new Map<number, string>();
    for (const l of cobranca?.valor.lancamentos ?? []) {
      if (l.competencia) {
        competencias.set(l.id, competenciaCurta(l.competencia));
      }
    }
    this.nomes.set({
      produtos: new Map((produtos?.valor ?? []).map((p) => [p.id, p.nome])),
      reservas: new Map((reservas?.valor ?? []).map((r) => [r.id, r.codigo])),
      competencias,
      comunicados: new Map((comunicados?.valor ?? []).map((c) => [c.id, c.titulo])),
    });
  }

  protected quando(acao: AcaoNaFila): string {
    if (!this.conexao.online()) {
      return 'Sem conexão. Vai ser enviada quando a conexão voltar.';
    }
    const minutos = Math.ceil((acao.proximaTentativa - Date.now()) / 60_000);
    return minutos > 0 ? `Nova tentativa em ${minutos} min.` : 'Enviando em instantes.';
  }

  protected async tentarDeNovo(id: number): Promise<void> {
    await this.fila.tentarDeNovoAcao(id);
  }

  protected async descartar(acao: AcaoNaFila): Promise<void> {
    await this.fila.descartarAcao(acao.id);
    this.descartando.set(null);
  }
}
