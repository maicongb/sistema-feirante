import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { FluxoContas } from './fluxo-contas';

/**
 * T-A13: senha gerada (F2-S1). Aparece uma única vez, em fonte grande. O sistema não envia a senha.
 * Ao sair da tela ela é apagada da memória; recarregar volta para a lista sem mostrá-la.
 */
@Component({
  selector: 'app-senha-gerada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, Icone],
  template: `
    @if (fluxo.senhaGerada(); as dados) {
      <main class="tela tela--larga">
        <h1>{{ dados.contexto === 'cadastro' ? 'Conta criada' : 'Senha redefinida' }}</h1>
        <p>
          Senha de <strong>{{ dados.nome }}</strong> ({{ dados.email }})
        </p>
        <p class="senha" aria-label="Senha gerada">{{ dados.senha }}</p>
        <app-faixa-aviso variante="alerta">
          Passe esta senha pessoalmente. Ela não será mostrada de novo e o sistema não a envia para ninguém. No primeiro
          acesso, a pessoa vai trocar a senha.
        </app-faixa-aviso>
        @if (resultadoCopia(); as r) {
          <app-faixa-aviso [variante]="r.ok ? 'sucesso' : 'erro'">{{ r.texto }}</app-faixa-aviso>
        }
        <div class="tela__acoes">
          <button appBotao variante="secundario" type="button" (click)="copiar(dados.senha)">
            <app-icone nome="copiar" /> Copiar senha
          </button>
          <button appBotao variante="principal" type="button" (click)="concluir()">Concluir</button>
        </div>
      </main>
    }
  `,
  styles: `
    .senha {
      font-family: ui-monospace, monospace;
      font-size: 2rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      overflow-wrap: anywhere;
      text-align: center;
      padding: var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
    }
  `,
})
export class SenhaGerada implements OnDestroy {
  protected readonly fluxo = inject(FluxoContas);
  private readonly router = inject(Router);
  protected readonly resultadoCopia = signal<{ ok: boolean; texto: string } | null>(null);

  protected async copiar(senha: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(senha);
      this.resultadoCopia.set({ ok: true, texto: 'Senha copiada.' });
    } catch {
      this.resultadoCopia.set({ ok: false, texto: 'Não foi possível copiar. Anote a senha.' });
    }
  }

  protected concluir(): void {
    void this.router.navigateByUrl('/diretoria/contas');
  }

  ngOnDestroy(): void {
    this.fluxo.limparSenha();
  }
}
