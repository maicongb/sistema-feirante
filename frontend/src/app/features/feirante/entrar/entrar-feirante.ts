import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { ApiService } from '../../../core/http/api.service';
import { MENSAGEM_SEM_CONEXAO_LOGIN, paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { CampoTelefone } from '../../../shared/ui/campo-telefone';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Marca } from '../../../shared/ui/marca';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { telefoneValido } from '../../../shared/util/telefone';

/** T-F1: login do feirante (telefone e PIN). Botão principal na metade inferior. */
@Component({
  selector: 'app-entrar-feirante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, CampoPin, CampoTelefone, FaixaAviso, Marca, RouterLink],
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
      <h1>Entrar</h1>
      <p class="apoio">Use o telefone e o PIN que a associação te deu.</p>
      <form (submit)="entrar($event)" novalidate>
        <app-campo-telefone [(valor)]="telefone" [erro]="erroTelefone()" />
        <app-campo-pin rotulo="PIN" [(valor)]="pin" [erro]="erroPin()" autocompletar="current-password" />
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Entrando...">
            Entrar
          </button>
          <a appBotao variante="secundario" routerLink="/diretoria/entrar">Sou da Diretoria</a>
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
export class EntrarFeirante {
  protected readonly conexao = inject(ConexaoService);
  protected readonly sessoes = inject(SessaoService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly telefone = signal('');
  protected readonly pin = signal('');
  protected readonly erroTelefone = signal<string | null>(null);
  protected readonly erroPin = signal<string | null>(null);
  protected readonly carregando = signal(false);
  protected readonly semConexao = signal(false);
  protected readonly mensagemSemConexao = MENSAGEM_SEM_CONEXAO_LOGIN;

  protected async entrar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    this.erroTelefone.set(null);
    this.erroPin.set(null);
    this.semConexao.set(false);

    if (!telefoneValido(this.telefone())) {
      this.erroTelefone.set('Informe o telefone com DDD.');
    }
    if (!/^\d{6}$/.test(this.pin())) {
      this.erroPin.set('O PIN tem 6 números.');
    }
    if (this.erroTelefone() || this.erroPin()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    if (!this.conexao.online()) {
      return; // a faixa de "Sem conexão" já está na tela (REQ-22)
    }

    this.carregando.set(true);
    try {
      const resposta = await firstValueFrom(this.api.loginFeirante(this.telefone(), this.pin()));
      this.sessoes.telefoneDaEntrada = this.telefone();
      this.sessoes.entrar({
        accessToken: resposta.accessToken,
        expiraEm: resposta.expiraEm,
        perfil: 'FEIRANTE',
        deveTrocarPin: resposta.deveTrocarPin,
      });
      this.pin.set('');
      await this.router.navigateByUrl(resposta.deveTrocarPin ? '/trocar-pin' : '/carteirinha');
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.semConexao) {
        this.semConexao.set(true);
      } else {
        this.erroPin.set(e.mensagem); // 401, 423 (com o tempo restante) e 429
        focarPrimeiroErro(this.host.nativeElement);
      }
      this.pin.set('');
    } finally {
      this.carregando.set(false);
    }
  }
}
