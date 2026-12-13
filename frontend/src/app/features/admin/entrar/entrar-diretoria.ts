import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { ApiService } from '../../../core/http/api.service';
import { MENSAGEM_SEM_CONEXAO_LOGIN, paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Marca } from '../../../shared/ui/marca';
import { focarPrimeiroErro } from '../../../shared/util/foco';

/** T-A1: login da Diretoria (e-mail e senha). Mesmos erros e bloqueio do feirante. */
@Component({
  selector: 'app-entrar-diretoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, FaixaAviso, Marca, RouterLink],
  template: `
    <div class="toldo" aria-hidden="true"></div>
    <main class="tela">
      @if (!conexao.online() || semConexao()) {
        <app-faixa-aviso variante="offline">{{ mensagemSemConexao }}</app-faixa-aviso>
      }
      @if (sessoes.aviso(); as aviso) {
        <app-faixa-aviso variante="alerta">{{ aviso }}</app-faixa-aviso>
      }
      <app-marca />
      <h1>Entrada da Diretoria</h1>
      <form (submit)="entrar($event)" novalidate>
        <app-campo
          rotulo="E-mail"
          tipo="email"
          [(valor)]="email"
          [erro]="erroEmail()"
          modoDeEntrada="email"
          autocompletar="username"
        />
        <app-campo
          rotulo="Senha"
          tipo="password"
          [(valor)]="senha"
          [erro]="erroSenha()"
          autocompletar="current-password"
        />
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Entrando...">
            Entrar
          </button>
          <a appBotao variante="secundario" routerLink="/entrar">Sou feirante</a>
        </div>
      </form>
    </main>
  `,
  styles: `
    /* O toldo fica em cima e a tela ocupa o resto da altura, sem rolar à toa. */
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
    }
    .tela {
      flex: 1;
      width: 100%;
      min-height: 0;
    }
    form {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: var(--feira-espaco-4);
    }
  `,
})
export class EntrarDiretoria {
  protected readonly conexao = inject(ConexaoService);
  protected readonly sessoes = inject(SessaoService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly email = signal('');
  protected readonly senha = signal('');
  protected readonly erroEmail = signal<string | null>(null);
  protected readonly erroSenha = signal<string | null>(null);
  protected readonly carregando = signal(false);
  protected readonly semConexao = signal(false);
  protected readonly mensagemSemConexao = MENSAGEM_SEM_CONEXAO_LOGIN;

  protected async entrar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    this.semConexao.set(false);
    this.erroEmail.set(this.email().trim() ? null : 'Informe o e-mail.');
    this.erroSenha.set(this.senha() ? null : 'Informe a senha.');
    if (this.erroEmail() || this.erroSenha()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    if (!this.conexao.online()) {
      return;
    }

    this.carregando.set(true);
    try {
      const email = this.email().trim();
      const r = await firstValueFrom(this.api.loginDiretoria(email, this.senha()));
      this.sessoes.entrar({
        accessToken: r.accessToken,
        expiraEm: r.expiraEm,
        perfil: 'DIRETORIA',
        deveTrocarPin: r.deveTrocarSenha === true,
      });
      // F2-S1: só na memória, para entrar de novo sozinho depois de trocar a senha.
      this.sessoes.emailDaEntrada = email;
      this.senha.set('');
      await this.router.navigateByUrl(r.deveTrocarSenha === true ? '/diretoria/minha-conta' : '/diretoria/associados');
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.semConexao) {
        this.semConexao.set(true);
      } else {
        this.erroSenha.set(e.mensagem);
        focarPrimeiroErro(this.host.nativeElement);
      }
      this.senha.set('');
    } finally {
      this.carregando.set(false);
    }
  }
}
