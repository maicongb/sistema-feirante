import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  AssociadoDetalhe,
  Box,
  BoxDoAssociado,
  MudancaDeStatus,
  StatusAssociado,
} from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { BadgeStatus } from '../../../shared/ui/badge-status';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoFoto, TEXTOS_DA_FOTO, TextosDoCampoFoto } from '../../../shared/ui/campo-foto';
import { CampoTelefone } from '../../../shared/ui/campo-telefone';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { SeloInformado } from '../../../shared/ui/selo-informado';
import { formatarData, formatarDataHora } from '../../../shared/util/data';
import { formatarDinheiro } from '../../../shared/util/dinheiro';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { formatarTelefoneGuardado, telefoneValido } from '../../../shared/util/telefone';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { DiasNaFeira } from './dias-na-feira';

const ROTULO_STATUS: Record<StatusAssociado, string> = {
  ativo: 'ATIVO',
  inadimplente: 'INADIMPLENTE',
  suspenso: 'SUSPENSO',
};

/** Aviso de privacidade da foto da carteirinha (F2-S5, seção 6.4). */
export const AVISO_DA_FOTO_DO_ASSOCIADO =
  'A foto serve só para identificar o associado na feira. Ela aparece na carteirinha dele e nesta ficha, nunca na ' +
  'vitrine. Só a Diretoria coloca, troca ou remove. No celular do feirante, a foto é apagada quando ele sai do app.';

const TEXTOS_DA_FOTO_DO_ASSOCIADO: TextosDoCampoFoto = {
  ...TEXTOS_DA_FOTO,
  alt: 'Prévia da foto do associado',
  escolher: 'Tirar ou escolher foto',
};

/**
 * T-A4 (S2): ficha do associado. Edita dados, põe a foto da carteirinha (F2-S5), suspende e reativa (com histórico)
 * e cuida dos boxes e dos dias na feira (FI-S3).
 */
@Component({
  selector: 'app-detalhe-associado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BadgeStatus,
    Botao,
    Campo,
    CampoFoto,
    CampoTelefone,
    DialogoConfirmacao,
    DiasNaFeira,
    FaixaAviso,
    RouterLink,
    SeloInformado,
  ],
  template: `
    <main class="tela tela--larga">
      <a routerLink="/diretoria/associados" class="voltar">Voltar para associados</a>
      @if (associado(); as a) {
        <header class="topo">
          <h1>{{ a.nome }}</h1>
          <app-badge-status [status]="a.status" />
        </header>
        <a appBotao variante="secundario" routerLink="/diretoria/cartazes" [queryParams]="{ associado: a.id }" class="cartaz">
          Cartaz da banca
        </a>

        @if (aviso(); as texto) {
          <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
        }

        <!-- A Diretoria abre a ficha, na maioria das vezes, para ver o que o associado deve e dar a baixa (UX-020). -->
        <section aria-labelledby="sec-cobranca">
          <h2 id="sec-cobranca">Cobrança</h2>
          <p>
            Em aberto: <strong>{{ dinheiro(a.valorEmAberto) }}</strong>
            · Vencido: <strong [class.atraso]="a.emAtraso">{{ dinheiro(a.valorVencido) }}</strong>
            @if (a.emAtraso) {
              <span class="atraso"> (em atraso)</span>
            }
          </p>
          @if (a.status === 'inadimplente' && a.inadimplenteDesde) {
            <p>Inadimplente desde {{ data(a.inadimplenteDesde) }}.</p>
          }
          <p>Banca na vitrine: <strong>{{ a.visivelNaVitrine ? 'sim' : 'não' }}</strong></p>
          @if (a.pagamentoInformado) {
            <p><app-selo-informado /> O feirante avisou que pagou. Confira e dê a baixa.</p>
          }
          <a appBotao variante="secundario" [routerLink]="['/diretoria/cobranca']" [queryParams]="{ associadoId: a.id }">
            Ver lançamentos
          </a>
        </section>

        <section aria-labelledby="sec-dados">
          <h2 id="sec-dados">Dados</h2>
          @if (erroDados(); as mensagem) {
            <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
          }
          <form (submit)="salvarDados($event)" novalidate>
            <app-campo rotulo="Nome" [(valor)]="nome" [erro]="erroNome()" [maximo]="120" autocompletar="off" />
            <app-campo-telefone [(valor)]="telefone" [erro]="erroTelefone()" />
            <p class="apoio">O telefone é o login do feirante. O PIN continua o mesmo.</p>
            <button appBotao variante="secundario" type="submit" [carregando]="salvandoDados()" textoCarregando="Salvando...">
              Salvar dados
            </button>
          </form>
        </section>

        <div class="foto-do-associado">
          <app-campo-foto
            rotulo="Foto do associado"
            [textos]="textosDaFoto"
            [retrato]="true"
            [fotoId]="a.fotoId ?? null"
            [carregar]="carregarFoto"
            [enviar]="enviarFoto"
            [apagar]="apagarFoto"
            (trocou)="fotoTrocada($event)"
          />
          <p class="apoio">{{ avisoDaFoto }}</p>
        </div>

        <section aria-labelledby="sec-status">
          <h2 id="sec-status">Status</h2>
          @if (a.status === 'suspenso') {
            <p>Suspenso: a banca não aparece na vitrine e novas reservas ficam bloqueadas.</p>
            <button appBotao variante="secundario" type="button" (click)="abrirStatus('ativo')">Reativar associado</button>
          } @else {
            @if (a.status === 'inadimplente') {
              <p class="apoio">A inadimplência é marcada pelo sistema e sai quando o pagamento recebe baixa.</p>
            }
            <button appBotao variante="perigo" type="button" (click)="abrirStatus('suspenso')">Suspender associado</button>
          }
        </section>

        <section aria-labelledby="sec-acesso">
          <h2 id="sec-acesso">Acesso ao app</h2>
          @if (a.acessoAtivo) {
            <p class="apoio">Para quem saiu ou foi afastado da associação. O feirante não entra mais no app e fica suspenso.</p>
            <button appBotao variante="perigo" type="button" (click)="abrirAcesso('desligar')">Desligar acesso</button>
          } @else {
            <p>Acesso desligado: o feirante não entra no app.</p>
            <button appBotao variante="secundario" type="button" (click)="abrirAcesso('religar')">Religar acesso</button>
          }
        </section>

        <section aria-labelledby="sec-boxes">
          <h2 id="sec-boxes">Boxes</h2>
          @if (erroBoxes(); as mensagem) {
            <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
          }
          @if (a.boxes.length === 0) {
            <p class="apoio">Nenhum box vinculado.</p>
          } @else {
            <ul class="lista">
              @for (b of a.boxes; track b.id) {
                <li>
                  <span><strong>Box {{ b.numero }}</strong> · {{ b.setor }}{{ b.local ? ' · ' + b.local : '' }} <span class="apoio">desde {{ data(b.desde) }}</span></span>
                  <button appBotao variante="secundario" type="button" (click)="desvincularSelecionado.set(b)">
                    Desvincular <span class="oculto">box {{ b.numero }}</span>
                  </button>
                </li>
              }
            </ul>
          }
          @if (livres(); as lista) {
            @if (lista.length === 0) {
              <p class="apoio">
                Nenhum box livre. <a routerLink="/diretoria/setores">Cadastre boxes em Setores e boxes</a>.
              </p>
            } @else {
              <form class="vincular" (submit)="vincular($event)" novalidate>
                <div class="campo">
                  <label for="box-livre">Box livre</label>
                  <select
                    id="box-livre"
                    class="controle"
                    [value]="boxEscolhido()"
                    (change)="boxEscolhido.set($any($event.target).value)"
                    [attr.aria-invalid]="erroVinculo() ? 'true' : null"
                    [attr.aria-describedby]="erroVinculo() ? 'box-livre-erro' : null"
                  >
                    <option value="">Escolha o box</option>
                    @let grupos = porLugar(lista);
                    @if (grupos.length > 1) {
                      @for (g of grupos; track g.local) {
                        <optgroup [label]="g.local">
                          @for (b of g.boxes; track b.id) {
                            <option [value]="b.id">Box {{ b.numero }} · {{ b.setor }} · {{ b.local }}</option>
                          }
                        </optgroup>
                      }
                    } @else {
                      @for (b of lista; track b.id) {
                        <option [value]="b.id">Box {{ b.numero }} · {{ b.setor }}{{ b.local ? ' · ' + b.local : '' }}</option>
                      }
                    }
                  </select>
                  @if (erroVinculo(); as mensagem) {
                    <p class="erro" id="box-livre-erro" role="alert">{{ mensagem }}</p>
                  }
                </div>
                <button appBotao variante="secundario" type="submit" [carregando]="vinculando()" textoCarregando="Vinculando...">
                  Vincular box
                </button>
              </form>
            }
          }
        </section>

        <app-dias-na-feira [associadoId]="a.id" />

        <section aria-labelledby="sec-historico">
          <h2 id="sec-historico">Histórico de status</h2>
          @if (historico().length === 0) {
            <p class="apoio">Nenhuma mudança de status registrada.</p>
          } @else {
            <ol class="historico">
              @for (h of historico(); track h.id) {
                <li>
                  <span class="apoio">{{ dataHora(h.criadoEm) }}</span>
                  <span>
                    De {{ rotulo(h.statusAnterior) }} para {{ rotulo(h.statusNovo) }},
                    por {{ h.origem === 'DIRETORIA' ? 'Diretoria' : 'sistema' }}
                  </span>
                  @if (h.motivo) {
                    <span class="apoio">Motivo: {{ h.motivo }}</span>
                  }
                </li>
              }
            </ol>
          }
        </section>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>

    @if (statusPedido(); as pedido) {
      <app-dialogo-confirmacao
        [titulo]="pedido === 'suspenso' ? 'Suspender ' + (associado()?.nome ?? '') + '?' : 'Reativar ' + (associado()?.nome ?? '') + '?'"
        [texto]="pedido === 'suspenso'
          ? 'A banca deixa de aparecer na vitrine e novas reservas ficam bloqueadas. O feirante ainda entra no app.'
          : 'O associado volta a ficar ativo e a banca volta a aparecer na vitrine.'"
        [rotuloConfirmar]="pedido === 'suspenso' ? 'Suspender' : 'Reativar'"
        [variante]="pedido === 'suspenso' ? 'perigo' : 'principal'"
        [erro]="erroStatus()"
        [carregando]="mudandoStatus()"
        (confirmada)="confirmarStatus()"
        (cancelar)="statusPedido.set(null)"
      >
        <app-campo rotulo="Motivo (opcional)" [(valor)]="motivo" [maximo]="300" autocompletar="off" />
      </app-dialogo-confirmacao>
    }

    @if (acessoPedido(); as pedido) {
      <app-dialogo-confirmacao
        [titulo]="(pedido === 'desligar' ? 'Desligar o acesso de ' : 'Religar o acesso de ') + (associado()?.nome ?? '') + '?'"
        [texto]="pedido === 'desligar'
          ? 'O feirante sai do app agora e não consegue entrar de novo. O associado fica suspenso: a banca some da vitrine e a mensalidade deixa de ser gerada. O cadastro e as cobranças ficam guardados.'
          : 'O feirante volta a entrar com o mesmo PIN. O status continua suspenso até você reativar o associado.'"
        [rotuloConfirmar]="pedido === 'desligar' ? 'Desligar acesso' : 'Religar acesso'"
        [variante]="pedido === 'desligar' ? 'perigo' : 'principal'"
        [erro]="erroAcesso()"
        [carregando]="mudandoAcesso()"
        (confirmada)="confirmarAcesso()"
        (cancelar)="acessoPedido.set(null)"
      >
        @if (pedido === 'desligar') {
          <app-campo rotulo="Motivo (opcional)" [(valor)]="motivoAcesso" [maximo]="300" autocompletar="off" />
        }
      </app-dialogo-confirmacao>
    }

    @if (desvincularSelecionado(); as b) {
      <app-dialogo-confirmacao
        [titulo]="'Desvincular o box ' + b.numero + '?'"
        texto="O box fica livre para outro associado. O histórico do vínculo é guardado."
        rotuloConfirmar="Desvincular"
        textoCarregando="Desvinculando..."
        variante="perigo"
        [erro]="erroDesvincular()"
        [carregando]="desvinculando()"
        (confirmada)="desvincular(b)"
        (cancelar)="desvincularSelecionado.set(null)"
      />
    }
  `,
  styles: `
    .voltar {
      display: inline-flex;
      align-items: center;
      min-height: var(--feira-alvo);
      color: var(--feira-primaria);
      font-weight: 600;
    }
    .topo {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-3);
      align-items: center;
    }
    h1 {
      overflow-wrap: anywhere;
    }
    .cartaz {
      width: auto;
      align-self: flex-start;
    }
    section,
    .foto-do-associado {
      display: grid;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
      justify-items: start;
    }
    form {
      display: grid;
      gap: var(--feira-espaco-3);
      width: 100%;
      max-width: 480px;
    }
    .lista,
    .historico {
      display: grid;
      gap: var(--feira-espaco-3);
      width: 100%;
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
    .historico li {
      display: grid;
      gap: var(--feira-espaco-1);
      padding-bottom: var(--feira-espaco-3);
      border-bottom: 1px solid var(--feira-borda);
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
    .atraso {
      color: var(--feira-erro);
      font-weight: 700;
    }
  `,
})
export class DetalheAssociado implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Vem da rota `associados/:id` (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly associado = signal<AssociadoDetalhe | null>(null);
  protected readonly historico = signal<MudancaDeStatus[]>([]);
  protected readonly livres = signal<Box[] | null>(null);

  /** FI-S2: os boxes livres agrupados por lugar, na ordem em que chegam (lugar, setor, número). */
  protected porLugar(lista: Box[]): { local: string; boxes: Box[] }[] {
    const grupos: { local: string; boxes: Box[] }[] = [];
    for (const b of lista) {
      const local = b.local ?? '';
      const grupo = grupos.find((g) => g.local === local);
      if (grupo) {
        grupo.boxes.push(b);
      } else {
        grupos.push({ local, boxes: [b] });
      }
    }
    return grupos;
  }
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  protected readonly nome = signal('');
  protected readonly telefone = signal('');
  protected readonly erroNome = signal<string | null>(null);
  protected readonly erroTelefone = signal<string | null>(null);
  protected readonly erroDados = signal<string | null>(null);
  protected readonly salvandoDados = signal(false);

  protected readonly statusPedido = signal<'ativo' | 'suspenso' | null>(null);
  protected readonly motivo = signal('');
  protected readonly erroStatus = signal<string | null>(null);
  protected readonly mudandoStatus = signal(false);

  protected readonly acessoPedido = signal<'desligar' | 'religar' | null>(null);
  protected readonly motivoAcesso = signal('');
  protected readonly erroAcesso = signal<string | null>(null);
  protected readonly mudandoAcesso = signal(false);

  protected readonly boxEscolhido = signal('');
  protected readonly erroVinculo = signal<string | null>(null);
  protected readonly erroBoxes = signal<string | null>(null);
  protected readonly vinculando = signal(false);
  protected readonly desvincularSelecionado = signal<BoxDoAssociado | null>(null);
  protected readonly erroDesvincular = signal<string | null>(null);
  protected readonly desvinculando = signal(false);

  protected readonly dinheiro = formatarDinheiro;
  protected readonly data = formatarData;
  protected readonly dataHora = formatarDataHora;
  private readonly numero = computed(() => Number(this.id()));

  protected readonly textosDaFoto = TEXTOS_DA_FOTO_DO_ASSOCIADO;
  protected readonly avisoDaFoto = AVISO_DA_FOTO_DO_ASSOCIADO;
  protected readonly carregarFoto = () => this.api.fotoDoAssociado(this.numero());
  protected readonly enviarFoto = (foto: Blob) => this.api.enviarFotoDoAssociado(this.numero(), foto);
  protected readonly apagarFoto = () => this.api.removerFotoDoAssociado(this.numero());

  /** Só troca a foto na ficha; o que está sendo editado em "Dados" continua como está. */
  protected fotoTrocada(fotoId: string | null): void {
    this.associado.update((a) => (a ? { ...a, fotoId } : a));
  }

  ngOnInit(): void {
    void this.carregar();
  }

  protected rotulo(status: StatusAssociado | undefined): string {
    return status ? ROTULO_STATUS[status] : 'sem status';
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      const [associado, historico, livres] = await Promise.all([
        firstValueFrom(this.api.associado(this.numero())),
        firstValueFrom(this.api.historicoDeStatus(this.numero())),
        firstValueFrom(this.api.boxes(true)),
      ]);
      this.mostrar(associado);
      this.historico.set(historico);
      this.livres.set(livres);
    } catch (e) {
      const erro = paraErroApi(e);
      this.erro.set(erro.status === 404 ? 'Associado não encontrado.' : erro.mensagem);
    }
  }

  protected async salvarDados(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvandoDados()) {
      return;
    }
    this.aviso.set(null);
    this.erroDados.set(null);
    this.erroNome.set(this.nome().trim() ? null : 'Informe o nome.');
    this.erroTelefone.set(telefoneValido(this.telefone()) ? null : 'Informe o telefone com DDD.');
    if (this.erroNome() || this.erroTelefone()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.salvandoDados.set(true);
    try {
      const atualizado = await firstValueFrom(
        this.api.editarAssociado(this.numero(), this.nome().trim(), this.telefone()),
      );
      this.mostrar(atualizado);
      this.aviso.set('Dados salvos.');
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.codigo === 'TELEFONE_JA_CADASTRADO') {
        this.erroTelefone.set('Telefone já cadastrado.');
      } else if (erro.status === 400 && erro.campos) {
        this.erroNome.set(erro.campos['nome'] ?? null);
        this.erroTelefone.set(erro.campos['telefone'] ?? null);
      } else {
        this.erroDados.set(erro.mensagem);
      }
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvandoDados.set(false);
    }
  }

  protected abrirStatus(status: 'ativo' | 'suspenso'): void {
    this.aviso.set(null);
    this.motivo.set('');
    this.erroStatus.set(null);
    this.statusPedido.set(status);
  }

  protected async confirmarStatus(): Promise<void> {
    const pedido = this.statusPedido();
    if (!pedido || this.mudandoStatus()) {
      return;
    }
    this.mudandoStatus.set(true);
    this.erroStatus.set(null);
    try {
      const motivo = this.motivo().trim();
      const atualizado = await firstValueFrom(this.api.mudarStatus(this.numero(), pedido, motivo || undefined));
      this.associado.set(atualizado);
      this.historico.set(await firstValueFrom(this.api.historicoDeStatus(this.numero())));
      this.statusPedido.set(null);
      // Reativar reavalia na hora: com mensalidade vencida o associado continua inadimplente (S7).
      this.aviso.set(
        pedido === 'suspenso'
          ? 'Associado suspenso.'
          : atualizado.status === 'inadimplente'
            ? 'Associado reativado. Como há mensalidade vencida, está INADIMPLENTE.'
            : 'Associado reativado.',
      );
    } catch (e) {
      this.erroStatus.set(paraErroApi(e).mensagem);
    } finally {
      this.mudandoStatus.set(false);
    }
  }

  protected abrirAcesso(pedido: 'desligar' | 'religar'): void {
    this.aviso.set(null);
    this.motivoAcesso.set('');
    this.erroAcesso.set(null);
    this.acessoPedido.set(pedido);
  }

  /** SEG-04: desligar suspende junto; religar só devolve a entrada no app. */
  protected async confirmarAcesso(): Promise<void> {
    const pedido = this.acessoPedido();
    if (!pedido || this.mudandoAcesso()) {
      return;
    }
    this.mudandoAcesso.set(true);
    this.erroAcesso.set(null);
    try {
      const motivo = this.motivoAcesso().trim();
      const atualizado = await firstValueFrom(
        pedido === 'desligar'
          ? this.api.desligarAcesso(this.numero(), motivo || undefined)
          : this.api.religarAcesso(this.numero()),
      );
      this.associado.set(atualizado);
      this.historico.set(await firstValueFrom(this.api.historicoDeStatus(this.numero())));
      this.acessoPedido.set(null);
      this.aviso.set(
        pedido === 'desligar'
          ? 'Acesso desligado. O associado está suspenso.'
          : 'Acesso religado. Para a banca voltar à vitrine, reative o associado.',
      );
    } catch (e) {
      this.erroAcesso.set(paraErroApi(e).mensagem);
    } finally {
      this.mudandoAcesso.set(false);
    }
  }

  protected async vincular(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.vinculando()) {
      return;
    }
    this.aviso.set(null);
    this.erroBoxes.set(null);
    const boxId = Number(this.boxEscolhido());
    if (!boxId) {
      this.erroVinculo.set('Escolha o box.');
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.erroVinculo.set(null);
    this.vinculando.set(true);
    try {
      const box = await firstValueFrom(this.api.vincularBox(boxId, this.numero()));
      this.boxEscolhido.set('');
      await this.recarregarBoxes();
      this.aviso.set(`Box ${box.numero} vinculado.`);
    } catch (e) {
      // 409 BOX_JA_VINCULADO traz a orientação de desvincular antes. Vai para a seção, porque a
      // lista de livres é recarregada e o campo pode sumir se não sobrar box livre.
      this.erroBoxes.set(paraErroApi(e).mensagem);
      await this.recarregarBoxes();
    } finally {
      this.vinculando.set(false);
    }
  }

  protected async desvincular(box: BoxDoAssociado): Promise<void> {
    if (this.desvinculando()) {
      return;
    }
    this.desvinculando.set(true);
    this.erroDesvincular.set(null);
    try {
      await firstValueFrom(this.api.desvincularBox(box.id));
      this.desvincularSelecionado.set(null);
      await this.recarregarBoxes();
      this.aviso.set(`Box ${box.numero} desvinculado.`);
    } catch (e) {
      this.erroDesvincular.set(paraErroApi(e).mensagem);
    } finally {
      this.desvinculando.set(false);
    }
  }

  private async recarregarBoxes(): Promise<void> {
    try {
      const [associado, livres] = await Promise.all([
        firstValueFrom(this.api.associado(this.numero())),
        firstValueFrom(this.api.boxes(true)),
      ]);
      this.associado.set(associado);
      this.livres.set(livres);
    } catch (e) {
      this.erroBoxes.set(paraErroApi(e).mensagem);
    }
  }

  private mostrar(associado: AssociadoDetalhe): void {
    this.associado.set(associado);
    this.nome.set(associado.nome);
    this.telefone.set(formatarTelefoneGuardado(associado.telefone));
  }
}
