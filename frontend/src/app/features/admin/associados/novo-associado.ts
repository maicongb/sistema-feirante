import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Icone } from '../../../shared/ui/icone';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { CampoTelefone } from '../../../shared/ui/campo-telefone';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { MENSAGEM_PIN_REGRA, validarPinNovo } from '../../../shared/util/pin';
import { telefoneValido } from '../../../shared/util/telefone';
import { FluxoAssociado } from './fluxo-associado';

/** T-A3: novo associado. O PIN inicial é digitado ou gerado pelo sistema. Não cria banca (D-2). */
@Component({
  selector: 'app-novo-associado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Icone, Campo, CampoPin, CampoTelefone, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <h1>Novo associado</h1>
      @if (erroGeral(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      <form (submit)="cadastrar($event)" novalidate>
        <app-campo rotulo="Nome" [(valor)]="nome" [erro]="erroNome()" [maximo]="120" autocompletar="off" />
        <app-campo-telefone [(valor)]="telefone" [erro]="erroTelefone()" />
        <fieldset>
          <legend>PIN inicial</legend>
          <div class="opcoes">
            <button
              appBotao
              type="button"
              [variante]="gerar() ? 'selecionado' : 'secundario'"
              [attr.aria-pressed]="gerar()"
              (click)="gerar.set(true)"
            >
              @if (gerar()) {<app-icone nome="confere" />}Gerar PIN
            </button>
            <button
              appBotao
              type="button"
              [variante]="gerar() ? 'secundario' : 'selecionado'"
              [attr.aria-pressed]="!gerar()"
              (click)="gerar.set(false)"
            >
              @if (!gerar()) {<app-icone nome="confere" />}Digitar PIN
            </button>
          </div>
          @if (gerar()) {
            <p class="apoio">O sistema gera um PIN de 6 números e mostra uma única vez.</p>
          } @else {
            <app-campo-pin rotulo="PIN inicial" [(valor)]="pin" [erro]="erroPin()" [dica]="regra" />
          }
        </fieldset>
        <div class="tela__acoes">
          <button appBotao variante="principal" type="submit" [carregando]="carregando()" textoCarregando="Cadastrando...">
            Cadastrar associado
          </button>
          <a appBotao variante="secundario" routerLink="/diretoria/associados">Voltar</a>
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
export class NovoAssociado {
  private readonly api = inject(ApiService);
  private readonly fluxo = inject(FluxoAssociado);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly regra = MENSAGEM_PIN_REGRA;
  protected readonly nome = signal('');
  protected readonly telefone = signal('');
  protected readonly pin = signal('');
  protected readonly gerar = signal(true);
  protected readonly erroNome = signal<string | null>(null);
  protected readonly erroTelefone = signal<string | null>(null);
  protected readonly erroPin = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);
  protected readonly carregando = signal(false);

  protected async cadastrar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.carregando()) {
      return;
    }
    this.erroGeral.set(null);
    this.erroNome.set(this.nome().trim() ? null : 'Informe o nome.');
    this.erroTelefone.set(telefoneValido(this.telefone()) ? null : 'Informe o telefone com DDD.');
    this.erroPin.set(this.gerar() ? null : validarPinNovo(this.pin()));
    if (this.erroNome() || this.erroTelefone() || this.erroPin()) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }

    this.carregando.set(true);
    try {
      const nome = this.nome().trim();
      const criado = await firstValueFrom(
        this.api.cadastrarAssociado(nome, this.telefone(), this.gerar() ? undefined : this.pin()),
      );
      this.pin.set('');
      if (criado.pinGerado) {
        this.fluxo.pinGerado.set({ nome, pin: criado.pinGerado, contexto: 'cadastro' });
        await this.router.navigateByUrl('/diretoria/associados/pin-gerado');
      } else {
        this.fluxo.aviso.set('Associado cadastrado.');
        await this.router.navigateByUrl('/diretoria/associados');
      }
    } catch (erro) {
      const e = paraErroApi(erro);
      if (e.codigo === 'TELEFONE_JA_CADASTRADO') {
        this.erroTelefone.set('Telefone já cadastrado.');
      } else if (e.codigo === 'PIN_FRACO') {
        this.erroPin.set(e.mensagem);
      } else if (e.status === 400 && e.campos) {
        this.erroNome.set(e.campos['nome'] ?? null);
        this.erroTelefone.set(e.campos['telefone'] ?? null);
        this.erroPin.set(e.campos['pinInicial'] ?? null);
      } else {
        this.erroGeral.set(e.mensagem);
      }
      focarPrimeiroErro(this.host.nativeElement);
    } finally {
      this.carregando.set(false);
    }
  }
}
