import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, LugarDaFeira, MudancaDeData, TipoMudanca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { formatarData, hojeIso, nomeDoDia } from '../../../shared/util/data';
import { formatarDinheiro, lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { linkDoMapa } from '../../../shared/util/mapa';

const SEM_CONEXAO_PARA_SALVAR = 'Sem conexão. Para salvar é preciso internet.';

/**
 * FI-S1 (feira itinerante): os lugares onde a feira acontece e as mudanças por data. O lugar de costume de cada
 * dia é escolhido em "Dias de feira"; aqui a Diretoria cadastra os lugares e cancela ou muda de lugar uma data.
 */
@Component({
  selector: 'app-lugares',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, DialogoConfirmacao, EstadoVazio, FaixaAviso],
  template: `
    <main class="tela tela--larga">
      <h1>Lugares e mudanças</h1>
      <p class="apoio">
        Cadastre os lugares onde a feira acontece. O lugar de cada dia da semana é escolhido em Dias de feira.
        Quando uma data for cancelada ou mudar de lugar, marque aqui: a vitrine avisa.
      </p>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      }

      <section aria-labelledby="sec-lugares">
        <h2 id="sec-lugares">Lugares</h2>
        @if (carregado() && lugares().length === 0) {
          <app-estado-vazio texto="Nenhum lugar cadastrado" />
        } @else {
          <ul class="lista">
            @for (l of lugares(); track l.id) {
              <li>
                @if (editando()?.id === l.id) {
                  <form class="edicao" (submit)="salvarEdicao($event, l)" novalidate>
                    <app-campo rotulo="Nome do lugar" [(valor)]="nomeEdicao" [erro]="erroEdicao()" [maximo]="80" autocompletar="off" />
                    <app-campo
                      rotulo="Endereço (opcional)"
                      [(valor)]="enderecoEdicao"
                      [maximo]="200"
                      autocompletar="off"
                      dica="Com o endereço, a vitrine mostra o botão Ver no mapa."
                    />
                    <app-campo
                      rotulo="Valor por feira neste lugar (R$, opcional)"
                      [(valor)]="valorEdicao"
                      [erro]="erroValorEdicao()"
                      [maximo]="12"
                      modoDeEntrada="decimal"
                      autocompletar="off"
                      dica="Só vale na regra Por dia e por lugar. Vazio usa o valor por feira geral."
                    />
                    <div class="botoes">
                      <button appBotao variante="secundario" type="submit">Salvar lugar</button>
                      <button appBotao variante="secundario" type="button" (click)="editando.set(null)">Cancelar</button>
                    </div>
                  </form>
                } @else {
                  <span class="dados">
                    <strong>{{ l.nome }}</strong>
                    @if (!l.ativo) {
                      <span class="apoio">(desativado)</span>
                    }
                    @if (l.endereco; as endereco) {
                      <span class="apoio">{{ endereco }}</span>
                      <a [href]="mapa(endereco)" target="_blank" rel="noopener">Ver no mapa <span class="oculto">{{ l.nome }}</span></a>
                    }
                    @if (l.valorPorFeira != null) {
                      <span class="apoio">Valor por feira: {{ dinheiro(l.valorPorFeira) }}</span>
                    }
                  </span>
                  <div class="botoes">
                    <button appBotao variante="secundario" type="button" (click)="editar(l)">
                      Editar <span class="oculto">lugar {{ l.nome }}</span>
                    </button>
                    <button appBotao variante="secundario" type="button" (click)="alternarAtivo(l)">
                      {{ l.ativo ? 'Desativar' : 'Reativar' }} <span class="oculto">lugar {{ l.nome }}</span>
                    </button>
                  </div>
                  @if (erroLugar()?.id === l.id) {
                    <p class="erro" role="alert">{{ erroLugar()!.mensagem }}</p>
                  }
                }
              </li>
            }
          </ul>
        }
        <h3>Novo lugar</h3>
        <form (submit)="criar($event)" novalidate>
          <app-campo rotulo="Nome do novo lugar" [(valor)]="nome" [erro]="erroNome()" [maximo]="80" autocompletar="off" />
          <app-campo
            rotulo="Endereço do novo lugar (opcional)"
            [(valor)]="endereco"
            [maximo]="200"
            autocompletar="off"
            dica="Exemplo: Estacionamento do estádio, Eixo Monumental, Brasília - DF"
          />
          <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Adicionar lugar
          </button>
        </form>
      </section>

      <section aria-labelledby="sec-mudancas">
        <h2 id="sec-mudancas">Mudanças por data</h2>
        <p class="apoio">Feira cancelada não gera cobrança dessa data. As mudanças dos próximos 60 dias aparecem na vitrine.</p>
        @if (carregado() && mudancas().length === 0) {
          <app-estado-vazio texto="Nenhuma mudança marcada" />
        } @else {
          <ul class="lista">
            @for (m of mudancas(); track m.id) {
              <li>
                <span class="dados">
                  <strong>{{ descreverData(m) }}</strong>
                  <span>{{ m.tipo === 'CANCELADA' ? 'Feira cancelada' : 'Em outro lugar: ' + m.localNome }}</span>
                  @if (m.motivo; as motivo) {
                    <span class="apoio">{{ motivo }}</span>
                  }
                </span>
                <button appBotao variante="secundario" type="button" (click)="pedirRemocao(m)">
                  Apagar <span class="oculto">mudança de {{ descreverData(m) }}</span>
                </button>
              </li>
            }
          </ul>
        }
        <h3>Nova mudança</h3>
        <form (submit)="criarMudanca($event)" novalidate>
          <app-campo rotulo="Data" tipo="date" [(valor)]="data" [erro]="erroData()" />
          <fieldset class="tipo">
            <legend>O que muda nesta data?</legend>
            <label>
              <input type="radio" name="tipo" value="CANCELADA" [checked]="tipo() === 'CANCELADA'" (change)="tipo.set('CANCELADA')" />
              Feira cancelada
            </label>
            <label>
              <input type="radio" name="tipo" value="OUTRO_LOCAL" [checked]="tipo() === 'OUTRO_LOCAL'" (change)="tipo.set('OUTRO_LOCAL')" />
              Feira em outro lugar
            </label>
          </fieldset>
          @if (tipo() === 'OUTRO_LOCAL') {
            <div class="campo-lugar">
              <label for="lugar-da-mudanca">Lugar desta data</label>
              <select
                id="lugar-da-mudanca"
                class="controle"
                [attr.aria-invalid]="erroLugarMudanca() ? 'true' : null"
                [attr.aria-describedby]="erroLugarMudanca() ? 'erro-lugar-da-mudanca' : null"
                (change)="lugarDaMudanca.set($any($event.target).value)"
              >
                <option value="" [selected]="!lugarDaMudanca()">Escolha o lugar</option>
                @for (l of ativos(); track l.id) {
                  <option [value]="l.id" [selected]="lugarDaMudanca() === '' + l.id">{{ l.nome }}</option>
                }
              </select>
              @if (erroLugarMudanca(); as mensagem) {
                <p class="erro" id="erro-lugar-da-mudanca" role="alert">{{ mensagem }}</p>
              }
            </div>
          }
          <app-campo rotulo="Motivo (opcional, só a Diretoria vê)" [(valor)]="motivo" [maximo]="120" autocompletar="off" />
          @if (erroMudanca(); as mensagem) {
            <p class="erro" role="alert">{{ mensagem }}</p>
          }
          <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Marcar mudança
          </button>
        </form>
      </section>
    </main>

    @if (removendo(); as m) {
      <app-dialogo-confirmacao
        [titulo]="'Apagar a mudança de ' + descreverData(m) + '?'"
        texto="A data volta a ter feira no lugar de costume."
        rotuloConfirmar="Apagar mudança"
        textoCarregando="Apagando..."
        variante="perigo"
        [erro]="erroRemover()"
        [carregando]="salvando()"
        (confirmada)="remover(m)"
        (cancelar)="removendo.set(null)"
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
    form {
      display: grid;
      gap: var(--feira-espaco-3);
      max-width: 480px;
    }
    h3 {
      margin: 0;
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
    .dados {
      display: grid;
      gap: var(--feira-espaco-1);
      min-width: 0;
    }
    .dados a {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
    }
    .edicao {
      width: 100%;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
    .tipo {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: 0;
      border: none;
    }
    .tipo legend {
      margin-bottom: var(--feira-espaco-2);
      font-weight: 600;
    }
    .tipo label {
      display: flex;
      gap: var(--feira-espaco-2);
      align-items: center;
      min-height: 48px;
    }
    .tipo input {
      transform: scale(1.4);
      accent-color: var(--feira-primaria);
    }
    .campo-lugar {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .erro {
      width: 100%;
      margin: 0;
      color: var(--feira-erro);
      font-size: var(--feira-fonte-apoio);
      font-weight: 600;
    }
  `,
})
export class Lugares implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly lugares = signal<LugarDaFeira[]>([]);
  protected readonly ativos = computed(() => this.lugares().filter((l) => l.ativo));
  protected readonly mudancas = signal<MudancaDeData[]>([]);
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);

  protected readonly nome = signal('');
  protected readonly endereco = signal('');
  protected readonly erroNome = signal<string | null>(null);
  protected readonly editando = signal<LugarDaFeira | null>(null);
  protected readonly nomeEdicao = signal('');
  protected readonly enderecoEdicao = signal('');
  protected readonly valorEdicao = signal('');
  protected readonly erroValorEdicao = signal<string | null>(null);
  protected readonly erroEdicao = signal<string | null>(null);
  protected readonly erroLugar = signal<{ id: number; mensagem: string } | null>(null);

  protected readonly data = signal('');
  protected readonly tipo = signal<TipoMudanca>('CANCELADA');
  protected readonly lugarDaMudanca = signal('');
  protected readonly motivo = signal('');
  protected readonly erroData = signal<string | null>(null);
  protected readonly erroLugarMudanca = signal<string | null>(null);
  protected readonly erroMudanca = signal<string | null>(null);
  protected readonly removendo = signal<MudancaDeData | null>(null);
  protected readonly erroRemover = signal<string | null>(null);

  ngOnInit(): void {
    void this.carregar();
  }

  protected mapa(endereco: string): string {
    return linkDoMapa(endereco);
  }

  protected dinheiro(valor: number): string {
    return formatarDinheiro(valor);
  }

  protected descreverData(m: MudancaDeData): string {
    return `${nomeDoDia(m.diaSemana)}, ${formatarData(m.data)}`;
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      const [lugares, mudancas] = await Promise.all([
        firstValueFrom(this.api.lugares()),
        firstValueFrom(this.api.mudancasDeData()),
      ]);
      this.lugares.set(lugares);
      this.mudancas.set(mudancas);
      this.carregado.set(true);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    }
  }

  protected async criar(evento: Event): Promise<void> {
    evento.preventDefault();
    const nome = this.nome().trim();
    this.erroNome.set(nome ? null : 'Informe o nome do lugar.');
    if (!nome) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.criarLugar(nome, this.endereco().trim()));
      this.nome.set('');
      this.endereco.set('');
      return `Lugar ${nome} adicionado.`;
    }, (mensagem) => this.erroNome.set(mensagem));
  }

  protected editar(l: LugarDaFeira): void {
    this.aviso.set(null);
    this.erroEdicao.set(null);
    this.erroLugar.set(null);
    this.nomeEdicao.set(l.nome);
    this.enderecoEdicao.set(l.endereco ?? '');
    this.valorEdicao.set(l.valorPorFeira != null ? valorParaCampo(l.valorPorFeira) : '');
    this.erroValorEdicao.set(null);
    this.editando.set(l);
  }

  protected async salvarEdicao(evento: Event, l: LugarDaFeira): Promise<void> {
    evento.preventDefault();
    const nome = this.nomeEdicao().trim();
    this.erroEdicao.set(nome ? null : 'Informe o nome do lugar.');
    const textoValor = this.valorEdicao().trim();
    const valor = textoValor ? lerDinheiro(textoValor) : null;
    this.erroValorEdicao.set(
      textoValor && (valor === null || valor <= 0) ? 'Informe um valor maior que zero, como 32,50, ou deixe vazio.' : null,
    );
    if (!nome || this.erroValorEdicao()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.editarLugar(l.id, nome, this.enderecoEdicao().trim(), l.ativo));
      if (valor !== (l.valorPorFeira ?? null)) {
        await firstValueFrom(this.api.definirValorPorFeiraDoLugar(l.id, valor));
      }
      this.editando.set(null);
      return 'Lugar salvo.';
    }, (mensagem, campos) => {
      if (campos?.['valorPorFeira']) {
        this.erroValorEdicao.set(campos['valorPorFeira']);
      } else {
        this.erroEdicao.set(mensagem);
      }
    });
  }

  protected async alternarAtivo(l: LugarDaFeira): Promise<void> {
    this.erroLugar.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.editarLugar(l.id, l.nome, l.endereco ?? '', !l.ativo));
      return l.ativo ? `Lugar ${l.nome} desativado.` : `Lugar ${l.nome} reativado.`;
    }, (mensagem) => this.erroLugar.set({ id: l.id, mensagem }));
  }

  protected async criarMudanca(evento: Event): Promise<void> {
    evento.preventDefault();
    const data = this.data();
    const tipo = this.tipo();
    const lugar = this.lugarDaMudanca();
    this.erroMudanca.set(null);
    this.erroData.set(!data ? 'Informe a data.' : data < hojeIso() ? 'Escolha hoje ou uma data futura.' : null);
    this.erroLugarMudanca.set(tipo === 'OUTRO_LOCAL' && !lugar ? 'Escolha o lugar desta data.' : null);
    if (this.erroData() || this.erroLugarMudanca()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    const motivo = this.motivo().trim();
    await this.executar(async () => {
      await firstValueFrom(
        this.api.criarMudancaDeData({
          data,
          tipo,
          ...(tipo === 'OUTRO_LOCAL' ? { localId: Number(lugar) } : {}),
          ...(motivo ? { motivo } : {}),
        }),
      );
      this.data.set('');
      this.motivo.set('');
      this.lugarDaMudanca.set('');
      if (tipo !== 'CANCELADA') {
        return `Feira de ${formatarData(data)} marcada em outro lugar.`;
      }
      const reservas = await this.reservasAfetadas(data);
      return `Feira de ${formatarData(data)} marcada como cancelada.${reservas}${await this.mensalidadesAfetadas(data)}`;
    }, (mensagem, campos) => {
      if (campos?.['data']) {
        this.erroData.set(campos['data']);
      } else if (campos?.['localId']) {
        this.erroLugarMudanca.set(campos['localId']);
      } else {
        this.erroMudanca.set(mensagem);
      }
    });
  }

  /**
   * FI-S4 (DI-2): quantas reservas a data cancelada já tinha. Nada muda nelas sozinho: o feirante vê o aviso na
   * reserva e o cliente vê no acompanhamento. Se a contagem falhar, a mensagem sai sem ela.
   */
  private async reservasAfetadas(data: string): Promise<string> {
    try {
      const c = await firstValueFrom(this.api.reservasDaData(data));
      const total = c.pendentes + c.confirmadas;
      if (total === 0) {
        return '';
      }
      const quantas = total === 1 ? '1 reserva' : `${total} reservas`;
      return ` Esta data tinha ${quantas}: o feirante e o cliente veem o aviso de feira cancelada.`;
    } catch {
      return '';
    }
  }

  /**
   * FI-S5 (DI-3): na cobrança por dia, a data cancelada sai da conta do mês. Se o mês já tem mensalidades geradas,
   * a Diretoria decide: as em aberto podem ser canceladas e geradas de novo; as pagas são acertadas com o feirante.
   * Nada muda sozinho. Na regra mensal por box, ou se a consulta falhar, a mensagem sai sem esta parte.
   */
  private async mensalidadesAfetadas(data: string): Promise<string> {
    try {
      const config = await firstValueFrom(this.api.configuracaoCobranca());
      if (config.regraCobranca !== 'POR_DIA' && config.regraCobranca !== 'POR_DIA_E_LOCAL') {
        return '';
      }
      const m = await firstValueFrom(this.api.mensalidadesDaCompetencia(data.slice(0, 7)));
      const partes: string[] = [];
      if (m.emAberto > 0) {
        const quantas = m.emAberto === 1 ? '1 mensalidade em aberto' : `${m.emAberto} mensalidades em aberto`;
        partes.push(`${quantas}, que você pode cancelar e gerar de novo em Cobranças`);
      }
      if (m.pagas.length > 0) {
        const nomes = m.pagas.map((p) => p.associadoNome ?? 'associado').join(', ');
        const quantas = m.pagas.length === 1 ? '1 já paga' : `${m.pagas.length} já pagas`;
        partes.push(`${quantas} (${nomes}), para acertar com o feirante`);
      }
      if (partes.length === 0) {
        return '';
      }
      return ` Este mês já tem cobrança gerada: ${partes.join('; ')}.`;
    } catch {
      return '';
    }
  }

  protected pedirRemocao(m: MudancaDeData): void {
    this.aviso.set(null);
    this.erroRemover.set(null);
    this.removendo.set(m);
  }

  protected async remover(m: MudancaDeData): Promise<void> {
    this.erroRemover.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.removerMudancaDeData(m.id));
      this.removendo.set(null);
      return `Mudança de ${formatarData(m.data)} apagada.`;
    }, (mensagem) => this.erroRemover.set(mensagem));
  }

  /** Executa, recarrega as listas e mostra o aviso; o erro vai para perto de quem o causou. */
  private async executar(
    acao: () => Promise<string>,
    aoFalhar: (mensagem: string, campos?: Record<string, string>) => void,
  ): Promise<void> {
    if (this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.aviso.set(null);
    try {
      const texto = await acao();
      await this.carregar();
      this.aviso.set(texto);
    } catch (e) {
      const erro = paraErroApi(e);
      aoFalhar(erro.semConexao ? SEM_CONEXAO_PARA_SALVAR : erro.mensagem, erro.campos);
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvando.set(false);
    }
  }
}
