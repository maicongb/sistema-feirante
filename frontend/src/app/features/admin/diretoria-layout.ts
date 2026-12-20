import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { SessaoService } from '../../core/auth/sessao.service';
import { ApiService, MudancaSensivel } from '../../core/http/api.service';
import { Botao } from '../../shared/ui/botao';
import { FaixaAviso } from '../../shared/ui/faixa-aviso';
import { Icone } from '../../shared/ui/icone';
import { Marca, NOME_DA_FEIRA } from '../../shared/ui/marca';
import { formatarDataHora } from '../../shared/util/data';

const NOME_DO_CAMPO: Record<MudancaSensivel['campos'][number], string> = {
  chavePix: 'a chave Pix',
  pixNomeRecebedor: 'o nome do recebedor do Pix',
  pixCidade: 'a cidade do Pix',
  whatsappAssociacao: 'o WhatsApp da associação',
};

/** "a chave Pix e o WhatsApp da associação mudaram em 14/12/2026 às 10:32". */
export function textoDaMudanca(m: MudancaSensivel): string {
  const nomes = m.campos.map((c) => NOME_DO_CAMPO[c]);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
  const verbo = nomes.length > 1 ? 'mudaram' : 'mudou';
  return `${lista.charAt(0).toUpperCase()}${lista.slice(1)} ${verbo} em ${formatarDataHora(m.quando)}.`;
}

/** Moldura das telas da Diretoria: título, menu (S2), "Minha conta" (F2-S1) e saída. Mesmos tokens, mais espaço a partir de 1024 px. */
@Component({
  selector: 'app-diretoria-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Botao, FaixaAviso, Icone, Marca, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <!-- UX-012: primeiro item da tela; só aparece ao receber foco. Pula cabeçalho e menu (WCAG 2.4.1). -->
    <a class="pular" href="#conteudo" (click)="irParaOConteudo($event)">Ir para o conteúdo</a>
    <header class="barra">
      <app-marca [sobreEscuro]="true">
        <span><strong class="titulo">Diretoria</strong> <span class="feira">· {{ nomeDaFeira }}</span></span>
      </app-marca>
      <div class="conta">
        @if (!pendente()) {
          <a appBotao variante="secundario" routerLink="/diretoria/minha-conta">Minha conta</a>
        }
        <button appBotao variante="secundario" type="button" (click)="sair()">
          <app-icone nome="sair" /> Sair
        </button>
      </div>
    </header>
    <div class="toldo-fundo" aria-hidden="true"><div class="toldo"></div></div>
    <!-- F2-S1: com a troca de senha pendente, sem menu; só "Sair" fica disponível. -->
    @if (!pendente()) {
    <nav class="menu" aria-label="Diretoria">
      <!-- Na ordem em que a Diretoria cadastra: primeiro o lugar, depois os dias, os boxes e só então os associados. -->
      <a routerLink="/diretoria/lugares" routerLinkActive="ativo" ariaCurrentWhenActive="page">Lugares</a>
      <a routerLink="/diretoria/feira" routerLinkActive="ativo" ariaCurrentWhenActive="page">Dias de feira</a>
      <a routerLink="/diretoria/setores" routerLinkActive="ativo" ariaCurrentWhenActive="page">Setores e boxes</a>
      <a routerLink="/diretoria/associados" routerLinkActive="ativo" ariaCurrentWhenActive="page">Associados</a>
      <a routerLink="/diretoria/cobranca" routerLinkActive="ativo" ariaCurrentWhenActive="page">Cobrança</a>
      <a routerLink="/diretoria/comunicados" routerLinkActive="ativo" ariaCurrentWhenActive="page">Comunicados</a>
      <a routerLink="/diretoria/categorias" routerLinkActive="ativo" ariaCurrentWhenActive="page">Categorias</a>
      <a routerLink="/diretoria/contas" routerLinkActive="ativo" ariaCurrentWhenActive="page">Contas</a>
    </nav>
    }
    <!-- SEG-02: toda conta da Diretoria vê, por 7 dias, que o destino do Pix ou o WhatsApp mudou. Não dá para fechar. -->
    @if (mudancas().length > 0) {
      <div class="mudancas">
        <app-faixa-aviso variante="alerta">
          @for (m of mudancas(); track m.quando) {
            <span class="linha">{{ textoDaMudanca(m) }}</span>
          }
          <span class="linha">
            Se ninguém da Diretoria combinou isso, troque as senhas e confira em
            <a routerLink="/diretoria/cobranca/configuracao">Configuração da cobrança</a>.
          </span>
        </app-faixa-aviso>
      </div>
    }
    <router-outlet />
  `,
  styles: `
    .pular {
      position: absolute;
      top: var(--feira-espaco-2);
      left: var(--feira-espaco-2);
      z-index: 20;
      padding: var(--feira-espaco-3) var(--feira-espaco-4);
      border-radius: var(--feira-raio);
      background: var(--feira-fundo);
      color: var(--feira-primaria);
      font-weight: 700;
      transform: translateY(-300%);
    }
    .pular:focus {
      transform: none;
    }
    /* Fica sobre o cabeçalho escuro: anel amarelo, como no resto da barra (UX-003). */
    .pular:focus-visible {
      outline-color: var(--feira-destaque);
    }
    .barra {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--feira-espaco-3);
      padding: var(--feira-espaco-2) var(--feira-espaco-4);
      background: var(--feira-marca);
      color: var(--feira-sobre-marca);
    }
    .titulo {
      font-family: var(--feira-fonte-marca);
      font-size: var(--feira-fonte-secao);
      font-weight: 900;
    }
    .feira {
      font-size: var(--feira-fonte-apoio);
    }
    /* No cabeçalho escuro, os botões viram contorno creme. */
    .barra [appBotao] {
      background: transparent;
      border-color: var(--feira-sobre-marca);
      color: var(--feira-sobre-marca);
    }
    .barra :focus-visible {
      outline-color: var(--feira-destaque);
    }
    .toldo-fundo {
      background: var(--feira-marca);
    }
    .conta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      justify-content: flex-end;
    }
    .menu {
      display: flex;
      flex-wrap: wrap;
      gap: var(--feira-espaco-2);
      padding: var(--feira-espaco-1) var(--feira-espaco-4) var(--feira-espaco-2);
      border-bottom: 1px solid var(--feira-superficie-borda);
    }
    .menu a {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0 var(--feira-espaco-3);
      border-radius: var(--feira-raio-pilula);
      color: var(--feira-texto);
      font-weight: 600;
      text-decoration: none;
    }
    .mudancas {
      padding: var(--feira-espaco-2) var(--feira-espaco-4) 0;
    }
    .mudancas .linha {
      display: block;
    }
    /* Item atual: pílula verde preenchida, mais forte, além do aria-current; nunca só pela cor. */
    .menu a.ativo {
      background: var(--feira-primaria);
      color: var(--feira-sobre-primaria);
      font-weight: 800;
    }
  `,
})
export class DiretoriaLayout {
  private readonly sessoes = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  protected readonly nomeDaFeira = NOME_DA_FEIRA;
  protected readonly pendente = computed(() => this.sessoes.sessao()?.deveTrocarPin === true);
  protected readonly mudancas = signal<MudancaSensivel[]>([]);
  protected readonly textoDaMudanca = textoDaMudanca;

  constructor() {
    // Lê de novo a cada troca de tela: quem acabou de salvar a configuração já vê o aviso.
    this.buscarMudancas();
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.buscarMudancas());
  }

  private buscarMudancas(): void {
    if (this.pendente()) {
      this.mudancas.set([]);
      return;
    }
    this.api.mudancasRecentesDoPagamento().subscribe({
      next: (lista) => this.mudancas.set(lista.slice(0, 3)),
      // Sem rede, o aviso que já estava continua; não há o que mostrar de novo.
      error: () => undefined,
    });
  }

  /** Leva o foco ao <main> da tela atual, sem mexer na URL. */
  protected irParaOConteudo(evento: Event): void {
    evento.preventDefault();
    const principal = document.querySelector<HTMLElement>('main');
    if (principal) {
      principal.setAttribute('tabindex', '-1');
      principal.focus();
    }
  }

  protected sair(): void {
    this.sessoes.sair();
    void this.router.navigateByUrl('/diretoria/entrar');
  }
}
