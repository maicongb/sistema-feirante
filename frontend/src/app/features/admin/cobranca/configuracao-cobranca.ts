import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, ConfiguracaoCobranca, PixComValor, RegraCobranca } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { lerDinheiro, valorParaCampo } from '../../../shared/util/dinheiro';
import { focarPrimeiroErro } from '../../../shared/util/foco';

type Erros = Partial<Record<keyof ConfiguracaoCobranca, string>>;

const NOME_DO_TIPO: Record<NonNullable<PixComValor['tipoChave']>, string> = {
  ALEATORIA: 'chave aleatória',
  EMAIL: 'e-mail',
  TELEFONE: 'celular',
  CPF: 'CPF',
  CNPJ: 'CNPJ',
};

const FALTA: Record<PixComValor['pendencias'][number], string> = {
  SEM_CHAVE: 'falta a chave Pix',
  CHAVE_NAO_RECONHECIDA: 'a chave não está num formato do Pix',
  SEM_NOME: 'falta o nome do recebedor',
  SEM_CIDADE: 'falta a cidade',
};

/** Mesma regra do servidor (C-7 da F2-S8): espaços juntados, só letras, números, espaço, ponto ou hífen. */
function textoDoPix(entrada: string, tamanho: number, mensagemDeTamanho: string): { texto?: string; erro?: string } {
  const texto = entrada.trim().replace(/\s+/g, ' ');
  if (!texto) {
    return {};
  }
  if (texto.length > tamanho) {
    return { erro: mensagemDeTamanho };
  }
  if (!/^[A-Za-z0-9 .-]+$/.test(texto.normalize('NFD').replace(/\p{M}/gu, ''))) {
    return { erro: 'Use só letras, números, espaço, ponto ou hífen.' };
  }
  return { texto };
}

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
            <fieldset class="regra">
              <legend>Como a mensalidade é calculada?</legend>
              @for (opcao of regras; track opcao.valor) {
                <label>
                  <input
                    type="radio"
                    name="regra"
                    [value]="opcao.valor"
                    [checked]="regra() === opcao.valor"
                    (change)="regra.set(opcao.valor)"
                  />
                  <span>
                    <strong>{{ opcao.nome }}</strong>
                    <span class="explica">{{ opcao.explica }}</span>
                  </span>
                </label>
              }
            </fieldset>
            @if (regra() === 'MENSAL_POR_BOX') {
              <app-campo
                rotulo="Valor padrão por box (R$)"
                [(valor)]="valorPadrao"
                [erro]="erros().valorPadraoBox ?? null"
                modoDeEntrada="decimal"
                dica="Sem valor padrão não é possível gerar mensalidades."
                [maximo]="12"
                autocompletar="off"
              />
            } @else {
              <app-campo
                rotulo="Valor por feira (R$)"
                [(valor)]="valorPorFeira"
                [erro]="erros().valorPorFeira ?? null"
                modoDeEntrada="decimal"
                [dica]="
                  regra() === 'POR_DIA_E_LOCAL'
                    ? 'Vale para os lugares sem valor próprio. O valor de cada lugar fica em Dias de feira, Lugares.'
                    : 'Exemplo: R$ 32,50 por feira dá R$ 130,00 em mês de 4 quintas.'
                "
                [maximo]="12"
                autocompletar="off"
              />
            }
            <app-campo
              rotulo="Dia do vencimento, no mês seguinte (1 a 28)"
              [(valor)]="diaVencimento"
              [erro]="erros().diaVencimento ?? null"
              modoDeEntrada="numeric"
              dica="Com 10, a mensalidade de dezembro vence em 10 de janeiro. Sem o dia do vencimento não é possível gerar mensalidades."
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
              dica="O feirante copia esta chave em Mensalidades. Para o Pix com valor, use chave aleatória, e-mail, CPF, CNPJ ou celular com +55."
              [maximo]="77"
              autocompletar="off"
            />
            <app-campo
              rotulo="Nome do recebedor (como no banco)"
              [(valor)]="pixNomeRecebedor"
              [erro]="erros().pixNomeRecebedor ?? null"
              dica="Até 25 letras. É o nome que o banco mostra a quem paga."
              [maximo]="25"
              autocompletar="off"
            />
            <app-campo
              rotulo="Cidade do recebedor"
              [(valor)]="pixCidade"
              [erro]="erros().pixCidade ?? null"
              dica="Até 15 letras."
              [maximo]="15"
              autocompletar="off"
            />
            @if (pixComValor(); as pix) {
              <p class="pix-com-valor">
                <strong>Pix com valor:</strong> {{ textoPixComValor(pix) }}
              </p>
            }
            <app-campo
              rotulo="WhatsApp da associação"
              [(valor)]="whatsapp"
              [erro]="erros().whatsappAssociacao ?? null"
              modoDeEntrada="tel"
              dica="Com DDD. Para os feirantes avisarem pagamentos."
              [maximo]="20"
              autocompletar="off"
            />
            <!-- SEG-02: mudar para onde vai o dinheiro ou o WhatsApp pede a senha de quem salva. -->
            @if (mudaPagamento()) {
              <app-campo
                rotulo="Sua senha, para confirmar"
                tipo="password"
                [(valor)]="senhaAtual"
                [erro]="erros().senhaAtual ?? null"
                dica="Você mudou a chave Pix, o recebedor, a cidade ou o WhatsApp. Todas as contas da Diretoria vão ver um aviso desta mudança por 7 dias."
                autocompletar="current-password"
              />
            }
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
      box-shadow: inset 0 0 0 1px var(--feira-superficie-borda);
    }
    form {
      max-width: 560px;
    }
    .pix-com-valor {
      margin: 0;
    }
    .regra {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: 0;
      border: none;
    }
    .regra legend {
      margin-bottom: var(--feira-espaco-2);
      font-weight: 600;
    }
    .regra label {
      display: flex;
      gap: var(--feira-espaco-3);
      align-items: center;
      min-height: 48px;
    }
    .regra label > span {
      display: grid;
    }
    .regra input {
      flex: none;
      transform: scale(1.4);
      accent-color: var(--feira-primaria);
    }
    .explica {
      color: var(--feira-neutro);
      font-size: var(--feira-fonte-apoio);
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
  protected readonly pixNomeRecebedor = signal('');
  protected readonly pixCidade = signal('');
  /** FI-S5: regra de cobrança e valor por feira. O total é sempre o valor exato, sem arredondar. */
  protected readonly regra = signal<RegraCobranca>('MENSAL_POR_BOX');
  protected readonly valorPorFeira = signal('');
  protected readonly regras: { valor: RegraCobranca; nome: string; explica: string }[] = [
    { valor: 'MENSAL_POR_BOX', nome: 'Mensal por box', explica: 'Soma dos boxes de cada associado, como antes.' },
    {
      valor: 'POR_DIA',
      nome: 'Por dia de feira',
      explica: 'Valor por feira vezes as datas do mês em que a banca estava marcada. Feira cancelada não conta.',
    },
    {
      valor: 'POR_DIA_E_LOCAL',
      nome: 'Por dia e por lugar',
      explica: 'Igual ao por dia, mas cada lugar pode ter o seu valor por feira.',
    },
  ];
  /** Como o servidor vê o Pix com valor depois de carregar ou salvar (C-11 da F2-S8). */
  protected readonly pixComValor = signal<PixComValor | null>(null);
  /** SEG-02: o que está gravado no servidor, para saber se a chave Pix, o recebedor, a cidade ou o WhatsApp mudam. */
  private readonly gravado = signal<ConfiguracaoCobranca | null>(null);
  protected readonly senhaAtual = signal('');
  protected readonly mudaPagamento = computed(() => {
    const c = this.gravado();
    const igual = (campo: string, gravado: string | undefined) => campo.trim() === (gravado ?? '').trim();
    return (
      c !== null &&
      !(
        igual(this.chavePix(), c.chavePix) &&
        igual(this.pixNomeRecebedor(), c.pixNomeRecebedor) &&
        igual(this.pixCidade(), c.pixCidade) &&
        igual(this.whatsapp(), c.whatsappAssociacao)
      )
    );
  });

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
    this.gravado.set(c);
    this.senhaAtual.set('');
    this.valorPadrao.set(c.valorPadraoBox === undefined ? '' : valorParaCampo(c.valorPadraoBox));
    this.diaVencimento.set(c.diaVencimento === undefined ? '' : String(c.diaVencimento));
    this.tolerancia.set(String(c.toleranciaDias));
    this.chavePix.set(c.chavePix ?? '');
    this.whatsapp.set(c.whatsappAssociacao ?? '');
    this.limite.set(String(c.limiteReservasPendentes));
    this.pixNomeRecebedor.set(c.pixNomeRecebedor ?? '');
    this.pixCidade.set(c.pixCidade ?? '');
    this.pixComValor.set(c.pixComValor ?? null);
    this.regra.set(c.regraCobranca ?? 'MENSAL_POR_BOX');
    this.valorPorFeira.set(c.valorPorFeira === undefined || c.valorPorFeira === null ? '' : valorParaCampo(c.valorPorFeira));
  }

  protected textoPixComValor(pix: PixComValor): string {
    if (pix.ativo) {
      return `Ligado. A chave vai no código como ${NOME_DO_TIPO[pix.tipoChave ?? 'ALEATORIA']}: ${pix.chaveNoCodigo ?? ''}.`;
    }
    const faltas = pix.pendencias.map((p) => FALTA[p]);
    const lista = faltas.length > 1 ? `${faltas.slice(0, -1).join(', ')} e ${faltas[faltas.length - 1]}` : faltas[0];
    return `Desligado: ${lista}.`;
  }

  /** Confere o que dá para conferir no aparelho; o servidor repete as mesmas regras. */
  private montar(): { corpo?: ConfiguracaoCobranca; erros: Erros } {
    const erros: Erros = {};
    const corpo: ConfiguracaoCobranca = {
      toleranciaDias: 15,
      limiteReservasPendentes: 3,
      regraCobranca: this.regra(),
    };

    const valorTexto = this.valorPadrao().trim();
    if (valorTexto) {
      const valor = lerDinheiro(valorTexto);
      if (valor === null || valor <= 0) {
        erros.valorPadraoBox = 'Informe um valor maior que zero, como 120,00.';
      } else {
        corpo.valorPadraoBox = valor;
      }
    }
    const porFeiraTexto = this.valorPorFeira().trim();
    if (porFeiraTexto) {
      const valor = lerDinheiro(porFeiraTexto);
      if (valor === null || valor <= 0) {
        erros.valorPorFeira = 'Informe um valor maior que zero, como 32,50.';
      } else {
        corpo.valorPorFeira = valor;
      }
    } else if (this.regra() !== 'MENSAL_POR_BOX') {
      erros.valorPorFeira = 'Informe o valor por feira para cobrar por dia de feira.';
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
    const nome = textoDoPix(this.pixNomeRecebedor(), 25, 'O nome do recebedor pode ter até 25 caracteres.');
    if (nome.erro) {
      erros.pixNomeRecebedor = nome.erro;
    } else if (nome.texto) {
      corpo.pixNomeRecebedor = nome.texto;
    }
    const cidade = textoDoPix(this.pixCidade(), 15, 'A cidade pode ter até 15 caracteres.');
    if (cidade.erro) {
      erros.pixCidade = cidade.erro;
    } else if (cidade.texto) {
      corpo.pixCidade = cidade.texto;
    }
    const whatsapp = this.whatsapp().trim();
    if (whatsapp) {
      if (whatsapp.replace(/\D/g, '').length < 10) {
        erros.whatsappAssociacao = 'WhatsApp inválido. Use DDD e número.';
      } else {
        corpo.whatsappAssociacao = whatsapp;
      }
    }
    if (this.mudaPagamento()) {
      if (!this.senhaAtual()) {
        erros.senhaAtual = 'Digite a sua senha para confirmar esta mudança.';
      } else {
        corpo.senhaAtual = this.senhaAtual();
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
