import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { FluxoAssociado } from './fluxo-associado';

/**
 * Tela de PIN gerado (Q-5): o PIN aparece uma única vez, em número grande. O sistema não envia o PIN.
 * Ao sair da tela ele é apagado da memória e não há como vê-lo de novo (REQ-02).
 */
@Component({
  selector: 'app-pin-gerado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, Icone],
  template: `
    @if (fluxo.pinGerado(); as dados) {
      <main class="tela tela--larga">
        <h1>{{ dados.contexto === 'cadastro' ? 'Associado cadastrado' : 'PIN redefinido' }}</h1>
        <p>
          PIN de <strong>{{ dados.nome }}</strong>
        </p>
        <p class="pin" aria-label="PIN gerado">{{ dados.pin }}</p>
        <app-faixa-aviso variante="alerta">Este PIN só aparece agora. Anote e entregue ao associado.</app-faixa-aviso>
        @if (resultadoCopia(); as r) {
          <app-faixa-aviso [variante]="r.ok ? 'sucesso' : 'erro'">{{ r.texto }}</app-faixa-aviso>
        }
        <div class="tela__acoes">
          <button appBotao variante="secundario" type="button" (click)="copiar(dados.pin)">
            <app-icone nome="copiar" /> Copiar PIN
          </button>
          <button appBotao variante="principal" type="button" (click)="concluir()">Concluir</button>
        </div>
      </main>
    }
  `,
  styles: `
    .pin {
      font-size: 3rem;
      font-weight: 700;
      letter-spacing: 0.3em;
      font-variant-numeric: tabular-nums;
      text-align: center;
      padding: var(--feira-espaco-4);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
    }
  `,
})
export class PinGerado implements OnDestroy {
  protected readonly fluxo = inject(FluxoAssociado);
  private readonly router = inject(Router);
  protected readonly resultadoCopia = signal<{ ok: boolean; texto: string } | null>(null);

  protected async copiar(pin: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(pin);
      this.resultadoCopia.set({ ok: true, texto: 'PIN copiado.' });
    } catch {
      this.resultadoCopia.set({ ok: false, texto: 'Não foi possível copiar. Anote o PIN.' });
    }
  }

  protected concluir(): void {
    void this.router.navigateByUrl('/diretoria/associados');
  }

  ngOnDestroy(): void {
    this.fluxo.limparPin();
  }
}
