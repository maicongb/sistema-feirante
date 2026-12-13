import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, ContaDaDiretoria } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { FluxoContas } from './fluxo-contas';
import { SeloConta } from './selo-conta';

/**
 * T-A12: contas da Diretoria (F2-S1, US-41). Criar, desativar, reativar e redefinir senha.
 * "Desativar" não aparece na própria conta (Q-3) nem na última ativa; a regra fica escrita na tela.
 */
@Component({
  selector: 'app-contas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, DialogoConfirmacao, FaixaAviso, Icone, RouterLink, SeloConta],
  template: `
    <main class="tela tela--larga">
      <header class="topo">
        <h1>Contas da Diretoria</h1>
        <a appBotao variante="principal" routerLink="/diretoria/contas/nova"><app-icone nome="mais" /> Nova conta</a>
      </header>
      <p class="apoio">
        Uma conta por pessoa. Tenha pelo menos duas contas ativas. Ninguém desativa a própria conta, e a última conta
        ativa não pode ser desativada.
      </p>
      @if (fluxo.aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      }

      @if (carregado()) {
        <ul class="lista">
          @for (c of contas(); track c.id) {
            <li>
              <div class="dados">
                <strong>{{ c.nome }}</strong>
                <span class="apoio email">{{ c.email }}</span>
                <span class="selos">
                  <app-selo-conta [tipo]="c.ativa ? 'ativa' : 'desativada'" />
                  @if (c.ativa && c.deveTrocarSenha) {
                    <app-selo-conta tipo="troca" />
                  }
                  @if (c.voce) {
                    <app-selo-conta tipo="voce" />
                  }
                </span>
              </div>
              <div class="botoes">
                @if (!c.ativa) {
                  <button appBotao variante="secundario" type="button" [carregando]="reativando() === c.id" textoCarregando="Reativando..." (click)="reativar(c)">
                    Reativar <span class="oculto">a conta de {{ c.nome }}</span>
                  </button>
                } @else if (podeDesativar(c)) {
                  <button appBotao variante="secundario" type="button" (click)="pedirDesativacao(c)">
                    Desativar <span class="oculto">a conta de {{ c.nome }}</span>
                  </button>
                }
                @if (!c.voce) {
                  <button appBotao variante="secundario" type="button" (click)="pedirRedefinicao(c)">
                    Redefinir senha <span class="oculto">de {{ c.nome }}</span>
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      } @else if (!erro()) {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>

    @if (desativando(); as c) {
      <app-dialogo-confirmacao
        [titulo]="'Desativar a conta de ' + c.nome + '?'"
        [texto]="c.nome + ' perde o acesso agora, inclusive se estiver usando o sistema. Você pode reativar depois.'"
        rotuloConfirmar="Desativar conta"
        textoCarregando="Desativando..."
        variante="perigo"
        [erro]="erroDialogo()"
        [carregando]="salvando()"
        (confirmada)="desativar(c)"
        (cancelar)="fecharDialogo()"
      />
    }
    @if (redefinindo(); as c) {
      <app-dialogo-confirmacao
        [titulo]="'Redefinir a senha de ' + c.nome + '?'"
        texto="A senha atual deixa de valer agora e a pessoa sai do sistema. O sistema gera uma senha nova, que você passa pessoalmente. No próximo acesso, a pessoa troca a senha."
        rotuloConfirmar="Redefinir senha"
        textoCarregando="Redefinindo..."
        variante="perigo"
        [erro]="erroDialogo()"
        [carregando]="salvando()"
        (confirmada)="redefinir(c)"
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
      gap: var(--feira-espaco-3);
      align-items: center;
      justify-content: space-between;
      padding: var(--feira-espaco-3);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    .dados {
      display: grid;
      gap: var(--feira-espaco-1);
      min-width: 0;
    }
    .email {
      overflow-wrap: anywhere;
    }
    .selos,
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class Contas implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly fluxo = inject(FluxoContas);

  protected readonly contas = signal<ContaDaDiretoria[]>([]);
  protected readonly ativas = computed(() => this.contas().filter((c) => c.ativa).length);
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly desativando = signal<ContaDaDiretoria | null>(null);
  protected readonly redefinindo = signal<ContaDaDiretoria | null>(null);
  protected readonly reativando = signal<number | null>(null);
  protected readonly erroDialogo = signal<string | null>(null);
  protected readonly salvando = signal(false);

  ngOnInit(): void {
    void this.carregar();
  }

  ngOnDestroy(): void {
    this.fluxo.aviso.set(null);
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.contas.set(await firstValueFrom(this.api.contas()));
      this.carregado.set(true);
    } catch (erro) {
      this.erro.set(paraErroApi(erro).mensagem);
    }
  }

  /** Nem a própria conta (Q-3) nem a última ativa. O servidor confere de novo. */
  protected podeDesativar(c: ContaDaDiretoria): boolean {
    return c.ativa && !c.voce && this.ativas() > 1;
  }

  protected pedirDesativacao(c: ContaDaDiretoria): void {
    this.fluxo.aviso.set(null);
    this.erroDialogo.set(null);
    this.desativando.set(c);
  }

  protected pedirRedefinicao(c: ContaDaDiretoria): void {
    this.fluxo.aviso.set(null);
    this.erroDialogo.set(null);
    this.redefinindo.set(c);
  }

  protected fecharDialogo(): void {
    this.desativando.set(null);
    this.redefinindo.set(null);
    this.erroDialogo.set(null);
  }

  protected async desativar(c: ContaDaDiretoria): Promise<void> {
    this.salvando.set(true);
    try {
      await firstValueFrom(this.api.definirContaAtiva(c.id, false));
      this.fecharDialogo();
      this.fluxo.aviso.set(`Conta de ${c.nome} desativada.`);
      await this.carregar();
    } catch (erro) {
      this.erroDialogo.set(paraErroApi(erro).mensagem);
    } finally {
      this.salvando.set(false);
    }
  }

  /** Reativar não pede confirmação (seção 7.2). */
  protected async reativar(c: ContaDaDiretoria): Promise<void> {
    if (this.reativando() !== null) {
      return;
    }
    this.fluxo.aviso.set(null);
    this.erro.set(null);
    this.reativando.set(c.id);
    try {
      await firstValueFrom(this.api.definirContaAtiva(c.id, true));
      this.fluxo.aviso.set(`Conta de ${c.nome} reativada. A senha continua a mesma.`);
      await this.carregar();
    } catch (erro) {
      this.erro.set(paraErroApi(erro).mensagem);
    } finally {
      this.reativando.set(null);
    }
  }

  protected async redefinir(c: ContaDaDiretoria): Promise<void> {
    this.salvando.set(true);
    try {
      const r = await firstValueFrom(this.api.redefinirSenhaConta(c.id));
      this.fecharDialogo();
      if (r.senhaGerada) {
        this.fluxo.senhaGerada.set({ nome: c.nome, email: c.email, senha: r.senhaGerada, contexto: 'redefinicao' });
        await this.router.navigateByUrl('/diretoria/contas/senha-gerada');
      }
    } catch (erro) {
      this.erroDialogo.set(paraErroApi(erro).mensagem);
    } finally {
      this.salvando.set(false);
    }
  }
}
