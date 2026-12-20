import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AvisoNoCelular } from '../../../core/push/aviso-no-celular';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';

/**
 * Cartão "Avisos de reserva no celular" (Minha banca): liga e desliga o aviso com o app fechado neste aparelho e
 * manda um aviso de teste. Não aparece quando o aparelho ou o servidor não oferecem o aviso. No iPhone só funciona
 * com o app instalado na tela inicial. O texto do aviso nunca leva dado do cliente.
 */
@Component({
  selector: 'app-avisos-de-reserva',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso],
  template: `
    @if (aviso.estado() !== 'indisponivel') {
      <section class="avisos" aria-labelledby="avisos-titulo">
        <h2 id="avisos-titulo">Avisos de reserva no celular</h2>
        @switch (aviso.estado()) {
          @case ('carregando') {
            <p class="apoio" role="status">Verificando este aparelho...</p>
          }
          @case ('instalar-no-iphone') {
            <p class="apoio">
              No iPhone, instale o app na tela inicial (Compartilhar, Adicionar à Tela de Início) e abra por lá para
              receber avisos de reserva.
            </p>
          }
          @case ('sem-conexao') {
            <app-faixa-aviso variante="offline">Sem conexão. Para ver os avisos é preciso internet.</app-faixa-aviso>
            <button appBotao variante="secundario" type="button" (click)="aviso.carregar()">Tentar de novo</button>
          }
          @case ('bloqueado') {
            <p class="apoio">
              Os avisos estão bloqueados neste aparelho. Libere nas configurações do navegador ou do app e volte aqui.
            </p>
          }
          @case ('desligado') {
            <p class="apoio">
              Receba um aviso no celular quando chegar reserva, mesmo com o app fechado. O aviso não mostra o nome nem
              o telefone do cliente.
            </p>
            <button appBotao type="button" [carregando]="aviso.ocupado()" textoCarregando="Ativando..."
              (click)="aviso.ativar()">
              Ativar avisos
            </button>
          }
          @case ('ligado') {
            <p class="apoio">Avisos ativados neste aparelho.</p>
            <div class="acoes">
              <button appBotao variante="secundario" type="button" [desabilitado]="aviso.ocupado()" (click)="aviso.testar()">
                Enviar aviso de teste
              </button>
              <button appBotao variante="secundario" type="button" [desabilitado]="aviso.ocupado()" (click)="aviso.desativar()">
                Desativar avisos
              </button>
            </div>
          }
        }
        <div role="status">
          @if (aviso.mensagem(); as texto) {
            <app-faixa-aviso variante="info">{{ texto }}</app-faixa-aviso>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .avisos {
      display: grid;
      gap: var(--feira-espaco-3);
    }
    h2,
    p {
      margin: 0;
    }
    .acoes {
      display: grid;
      gap: var(--feira-espaco-2);
    }
  `,
})
export class AvisosDeReserva {
  protected readonly aviso = inject(AvisoNoCelular);

  constructor() {
    void this.aviso.carregar();
  }
}
