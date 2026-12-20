import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, Categoria, DadosDoProduto, MeuProduto } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_PRODUTOS } from '../../../core/offline/armazenamento-local';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoFoto } from '../../../shared/ui/campo-foto';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { UNIDADES, Unidade } from '../../../shared/util/unidade';
import { SEM_CONEXAO_PARA_SALVAR } from '../banca/minha-banca';

/** T-F6: cadastrar (`/produtos/novo`) ou editar (`/produtos/:id`) um produto (US-27). Salvar exige internet. */
@Component({
  selector: 'app-produto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, CampoFoto, DialogoConfirmacao, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <h1>{{ id() ? 'Editar produto' : 'Novo produto' }}</h1>
      @if (pronto()) {
        @if (produtoId()) {
          <app-campo-foto
            rotulo="Foto do produto"
            [fotoId]="fotoId()"
            [carregar]="carregarFoto"
            [enviar]="enviarFoto"
            [apagar]="apagarFoto"
            (trocou)="fotoId.set($event)"
          />
        } @else {
          <p class="apoio">Salve o produto para colocar a foto.</p>
        }
        <form (submit)="salvar($event)" novalidate>
          <app-campo rotulo="Nome do produto" [(valor)]="nome" [maximo]="60" [erro]="erros()['nome'] ?? null" />
          <div class="campo">
            <label for="categoria">Categoria</label>
            <select
              id="categoria"
              class="controle"
              [value]="categoriaId()"
              [attr.aria-invalid]="erros()['categoriaId'] ? 'true' : null"
              [attr.aria-describedby]="erros()['categoriaId'] ? 'categoria-erro' : null"
              (change)="categoriaId.set($any($event.target).value)"
            >
              <option value="">Escolha uma categoria</option>
              @for (c of categorias(); track c.id) {
                <option [value]="c.id" [selected]="'' + c.id === categoriaId()">{{ c.nome }}</option>
              }
            </select>
            @if (erros()['categoriaId']; as mensagem) {
              <p class="erro" id="categoria-erro" role="alert">{{ mensagem }}</p>
            }
          </div>
          <app-campo
            rotulo="Descrição curta (opcional)"
            [(valor)]="descricaoCurta"
            [linhas]="2"
            [maximo]="140"
            [erro]="erros()['descricaoCurta'] ?? null"
          />
          <app-campo
            rotulo="Preço em número (opcional)"
            [(valor)]="preco"
            modoDeEntrada="decimal"
            [maximo]="10"
            dica="Com ele, o sistema soma a reserva do cliente. Ex.: 8,50"
            [erro]="erros()['preco'] ?? null"
          />
          <div class="campo">
            <label for="unidade">Unidade do preço</label>
            <select
              id="unidade"
              class="controle"
              [value]="unidade()"
              [attr.aria-invalid]="erros()['unidade'] ? 'true' : null"
              [attr.aria-describedby]="erros()['unidade'] ? 'unidade-erro' : 'unidade-dica'"
              (change)="unidade.set($any($event.target).value)"
            >
              <option value="">Escolha a unidade</option>
              @for (u of unidades; track u.valor) {
                <option [value]="u.valor" [selected]="u.valor === unidade()">{{ u.rotulo }}</option>
              }
            </select>
            @if (erros()['unidade']; as mensagem) {
              <p class="erro" id="unidade-erro" role="alert">{{ mensagem }}</p>
            } @else {
              <p class="apoio" id="unidade-dica">O cliente pede nesta unidade. Quilo e litro aceitam 1,5.</p>
            }
          </div>
          <app-campo
            rotulo="Texto do preço (opcional)"
            [(valor)]="precoInfo"
            [maximo]="40"
            dica="Aparece ao lado do preço. Ex.: 3 por R$ 10,00"
            [erro]="erros()['precoInfo'] ?? null"
          />
          @if (erro(); as mensagem) {
            <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
          }
          <div class="tela__acoes">
            <button appBotao variante="principal" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">Salvar</button>
            @if (id()) {
              <button appBotao variante="perigo" type="button" (click)="confirmando.set(true)">Remover produto</button>
            }
            <a appBotao variante="secundario" routerLink="/produtos">Voltar</a>
          </div>
        </form>
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <a appBotao variante="secundario" routerLink="/produtos">Voltar</a>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
    @if (confirmando()) {
      <app-dialogo-confirmacao
        titulo="Remover produto?"
        [texto]="'O produto ' + nome() + ' sai da sua lista e da vitrine.'"
        rotuloConfirmar="Remover"
        textoCarregando="Removendo..."
        variante="perigo"
        [erro]="erroRemover()"
        [carregando]="removendo()"
        (confirmada)="remover()"
        (cancelar)="confirmando.set(false)"
      />
    }
  `,
  styles: `
    form {
      display: grid;
      gap: var(--feira-espaco-4);
      flex: 1;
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
  `,
})
export class Produto {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Parâmetro da rota (`withComponentInputBinding`). Ausente em `/produtos/novo`. */
  readonly id = input<string>();

  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly pronto = signal(false);
  protected readonly nome = signal('');
  protected readonly categoriaId = signal('');
  protected readonly descricaoCurta = signal('');
  protected readonly precoInfo = signal('');
  /** Etapa 2 do Pix da banca: preço em número e unidade, para a reserva ser somada. */
  protected readonly preco = signal('');
  protected readonly unidade = signal<Unidade | ''>('');
  protected readonly unidades = UNIDADES;
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly salvando = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly removendo = signal(false);
  protected readonly erroRemover = signal<string | null>(null);
  /** Foto do produto (F2-S3): só para produto já salvo (C-5). */
  protected readonly fotoId = signal<string | null>(null);
  protected readonly produtoId = computed(() => Number(this.id()) || null);
  protected readonly carregarFoto = () => this.api.fotoDoProduto(this.produtoId()!);
  protected readonly enviarFoto = (foto: Blob) => this.api.enviarFotoDoProduto(this.produtoId()!, foto);
  protected readonly apagarFoto = () => this.api.removerFotoDoProduto(this.produtoId()!);

  constructor() {
    queueMicrotask(() => void this.carregar());
  }

  private async carregar(): Promise<void> {
    try {
      this.categorias.set((await firstValueFrom(this.api.categorias())).dados);
      const id = Number(this.id());
      if (id) {
        const produto = await this.buscar(id);
        if (!produto) {
          this.erro.set('Produto não encontrado.');
          return;
        }
        this.nome.set(produto.nome);
        this.categoriaId.set(String(produto.categoriaId));
        this.descricaoCurta.set(produto.descricaoCurta ?? '');
        this.precoInfo.set(produto.precoInfo ?? '');
        this.preco.set(produto.preco != null ? valorParaCampo(produto.preco) : '');
        this.unidade.set(produto.unidade ?? '');
        this.fotoId.set(produto.fotoId ?? null);
      }
      this.pronto.set(true);
    } catch (e) {
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.semConexao ? 'Sem conexão. Tente novamente.' : erro.mensagem);
    }
  }

  /** Da API; sem rede, da lista guardada no aparelho. */
  private async buscar(id: number): Promise<MeuProduto | undefined> {
    try {
      return (await firstValueFrom(this.api.meusProdutos())).find((p) => p.id === id);
    } catch (e) {
      if (!paraErroApi(e).semConexao) {
        throw e;
      }
      const guardado = await this.armazenamento.lerDado<MeuProduto[]>(CHAVE_PRODUTOS);
      if (!guardado || guardado.associadoId !== this.sessoes.associadoId()) {
        throw e;
      }
      return guardado.valor.find((p) => p.id === id);
    }
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.erro.set(null);
    this.semConexao.set(false);
    const erros: Record<string, string> = {};
    if (!this.nome().trim()) {
      erros['nome'] = 'Informe o nome do produto.';
    }
    if (!this.categoriaId()) {
      erros['categoriaId'] = 'Escolha uma categoria da lista.';
    }
    const textoDoPreco = this.preco().trim();
    const preco = textoDoPreco ? lerDinheiro(textoDoPreco) : null;
    if (textoDoPreco && (preco === null || preco <= 0)) {
      erros['preco'] = 'Use só o número, com até 2 casas. Ex.: 8,50';
    } else if (preco !== null && !this.unidade()) {
      erros['unidade'] = 'Escolha a unidade do preço.';
    }
    this.erros.set(erros);
    if (Object.keys(erros).length) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    const dados: DadosDoProduto = {
      nome: this.nome().trim(),
      categoriaId: Number(this.categoriaId()),
      descricaoCurta: this.descricaoCurta(),
      precoInfo: this.precoInfo(),
    };
    if (preco !== null && this.unidade()) {
      dados.preco = preco;
      dados.unidade = this.unidade() as Unidade;
    }
    this.salvando.set(true);
    try {
      const id = Number(this.id());
      await firstValueFrom(id ? this.api.editarProduto(id, dados) : this.api.cadastrarProduto(dados));
      void this.router.navigateByUrl('/produtos');
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        this.semConexao.set(true);
        this.erro.set(SEM_CONEXAO_PARA_SALVAR);
      } else if (erro.codigo === 'PRODUTO_JA_CADASTRADO') {
        this.erros.set({ nome: erro.mensagem });
        focarPrimeiroErro(this.host.nativeElement);
      } else if (erro.campos) {
        this.erros.set(erro.campos);
        focarPrimeiroErro(this.host.nativeElement);
      } else {
        this.erro.set(erro.mensagem);
      }
    } finally {
      this.salvando.set(false);
    }
  }

  protected async remover(): Promise<void> {
    this.removendo.set(true);
    this.erroRemover.set(null);
    try {
      await firstValueFrom(this.api.removerProduto(Number(this.id())));
      this.confirmando.set(false);
      void this.router.navigateByUrl('/produtos');
    } catch (e) {
      const erro = paraErroApi(e);
      this.erroRemover.set(erro.semConexao ? SEM_CONEXAO_PARA_SALVAR : erro.mensagem);
    } finally {
      this.removendo.set(false);
    }
  }
}
