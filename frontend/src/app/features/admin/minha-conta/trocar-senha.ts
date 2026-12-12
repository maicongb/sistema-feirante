import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { CampoSenha } from '../../../shared/ui/campo-senha';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { MENSAGEM_SENHA_REGRA, validarSenhaNova } from '../../../shared/util/senha';
import { FluxoAssociado } from '../associados/fluxo-associado';

/**
 * T-A11: "Minha conta", troca da própria senha da Diretoria (F2-S1, US-41).
 * Com troca pendente, abre sozinha depois do login e é a única tela até a troca (Q-1).
 * Depois do 204 o token antigo deixa de valer e o app entra de novo com a senha nova (P-5).
 */
@Component({
  selector: 'app-trocar-senha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, CampoSenha, FaixaAviso],
  template: `
    <main class="tela">
      <h1>Minha conta</h1>
      @if (pendente()) {
        <app-faixa-aviso variante="alerta">Antes de continuar, troque a senha que você recebeu.</app-faixa-aviso>
      }
      @if (sucesso()) {
        <app-faixa-aviso variante="sucesso">Senha trocada.</app-faixa-aviso>
      }
      @if (erroGeral(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <h2>Trocar senha</h2>
      <form (submit)="trocar($event)" novalidate>
        <app-campo-senha rotulo="Senha atual" [(valor)]="atual" [erro]="erroAtual()" autocompletar="current-password" />
        <app-campo-senha
          rotulo="Senha nova"
          [(valor)]="nova"
          [erro]="erroNova()"
          [dica]="regra"
          autocompletar="new-password"
        />
        <app-campo-senha
          rotulo="Repita a senha nova"
          [(valor)]="repeticao"
          [erro]="erroRepeticao()"
          autocompletar="new-password"
        />
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Trocando...">
            Trocar senha
          </button>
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
  `,
})
export class TrocarSenha implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly fluxoAssociado = inject(FluxoAssociado);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly regra = MENSAGEM_SENHA_REGRA;
  protected readonly pendente = computed(() => this.sessoes.sessao()?.deveTrocarPin === true);
  protected readonly atual = signal('');
  protected readonly nova = signal('');
  protected readonly repeticao = signal('');
  protected readonly erroAtual = signal<string | null>(null);
  protected readonly erroNova = signal<string | null>(null);
  protected readonly erroRepeticao = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);
  protected readonly sucesso = signal(false);
  protected readonly carregando = signal(false);

  protected async trocar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    this.sucesso.set(false);
    this.erroGeral.set(null);
    this.erroAtual.set(this.atual() ? null : 'Digite a senha atual.');
    this.erroNova.set(
      validarSenhaNova(this.nova()) ??
        (this.nova() === this.atual() ? 'A senha nova precisa ser diferente da atual.' : null),
    );
    this.erroRepeticao.set(this.repeticao() === this.nova() ? null : 'As duas senhas novas precisam ser iguais.');
    if (this.erroAtual() || this.erroNova() || this.erroRepeticao()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    this.carregando.set(true);
    const nova = this.nova();
    const eraPendente = this.pendente();
    try {
      await firstValueFrom(this.api.trocarSenha(this.atual(), nova));
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.codigo === 'SENHA_FRACA') {
        this.erroNova.set(e.mensagem);
      } else if (e.status === 401 || e.status === 423) {
        this.erroAtual.set(e.status === 401 ? 'Senha atual incorreta.' : e.mensagem);
      } else if (e.status === 400 && e.campos) {
        this.erroAtual.set(e.campos['senhaAtual'] ?? null);
        this.erroNova.set(e.campos['senhaNova'] ?? null);
      } else {
        this.erroGeral.set(e.mensagem);
      }
      this.atual.set('');
      this.carregando.set(false);
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    // 204: o token antigo deixou de valer. Entra de novo, sem tela de login, com a senha nova (P-5).
    try {
      const email = this.sessoes.emailDaEntrada;
      if (!email) {
        throw new Error('sem e-mail na memória');
      }
      const login = await firstValueFrom(this.api.loginDiretoria(email, nova));
      this.sessoes.entrar({
        accessToken: login.accessToken,
        expiraEm: login.expiraEm,
        perfil: 'DIRETORIA',
        deveTrocarPin: login.deveTrocarSenha,
      });
      this.limpar();
      if (eraPendente) {
        // A troca liberou o resto do sistema: segue para a primeira tela, com o aviso lá.
        this.fluxoAssociado.aviso.set('Senha trocada.');
        await this.router.navigateByUrl('/diretoria/associados');
      } else {
        this.sucesso.set(true);
      }
    } catch {
      // Sem o e-mail (ex.: a página foi recarregada) ou sem rede: pede para entrar com a senha nova.
      this.sessoes.sair();
      this.sessoes.aviso.set('Senha trocada. Entre com a senha nova.');
      await this.router.navigateByUrl('/diretoria/entrar');
    } finally {
      this.limpar();
      this.carregando.set(false);
    }
  }

  ngOnDestroy(): void {
    this.limpar();
  }

  /** Senha não fica na memória depois de usada. */
  private limpar(): void {
    this.atual.set('');
    this.nova.set('');
    this.repeticao.set('');
  }
}
