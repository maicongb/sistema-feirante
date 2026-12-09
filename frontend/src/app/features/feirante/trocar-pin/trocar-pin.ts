import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { MENSAGEM_PIN_REGRA, pinComSeisNumeros, validarPinNovo } from '../../../shared/util/pin';

/** T-F2: troca de PIN. Aparece forçada quando `deveTrocarPin` é verdadeiro (Q-6). */
@Component({
  selector: 'app-trocar-pin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, CampoPin, FaixaAviso],
  template: `
    <main class="tela">
      @if (erroGeral(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <h1>Troque seu PIN</h1>
      <p class="apoio">Por segurança, escolha um PIN só seu para os próximos acessos.</p>
      <form (submit)="trocar($event)" novalidate>
        <app-campo-pin rotulo="PIN atual" [(valor)]="pinAtual" [erro]="erroAtual()" autocompletar="current-password" />
        <app-campo-pin
          rotulo="Novo PIN"
          [(valor)]="pinNovo"
          [erro]="erroNovo()"
          [dica]="regra"
          autocompletar="new-password"
        />
        <app-campo-pin
          rotulo="Repita o novo PIN"
          [(valor)]="pinRepeticao"
          [erro]="erroRepeticao()"
          autocompletar="new-password"
        />
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Trocando...">
            Trocar PIN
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
export class TrocarPin implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly regra = MENSAGEM_PIN_REGRA;
  protected readonly pinAtual = signal('');
  protected readonly pinNovo = signal('');
  protected readonly pinRepeticao = signal('');
  protected readonly erroAtual = signal<string | null>(null);
  protected readonly erroNovo = signal<string | null>(null);
  protected readonly erroRepeticao = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);
  protected readonly carregando = signal(false);

  protected async trocar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    this.erroAtual.set(pinComSeisNumeros(this.pinAtual()) ? null : 'Digite o PIN atual (6 números).');
    this.erroNovo.set(validarPinNovo(this.pinNovo()));
    this.erroRepeticao.set(this.pinRepeticao() === this.pinNovo() ? null : 'Os dois PINs novos precisam ser iguais.');
    this.erroGeral.set(null);
    if (this.erroAtual() || this.erroNovo() || this.erroRepeticao()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    this.carregando.set(true);
    const novo = this.pinNovo();
    try {
      await firstValueFrom(this.api.trocarPin(this.pinAtual(), novo));
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.codigo === 'PIN_FRACO') {
        this.erroNovo.set(e.mensagem);
      } else if (e.status === 401 || e.status === 423) {
        this.erroAtual.set(e.status === 401 ? 'PIN atual incorreto.' : e.mensagem);
      } else if (e.status === 400 && e.campos) {
        this.erroNovo.set(e.campos['pinNovo'] ?? null);
        this.erroAtual.set(e.campos['pinAtual'] ?? null);
      } else {
        this.erroGeral.set(e.mensagem);
      }
      this.carregando.set(false);
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    // 204: o token antigo deixou de valer. Entra de novo, sem tela de login, com o PIN novo (REQ-12).
    try {
      const telefone = this.sessoes.telefoneDaEntrada;
      if (!telefone) {
        throw new Error('sem telefone na memória');
      }
      const login = await firstValueFrom(this.api.loginFeirante(telefone, novo));
      this.sessoes.entrar({
        accessToken: login.accessToken,
        expiraEm: login.expiraEm,
        perfil: 'FEIRANTE',
        deveTrocarPin: login.deveTrocarPin,
      });
      await this.router.navigateByUrl('/carteirinha');
    } catch {
      // Sem o telefone (ex.: a página foi recarregada) ou sem rede: pede para entrar com o PIN novo.
      this.sessoes.sair();
      this.sessoes.aviso.set('PIN trocado. Entre com o novo PIN.');
      await this.router.navigateByUrl('/entrar');
    } finally {
      this.limpar();
      this.carregando.set(false);
    }
  }

  ngOnDestroy(): void {
    this.limpar();
  }

  /** PIN não fica na memória depois de usado. */
  private limpar(): void {
    this.pinAtual.set('');
    this.pinNovo.set('');
    this.pinRepeticao.set('');
  }
}
