import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, MinhaBanca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoPin } from '../../../shared/ui/campo-pin';
import { DialogoConfirmacao } from '../../../shared/ui/dialogo-confirmacao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { pinComSeisNumeros } from '../../../shared/util/pin';
import { SEM_CONEXAO_PARA_SALVAR } from './minha-banca';

/**
 * Pix da banca (docs/pix-da-banca.md): a chave Pix, o nome do titular e a cidade que o cliente usa para pagar a
 * reserva. Cadastrar, trocar ou tirar pede o PIN (C-3) e só funciona com conexão, fora da fila de envio (C-4).
 */
@Component({
  selector: 'app-pix-da-banca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, CampoPin, DialogoConfirmacao, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <h1>Pix da banca</h1>
      @if (carregada()) {
        <p class="apoio">
          O cliente vê esta chave na página da reserva confirmada e paga pelo app do banco. Você confere no extrato e
          marca a reserva como paga.
        </p>
        <app-faixa-aviso variante="info">
          Chave aleatória ou CNPJ mostram menos dados seus. CPF e celular aparecem inteiros para o cliente.
        </app-faixa-aviso>
        <form (submit)="salvar($event)" novalidate>
          <app-campo
            rotulo="Chave Pix"
            [(valor)]="chave"
            [maximo]="100"
            dica="CPF, CNPJ, e-mail, celular com +55 ou chave aleatória."
            autocompletar="off"
            [erro]="erros()['chave'] ?? null"
          />
          <app-campo
            rotulo="Nome do titular"
            [(valor)]="titular"
            [maximo]="25"
            dica="Como aparece no app do banco. Até 25 letras."
            [erro]="erros()['titular'] ?? null"
          />
          <app-campo
            rotulo="Cidade da conta"
            [(valor)]="cidade"
            [maximo]="15"
            dica="Vai no Pix com valor. Até 15 letras. Ex.: Brasilia."
            [erro]="erros()['cidade'] ?? null"
          />
          <app-campo-pin
            rotulo="Seu PIN"
            [(valor)]="pin"
            dica="Para ninguém trocar a sua chave sem você."
            autocompletar="current-password"
            [erro]="erros()['pin'] ?? null"
          />
          @if (aviso(); as texto) {
            <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
          }
          @if (erro(); as mensagem) {
            <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
          }
          <div class="tela__acoes">
            <button appBotao variante="principal" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
              Salvar chave Pix
            </button>
            @if (temChave()) {
              <button appBotao variante="secundario" type="button" (click)="pedirRemocao()">Tirar chave Pix</button>
            }
            <a appBotao variante="secundario" routerLink="/minha-banca">Voltar</a>
          </div>
        </form>
        @if (removendo()) {
          <app-dialogo-confirmacao
            titulo="Tirar a chave Pix?"
            texto="O cliente deixa de ver o Pix na página da reserva. As reservas já pagas continuam marcadas."
            rotuloConfirmar="Tirar chave Pix"
            variante="perigo"
            textoCarregando="Tirando..."
            [carregando]="salvando()"
            [erro]="erroRemocao()"
            (confirmada)="remover()"
            (cancelar)="removendo.set(false)"
          >
            <app-campo-pin rotulo="Seu PIN" [(valor)]="pin" autocompletar="current-password" />
          </app-dialogo-confirmacao>
        }
      } @else if (erro(); as mensagem) {
        <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </main>
  `,
  styles: `
    form {
      display: grid;
      gap: var(--feira-espaco-4);
      flex: 1;
    }
  `,
})
export class PixDaBanca {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly carregada = signal(false);
  protected readonly temChave = signal(false);
  protected readonly chave = signal('');
  protected readonly titular = signal('');
  protected readonly cidade = signal('');
  protected readonly pin = signal('');
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly erroRemocao = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly salvando = signal(false);
  protected readonly removendo = signal(false);
  protected readonly aviso = signal<string | null>(null);

  constructor() {
    void this.carregar();
  }

  /** Sempre do servidor: sem conexão não dá para salvar, e a tela não mostra uma chave guardada que pode ter mudado. */
  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      this.mostrar(await firstValueFrom(this.api.minhaBanca()));
      this.carregada.set(true);
    } catch (e) {
      const erro = paraErroApi(e);
      this.semConexao.set(erro.semConexao);
      this.erro.set(erro.mensagem);
    }
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.semConexao.set(false);
    const erros: Record<string, string> = {};
    if (!this.chave().trim()) {
      erros['chave'] = 'Informe a chave Pix.';
    }
    if (!this.titular().trim()) {
      erros['titular'] = 'Informe o nome que aparece no app do banco.';
    }
    if (!this.cidade().trim()) {
      erros['cidade'] = 'Informe a cidade da sua conta. Ex.: Brasilia.';
    }
    if (!pinComSeisNumeros(this.pin())) {
      erros['pin'] = 'Digite seu PIN para confirmar.';
    }
    this.erros.set(erros);
    if (Object.keys(erros).length > 0) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.salvando.set(true);
    try {
      const b = await firstValueFrom(
        this.api.definirPixDaBanca(this.chave().trim(), this.titular().trim(), this.cidade().trim(), this.pin()),
      );
      this.pin.set('');
      this.mostrar(b);
      this.aviso.set('Chave Pix salva.');
    } catch (e) {
      this.tratarErro(e, (m) => this.erro.set(m));
    } finally {
      this.salvando.set(false);
    }
  }

  protected pedirRemocao(): void {
    this.pin.set('');
    this.aviso.set(null);
    this.erroRemocao.set(null);
    this.removendo.set(true);
  }

  protected async remover(): Promise<void> {
    if (!pinComSeisNumeros(this.pin())) {
      this.erroRemocao.set('Digite seu PIN para confirmar.');
      return;
    }
    this.salvando.set(true);
    try {
      const b = await firstValueFrom(this.api.removerPixDaBanca(this.pin()));
      this.pin.set('');
      this.removendo.set(false);
      this.mostrar(b);
      this.aviso.set('Chave Pix tirada.');
    } catch (e) {
      this.tratarErro(e, (m) => this.erroRemocao.set(m));
    } finally {
      this.salvando.set(false);
    }
  }

  /** PIN errado ou bloqueado aparece no campo do PIN, como na troca de PIN; o PIN digitado é apagado. */
  private tratarErro(e: unknown, geral: (mensagem: string) => void): void {
    const erro = paraErroApi(e);
    this.pin.set('');
    if (erro.semConexao) {
      this.semConexao.set(true);
      geral(SEM_CONEXAO_PARA_SALVAR);
    } else if (erro.status === 401 || erro.status === 423) {
      const mensagem = erro.status === 401 ? 'PIN incorreto.' : erro.mensagem;
      if (this.removendo()) {
        geral(mensagem);
      } else {
        this.erros.set({ pin: mensagem });
        focarPrimeiroErro(this.host.nativeElement);
      }
    } else if (erro.campos) {
      this.erros.set(erro.campos);
      if (this.removendo()) {
        geral(erro.campos['pin'] ?? erro.mensagem);
      } else {
        focarPrimeiroErro(this.host.nativeElement);
      }
    } else {
      geral(erro.mensagem);
    }
  }

  private mostrar(b: MinhaBanca): void {
    this.temChave.set(!!b.pix);
    this.chave.set(b.pix?.chave ?? '');
    this.titular.set(b.pix?.titular ?? '');
    this.cidade.set(b.pix?.cidade ?? '');
  }
}
