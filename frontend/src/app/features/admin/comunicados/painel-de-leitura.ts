import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, NaoLeuComunicado, PainelDeLeitura as Painel } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { Botao } from '../../../shared/ui/botao';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { Icone } from '../../../shared/ui/icone';
import { apenasDigitos, formatarTelefoneGuardado } from '../../../shared/util/telefone';

/** C-10 (S8 R-5): sempre à vista no painel. */
export const O_QUE_E_LIDO =
  '“Lido” quer dizer que a pessoa abriu o comunicado no app. Não quer dizer que ela entendeu ou concordou. ' +
  'Quem abriu sem internet aparece como lido quando o celular volta a se conectar.';

/** C-3: vencido ou retirado não aparece mais no app, então não há botão de WhatsApp. */
export const FORA_DO_APP = 'Este comunicado não aparece mais no app dos associados.';

/** C-6: mensagem curta, com o primeiro nome e o título, sem o texto do comunicado. */
export function mensagemParaChamar(nome: string, titulo: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? '';
  return `Olá, ${primeiro}! A Diretoria publicou o comunicado “${titulo}” no app da feira. Quando puder, abra em Comunicados.`;
}

export function linkParaChamar(pessoa: NaoLeuComunicado, titulo: string): string {
  return `https://wa.me/${apenasDigitos(pessoa.telefone)}?text=${encodeURIComponent(mensagemParaChamar(pessoa.nome, titulo))}`;
}

/**
 * F2-S10 (US-52): o painel "Leitura" de um comunicado interno, aberto dentro do item da T-A10. Carrega ao abrir e
 * com "Atualizar" (C-9); não grava nada (C-7). Só a Diretoria chega aqui: o endereço da API é do prefixo /admin.
 */
@Component({
  selector: 'app-painel-de-leitura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, Icone],
  template: `
    <section class="painel" [attr.aria-labelledby]="'leitura-' + comunicadoId()">
      <h3 [id]="'leitura-' + comunicadoId()">Leitura</h3>
      @if (erro(); as mensagem) {
        <app-faixa-aviso variante="erro">{{ mensagem }}</app-faixa-aviso>
        <button appBotao variante="secundario" type="button" (click)="carregar()">Tentar de novo</button>
      } @else if (painel(); as p) {
        <p class="contagem">Lido por {{ p.lidos }} de {{ p.total }} associados</p>
        <p class="apoio">{{ oQueELido }}</p>
        @if (p.situacao !== 'VIGENTE') {
          <app-faixa-aviso variante="info">{{ foraDoApp }}</app-faixa-aviso>
        }
        @if (p.naoLeram.length === 0) {
          <p>Todos os associados já abriram este comunicado.</p>
        } @else {
          <p class="subtitulo">Ainda não abriram ({{ p.naoLeram.length }}):</p>
          <ul class="pessoas">
            @for (pessoa of p.naoLeram; track pessoa.associadoId) {
              <li class="pessoa">
                <span class="nome">{{ pessoa.nome }}</span>
                <span class="apoio">{{ telefone(pessoa.telefone) }}</span>
                @if (p.situacao === 'VIGENTE') {
                  <a
                    appBotao
                    variante="secundario"
                    [href]="link(pessoa, p.titulo)"
                    target="_blank"
                    rel="noopener noreferrer"
                    [attr.aria-label]="'Chamar ' + pessoa.nome + ' no WhatsApp'"
                  >
                    <app-icone nome="conversa" /> Chamar no WhatsApp
                  </a>
                }
              </li>
            }
          </ul>
        }
        <button appBotao variante="secundario" type="button" [carregando]="carregando()" textoCarregando="Atualizando..." (click)="carregar()">
          Atualizar
        </button>
      } @else {
        <p class="apoio" role="status">Carregando...</p>
      }
    </section>
  `,
  styles: `
    .painel {
      display: grid;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-3);
      border: var(--feira-borda-controle) solid var(--feira-borda);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
    }
    h3 {
      font-size: var(--feira-fonte-corpo);
    }
    .contagem {
      font-weight: 700;
    }
    .subtitulo {
      font-weight: 600;
    }
    .pessoas {
      display: grid;
      gap: var(--feira-espaco-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .pessoa {
      display: grid;
      gap: var(--feira-espaco-1);
      padding-bottom: var(--feira-espaco-2);
      border-bottom: 1px solid var(--feira-borda);
    }
    .nome {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
  `,
})
export class PainelDeLeitura implements OnInit {
  private readonly api = inject(ApiService);

  readonly comunicadoId = input.required<number>();

  protected readonly oQueELido = O_QUE_E_LIDO;
  protected readonly foraDoApp = FORA_DO_APP;
  protected readonly telefone = formatarTelefoneGuardado;
  protected readonly link = linkParaChamar;

  protected readonly painel = signal<Painel | null>(null);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);

  ngOnInit(): void {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    if (this.carregando()) {
      return;
    }
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.painel.set(await firstValueFrom(this.api.painelDeLeitura(this.comunicadoId())));
    } catch (e) {
      const erro = paraErroApi(e);
      this.painel.set(null);
      this.erro.set(erro.codigo === 'COMUNICADO_NAO_ENCONTRADO' ? 'Este comunicado não existe mais.' : erro.mensagem);
    } finally {
      this.carregando.set(false);
    }
  }
}
