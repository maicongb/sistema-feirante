import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, CategoriaAdmin } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { EstadoVazio } from '../../../shared/ui/estado-vazio';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';

const SEM_CONEXAO_PARA_SALVAR = 'Sem conexão. Para salvar é preciso internet.';

/**
 * T-A7 (S3): categorias de produto (US-29), na ordem da vitrine, com o número de produtos ativos.
 * Remover desativa; criar de novo com o mesmo nome reativa (P-6).
 */
@Component({
  selector: 'app-categorias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, DialogoConfirmacao, EstadoVazio, FaixaAviso],
  template: `
    <main class="tela tela--larga">
      <h1>Categorias</h1>
      <p class="apoio">As categorias aparecem nesta ordem no cadastro de produto e nos filtros da vitrine.</p>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      }

      <section aria-labelledby="sec-nova">
        <h2 id="sec-nova">Nova categoria</h2>
        <form (submit)="criar($event)" novalidate>
          <app-campo rotulo="Nome da nova categoria" [(valor)]="nome" [erro]="erroNome()" [maximo]="40" autocompletar="off" />
          <button appBotao variante="secundario" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Adicionar categoria
          </button>
        </form>
      </section>

      @if (carregado() && ativas().length === 0) {
        <app-estado-vazio texto="Nenhuma categoria cadastrada" />
      } @else {
        <ul class="lista">
          @for (c of ativas(); track c.id) {
            <li>
              @if (editando()?.id === c.id) {
                <form class="edicao" (submit)="renomear($event, c)" novalidate>
                  <app-campo rotulo="Novo nome da categoria" [(valor)]="nomeEdicao" [erro]="erroEdicao()" [maximo]="40" autocompletar="off" />
                  <div class="botoes">
                    <button appBotao variante="secundario" type="submit">Salvar nome</button>
                    <button appBotao variante="secundario" type="button" (click)="editando.set(null)">Cancelar</button>
                  </div>
                </form>
              } @else {
                <span><strong>{{ c.nome }}</strong>&ngsp;<span class="apoio">{{ uso(c) }}</span></span>
                <div class="botoes">
                  <button appBotao variante="secundario" type="button" (click)="editar(c)">
                    Renomear <span class="oculto">categoria {{ c.nome }}</span>
                  </button>
                  <button appBotao variante="secundario" type="button" (click)="pedirRemocao(c)">
                    Remover <span class="oculto">categoria {{ c.nome }}</span>
                  </button>
                </div>
              }
            </li>
          }
        </ul>
      }
    </main>

    @if (removendo(); as c) {
      <app-dialogo-confirmacao
        [titulo]="'Remover a categoria ' + c.nome + '?'"
        texto="Ela sai do cadastro de produto e dos filtros da vitrine."
        rotuloConfirmar="Remover categoria"
        textoCarregando="Removendo..."
        variante="perigo"
        [erro]="erroRemover()"
        [carregando]="salvando()"
        (confirmada)="remover(c)"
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
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .edicao {
      width: 100%;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class Categorias implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly categorias = signal<CategoriaAdmin[]>([]);
  protected readonly ativas = computed(() => this.categorias().filter((c) => c.ativa));
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly nome = signal('');
  protected readonly erroNome = signal<string | null>(null);
  protected readonly editando = signal<CategoriaAdmin | null>(null);
  protected readonly nomeEdicao = signal('');
  protected readonly erroEdicao = signal<string | null>(null);
  protected readonly removendo = signal<CategoriaAdmin | null>(null);
  protected readonly erroRemover = signal<string | null>(null);

  ngOnInit(): void {
    void this.carregar();
  }

  protected uso(c: CategoriaAdmin): string {
    return c.produtosAtivos === 1 ? '1 produto' : `${c.produtosAtivos} produtos`;
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.categorias.set(await firstValueFrom(this.api.categoriasAdmin()));
      this.carregado.set(true);
    } catch (e) {
      this.erro.set(paraErroApi(e).mensagem);
    }
  }

  protected async criar(evento: Event): Promise<void> {
    evento.preventDefault();
    const nome = this.nome().trim();
    this.erroNome.set(nome ? null : 'Informe o nome da categoria.');
    if (!nome) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.criarCategoria(nome));
      this.nome.set('');
      return `Categoria ${nome} adicionada.`;
    }, (mensagem) => this.erroNome.set(mensagem));
  }

  protected editar(c: CategoriaAdmin): void {
    this.aviso.set(null);
    this.erroEdicao.set(null);
    this.nomeEdicao.set(c.nome);
    this.editando.set(c);
  }

  protected async renomear(evento: Event, c: CategoriaAdmin): Promise<void> {
    evento.preventDefault();
    const nome = this.nomeEdicao().trim();
    this.erroEdicao.set(nome ? null : 'Informe o nome da categoria.');
    if (!nome) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    await this.executar(async () => {
      await firstValueFrom(this.api.renomearCategoria(c.id, nome));
      this.editando.set(null);
      return 'Categoria renomeada.';
    }, (mensagem) => this.erroEdicao.set(mensagem));
  }

  protected pedirRemocao(c: CategoriaAdmin): void {
    this.aviso.set(null);
    this.erroRemover.set(null);
    this.removendo.set(c);
  }

  protected async remover(c: CategoriaAdmin): Promise<void> {
    this.erroRemover.set(null);
    await this.executar(async () => {
      await firstValueFrom(this.api.removerCategoria(c.id));
      this.removendo.set(null);
      return `Categoria ${c.nome} removida.`;
    }, (mensagem) => this.erroRemover.set(mensagem));
  }

  /** Executa, recarrega a lista e mostra o aviso; o erro vai para perto de quem o causou. */
  private async executar(acao: () => Promise<string>, aoFalhar: (mensagem: string) => void): Promise<void> {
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
      aoFalhar(erro.semConexao ? SEM_CONEXAO_PARA_SALVAR : erro.mensagem);
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.salvando.set(false);
    }
  }
}
