import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, ConfiguracaoCobranca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { focarPrimeiroErro } from '../../../shared/util/foco';

type Erros = Partial<Record<keyof ConfiguracaoCobranca, string>>;

/**
 * T-A8 (S6): configuração de cobrança (US-11). A tolerância vale na vitrine desde a S7: ao salvar, a visibilidade é recalculada.
 * A Diretoria usa a tela com rede; sem rede o salvar falha na hora, sem deixar nada pendente (Q-9).
 */
@Component({
  selector: 'app-configuracao-cobranca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, Campo, FaixaAviso, RouterLink],
  template: `
    <main class="tela tela--larga">
      <a routerLink="/diretoria/cobranca" class="voltar">Voltar para cobranças</a>
      <h1>Configuração de cobrança</h1>
      @if (aviso(); as texto) {
        <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
      }
      @if (erroGeral(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
      }
      @if (!carregado() && !erroCarga()) {
        <p class="apoio" role="status">Carregando...</p>
      }
      @if (erroCarga(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      }
      @if (carregado()) {
        <form (submit)="salvar($event)" novalidate>
          <section aria-labelledby="sec-mensalidade">
            <h2 id="sec-mensalidade">Mensalidade</h2>
            <app-campo
              rotulo="Valor padrão por box (R$)"
              [(valor)]="valorPadrao"
              [erro]="erros().valorPadraoBox ?? null"
              modoDeEntrada="decimal"
              dica="Sem valor padrão não é possível gerar mensalidades."
              [maximo]="12"
              autocompletar="off"
            />
            <app-campo
              rotulo="Dia do vencimento (1 a 28)"
              [(valor)]="diaVencimento"
              [erro]="erros().diaVencimento ?? null"
              modoDeEntrada="numeric"
              dica="Sem o dia do vencimento não é possível gerar mensalidades."
              [maximo]="2"
              autocompletar="off"
            />
            <app-campo
              rotulo="Tolerância em dias"
              [(valor)]="tolerancia"
              [erro]="erros().toleranciaDias ?? null"
              modoDeEntrada="numeric"
              dica="Dias depois do vencimento em que a banca continua aparecendo (0 a 90). Isso muda agora quem aparece na vitrine. Vazio usa 15."
              [maximo]="2"
              autocompletar="off"
            />
          </section>
          <section aria-labelledby="sec-pagamento">
            <h2 id="sec-pagamento">Pagamento</h2>
            <app-campo
              rotulo="Chave Pix da associação"
              [(valor)]="chavePix"
              [erro]="erros().chavePix ?? null"
              dica="Só a Diretoria vê a chave por enquanto. O feirante poderá copiá-la na próxima etapa."
              [maximo]="77"
              autocompletar="off"
            />
            <app-campo
              rotulo="WhatsApp da associação"
              [(valor)]="whatsapp"
              [erro]="erros().whatsappAssociacao ?? null"
              modoDeEntrada="tel"
              dica="Com DDD. Para os feirantes avisarem pagamentos."
              [maximo]="20"
              autocompletar="off"
            />
          </section>
          <section aria-labelledby="sec-reservas">
            <h2 id="sec-reservas">Reservas</h2>
            <app-campo
              rotulo="Limite de reservas pendentes por telefone e banca"
              [(valor)]="limite"
              [erro]="erros().limiteReservasPendentes ?? null"
              modoDeEntrada="numeric"
              [maximo]="3"
              autocompletar="off"
            />
          </section>
          <button appBotao variante="principal" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">
            Salvar configuração
          </button>
        </form>
      }
    </main>
  `,
  styles: `
    form,
    section {
      display: grid;
      gap: var(--feira-espaco-4);
    }
    section {
      padding: var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-superficie);
    }
    form {
      max-width: 560px;
    }
    .voltar {
      color: var(--feira-primaria);
      font-weight: 600;
    }
  `,
})
export class ConfiguracaoCobrancaTela implements OnInit {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly carregado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly erroGeral = signal<string | null>(null);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly erros = signal<Erros>({});

  protected readonly valorPadrao = signal('');
  protected readonly diaVencimento = signal('');
  protected readonly tolerancia = signal('');
  protected readonly chavePix = signal('');
  protected readonly whatsapp = signal('');
  protected readonly limite = signal('');

  ngOnInit(): void {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erroCarga.set(null);
    try {
      this.preencher(await firstValueFrom(this.api.configuracaoCobranca()));
      this.carregado.set(true);
    } catch (e) {
      this.erroCarga.set(paraErroApi(e).mensagem);
    }
  }

  private preencher(c: ConfiguracaoCobranca): void {
    this.valorPadrao.set(c.valorPadraoBox === undefined ? '' : valorParaCampo(c.valorPadraoBox));
    this.diaVencimento.set(c.diaVencimento === undefined ? '' : String(c.diaVencimento));
    this.tolerancia.set(String(c.toleranciaDias));
    this.chavePix.set(c.chavePix ?? '');
    this.whatsapp.set(c.whatsappAssociacao ?? '');
    this.limite.set(String(c.limiteReservasPendentes));
  }

  /** Confere o que dá para conferir no aparelho; o servidor repete as mesmas regras. */
  private montar(): { corpo?: ConfiguracaoCobranca; erros: Erros } {
    const erros: Erros = {};
    const corpo: ConfiguracaoCobranca = { toleranciaDias: 15, limiteReservasPendentes: 3 };

    const valorTexto = this.valorPadrao().trim();
    if (valorTexto) {
      const valor = lerDinheiro(valorTexto);
      if (valor === null || valor <= 0) {
        erros.valorPadraoBox = 'Informe um valor maior que zero, como 120,00.';
      } else {
        corpo.valorPadraoBox = valor;
      }
    }
    const diaTexto = this.diaVencimento().trim();
    if (diaTexto) {
      const dia = Number(diaTexto);
      if (!/^\d+$/.test(diaTexto) || dia < 1 || dia > 28) {
        erros.diaVencimento = 'O vencimento deve ser do dia 1 ao dia 28.';
      } else {
        corpo.diaVencimento = dia;
      }
    }
    const tolTexto = this.tolerancia().trim();
    if (tolTexto) {
      const tol = Number(tolTexto);
      if (!/^\d+$/.test(tolTexto) || tol > 90) {
        erros.toleranciaDias = 'A tolerância deve ser de 0 a 90 dias.';
      } else {
        corpo.toleranciaDias = tol;
      }
    }
    const limTexto = this.limite().trim();
    if (limTexto) {
      const lim = Number(limTexto);
      if (!/^\d+$/.test(limTexto) || lim < 1) {
        erros.limiteReservasPendentes = 'O limite deve ser de pelo menos 1.';
      } else {
        corpo.limiteReservasPendentes = lim;
      }
    }
    const pix = this.chavePix().trim();
    if (pix.length > 77) {
      erros.chavePix = 'A chave Pix pode ter até 77 caracteres.';
    } else if (pix) {
      corpo.chavePix = pix;
    }
    const whatsapp = this.whatsapp().trim();
    if (whatsapp) {
      if (whatsapp.replace(/\D/g, '').length < 10) {
        erros.whatsappAssociacao = 'WhatsApp inválido. Use DDD e número.';
      } else {
        corpo.whatsappAssociacao = whatsapp;
      }
    }
    return { corpo, erros };
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.aviso.set(null);
    this.erroGeral.set(null);
    const { corpo, erros } = this.montar();
    this.erros.set(erros);
    if (Object.keys(erros).length > 0 || !corpo) {
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.salvando.set(true);
    try {
      this.preencher(await firstValueFrom(this.api.salvarConfiguracaoCobranca(corpo)));
      this.aviso.set('Configuração salva. Vale para os próximos lançamentos.');
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.campos) {
        this.erros.set(erro.campos as Erros);
        focarPrimeiroErro(this.host.nativeElement);
      } else {
        this.erroGeral.set(erro.mensagem);
      }
    } finally {
      this.salvando.set(false);
    }
  }
}
