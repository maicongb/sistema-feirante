import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Icone } from '../../../shared/ui/icone';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoSenha } from '../../../shared/ui/campo-senha';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { MENSAGEM_SENHA_REGRA, validarSenhaNova } from '../../../shared/util/senha';
import { FluxoContas } from './fluxo-contas';

/** Formulário de nova conta da Diretoria (T-A12, F2-S1). A senha inicial é gerada (padrão) ou digitada (Q-5). */
@Component({
  selector: 'app-nova-conta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Icone, Campo, CampoSenha, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <h1>Nova conta da Diretoria</h1>
      <p class="apoio">Uma conta por pessoa. A pessoa troca a senha no primeiro acesso.</p>
      @if (erroGeral(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <form (submit)="criar($event)" novalidate>
        <app-campo rotulo="Nome" [(valor)]="nome" [erro]="erroNome()" [maximo]="120" autocompletar="off" />
        <app-campo
          rotulo="E-mail"
          tipo="email"
          [(valor)]="email"
          [erro]="erroEmail()"
          [maximo]="160"
          modoDeEntrada="email"
          autocompletar="off"
        />
        <fieldset>
          <legend>Senha inicial</legend>
          <div class="opcoes">
            <button
              appBotao
              type="button"
              [variante]="gerar() ? 'selecionado' : 'secundario'"
              [attr.aria-pressed]="gerar()"
              (click)="gerar.set(true)"
            >
              @if (gerar()) {<app-icone nome="confere" />}Gerar senha
            </button>
            <button
              appBotao
              type="button"
              [variante]="gerar() ? 'secundario' : 'selecionado'"
              [attr.aria-pressed]="!gerar()"
              (click)="gerar.set(false)"
            >
              @if (!gerar()) {<app-icone nome="confere" />}Digitar senha
            </button>
          </div>
          @if (gerar()) {
            <p class="apoio">O sistema gera uma senha e mostra uma única vez.</p>
          } @else {
            <app-campo-senha
              rotulo="Senha inicial"
              [(valor)]="senha"
              [erro]="erroSenha()"
              [dica]="regra"
              autocompletar="new-password"
            />
          }
        </fieldset>
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Criando...">
            Criar conta
          </button>
          <a appBotao variante="secundario" routerLink="/diretoria/contas">Voltar</a>
        </div>
      </form>
    </main>
  `,
  styles: `
    form {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: var(--feira-espaco-4);
    }
    fieldset {
      display: grid;
      gap: var(--feira-espaco-3);
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
      margin-bottom: var(--feira-espaco-2);
      font-weight: 600;
    }
    .opcoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--feira-espaco-2);
    }
    .opcoes button {
      padding: 0 var(--feira-espaco-2);
    }
  `,
})
export class NovaConta {
  private readonly api = inject(ApiService);
  private readonly fluxo = inject(FluxoContas);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly regra = MENSAGEM_SENHA_REGRA;
  protected readonly nome = signal('');
  protected readonly email = signal('');
  protected readonly senha = signal('');
  protected readonly gerar = signal(true);
  protected readonly erroNome = signal<string | null>(null);
  protected readonly erroEmail = signal<string | null>(null);
  protected readonly erroSenha = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);
  protected readonly carregando = signal(false);

  protected async criar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    const email = this.email().trim().toLowerCase();
    this.erroGeral.set(null);
    this.erroNome.set(this.nome().trim() ? null : 'Informe o nome.');
    this.erroEmail.set(/^[^\s@]+@[^\s@]+$/.test(email) ? null : 'Informe um e-mail válido.');
    this.erroSenha.set(this.gerar() ? null : validarSenhaNova(this.senha()));
    if (this.erroNome() || this.erroEmail() || this.erroSenha()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    this.carregando.set(true);
    try {
      const nome = this.nome().trim();
      const criada = await firstValueFrom(
        this.api.criarConta({ nome, email, senhaInicial: this.gerar() ? undefined : this.senha() }),
      );
      this.senha.set('');
      if (criada.senhaGerada) {
        this.fluxo.senhaGerada.set({ nome, email, senha: criada.senhaGerada, contexto: 'cadastro' });
        await this.router.navigateByUrl('/diretoria/contas/senha-gerada');
      } else {
        this.fluxo.aviso.set(`Conta de ${nome} criada. Passe a senha pessoalmente.`);
        await this.router.navigateByUrl('/diretoria/contas');
      }
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.codigo === 'EMAIL_JA_CADASTRADO') {
        this.erroEmail.set(e.mensagem);
      } else if (e.codigo === 'SENHA_FRACA') {
        this.erroSenha.set(e.mensagem);
      } else if (e.status === 400 && e.campos) {
        this.erroNome.set(e.campos['nome'] ?? null);
        this.erroEmail.set(e.campos['email'] ?? null);
        this.erroSenha.set(e.campos['senhaInicial'] ?? null);
      } else {
        this.erroGeral.set(e.mensagem);
      }
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.carregando.set(false);
    }
  }
}
