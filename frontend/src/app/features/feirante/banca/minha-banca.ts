import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AoVivo } from '../../../core/ao-vivo/ao-vivo';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ApiService, MinhaBanca as DadosDaBanca, MotivoOculta } from '../../../core/http/api.service';
import { paraErroApi } from '../../../core/http/erro-api';
import { ArmazenamentoLocal, CHAVE_BANCA } from '../../../core/offline/armazenamento-local';
import { AtualizadoEm } from '../../../shared/ui/atualizado-em';
import { Botao } from '../../../shared/ui/botao';
import { Campo } from '../../../shared/ui/campo';
import { CampoFoto } from '../../../shared/ui/campo-foto';
import { CampoTelefone } from '../../../shared/ui/campo-telefone';
import { FaixaAviso } from '../../../shared/ui/faixa-aviso';
import { AvisosDeReserva } from './avisos-de-reserva';
import { formatarDataHora } from '../../../shared/util/data';
import { focarPrimeiroErro } from '../../../shared/util/foco';
import { formatarTelefoneGuardado } from '../../../shared/util/telefone';

/** Sem o canal ao vivo (4G ruim, proxy que corta), a tela se atualiza sozinha neste intervalo. */
const CONSULTA_DA_BANCA_MS = 10_000;

export const SEM_CONEXAO_PARA_SALVAR = 'Sem conexão. Para salvar é preciso internet.';

const MOTIVOS: Record<MotivoOculta, string> = {
  SUSPENSO: 'Sua banca não aparece na vitrine enquanto o cadastro estiver suspenso.',
  INADIMPLENTE: 'Sua banca não aparece na vitrine enquanto houver pendência com a associação. Fale com a Diretoria.',
  SEM_PRODUTOS: 'Cadastre um produto para sua banca aparecer na vitrine.',
};

/**
 * T-F4: nome, descrição e WhatsApp comercial da banca (US-26), e se ela aparece na vitrine. Mostra também o Pix da
 * banca, que se cadastra noutra tela, com o PIN (docs/pix-da-banca.md).
 */
@Component({
  selector: 'app-minha-banca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtualizadoEm, AvisosDeReserva, Botao, Campo, CampoFoto, CampoTelefone, FaixaAviso, RouterLink],
  template: `
    <main class="tela">
      <h1>Minha banca</h1>
      @if (guardadoEm(); as momento) {
        <app-atualizado-em [momento]="momento" />
      }
      @if (banca(); as b) {
        @if (b.visivelNaVitrine) {
          <app-faixa-aviso variante="sucesso">Sua banca aparece na vitrine.</app-faixa-aviso>
        } @else if (b.motivoOculta) {
          <app-faixa-aviso variante="alerta">{{ motivo(b.motivoOculta) }}</app-faixa-aviso>
        }
        @if (mudouEmOutroAparelho()) {
          <div role="status">
            <app-faixa-aviso variante="alerta">
              Estes dados mudaram em outro aparelho. Salvar aqui vale a sua versão.
            </app-faixa-aviso>
          </div>
        }
        @if (b.primeiraAbertura && !salva()) {
          <app-faixa-aviso variante="info">Este nome aparece na vitrine. Troque se quiser.</app-faixa-aviso>
        }
        <form (submit)="salvar($event)" novalidate>
          <app-campo rotulo="Nome da banca" [(valor)]="nome" [maximo]="60" [erro]="erros()['nome'] ?? null" />
          <app-campo
            rotulo="Descrição (opcional)"
            [(valor)]="descricao"
            [linhas]="3"
            [maximo]="300"
            dica="O que você vende. Até 300 letras."
            [erro]="erros()['descricao'] ?? null"
          />
          <app-campo-telefone
            rotulo="WhatsApp da banca (opcional)"
            [(valor)]="whatsapp"
            [erro]="erros()['whatsappComercial'] ?? null"
          />
          @if (aviso(); as texto) {
            <app-faixa-aviso variante="sucesso">{{ texto }}</app-faixa-aviso>
          }
          @if (erro(); as mensagem) {
            <app-faixa-aviso [variante]="semConexao() ? 'offline' : 'erro'">{{ mensagem }}</app-faixa-aviso>
          }
          <div class="tela__acoes">
            <button appBotao variante="principal" type="submit" [carregando]="salvando()" textoCarregando="Salvando...">Salvar</button>
          </div>
        </form>
        <app-campo-foto
          rotulo="Foto da banca"
          [fotoId]="b.fotoId"
          [carregar]="carregarFoto"
          [enviar]="enviarFoto"
          [apagar]="apagarFoto"
          (trocou)="fotoTrocada($event)"
        />
        <section class="pix" aria-labelledby="pix-titulo">
          <h2 id="pix-titulo">Pix da banca</h2>
          @if (b.pix; as pix) {
            <p class="chave" aria-label="Chave Pix">{{ pix.chave }}</p>
            <p class="apoio">{{ pix.titular }} · {{ pix.cidade }}</p>
          } @else {
            <p class="apoio">Cadastre sua chave Pix para o cliente pagar a reserva pelo app do banco.</p>
          }
          @if (b.pixAlteradoEm; as momento) {
            <p class="apoio">
              Chave alterada em {{ dataHora(momento) }}. Se não foi você, troque o PIN e fale com a Diretoria.
            </p>
          }
          <a appBotao variante="secundario" routerLink="/minha-banca/pix">
            {{ b.pix ? 'Trocar chave Pix' : 'Cadastrar chave Pix' }}
          </a>
        </section>
        <app-avisos-de-reserva />
        <a appBotao variante="secundario" routerLink="/minha-banca/boxes">Posição dos meus boxes no mapa</a>
        <a appBotao variante="secundario" routerLink="/minha-banca/cartaz">Cartaz da banca</a>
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
    .pix {
      display: grid;
      gap: var(--feira-espaco-2);
    }
    .chave {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
  `,
})
export class MinhaBanca {
  private readonly api = inject(ApiService);
  private readonly armazenamento = inject(ArmazenamentoLocal);
  private readonly sessoes = inject(SessaoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly banca = signal<DadosDaBanca | null>(null);
  /** Momento da cópia do aparelho, quando a tela mostra dado salvo (sem conexão). */
  protected readonly guardadoEm = signal<Date | null>(null);
  protected readonly nome = signal('');
  protected readonly descricao = signal('');
  protected readonly whatsapp = signal('');
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly semConexao = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly salva = signal(false);
  /** Outro aparelho mudou nome, descrição ou WhatsApp enquanto este formulário estava mexido: nada foi trocado. */
  protected readonly mudouEmOutroAparelho = signal(false);
  protected readonly motivo = (m: MotivoOculta) => MOTIVOS[m];
  protected readonly dataHora = formatarDataHora;
  private readonly associadoId = computed(() => this.sessoes.associadoId());
  /** Foto da banca (F2-S3): só com conexão, fora da fila de escrita (DF-7). */
  protected readonly carregarFoto = () => this.api.fotoDaBanca();
  protected readonly enviarFoto = (foto: Blob) => this.api.enviarFotoDaBanca(foto);
  protected readonly apagarFoto = () => this.api.removerFotoDaBanca();

  constructor() {
    void this.carregar();
    // Ao vivo: outro aparelho do mesmo feirante mudou algo (foto, Pix, dados); a tela busca de novo, sem piscar.
    const canal = inject(AoVivo).abrir({
      url: '/api/v1/feirante/banca/eventos',
      comToken: true,
      deveBuscar: (evento) => evento === 'banca-do-feirante-mudou',
      aoBuscar: () => void this.atualizarEmSilencio(),
      consultaMs: CONSULTA_DA_BANCA_MS,
    });
    inject(DestroyRef).onDestroy(() => canal.fechar());
  }

  /**
   * Busca a banca de novo sem "Carregando..." e sem erro na tela. Foto, Pix e situação na vitrine se atualizam sempre;
   * nome, descrição e WhatsApp só se o formulário não foi mexido, para nunca apagar o que a pessoa está digitando.
   */
  private async atualizarEmSilencio(): Promise<void> {
    const atual = this.banca();
    if (atual === null || this.guardadoEm() !== null || this.salvando()) {
      return; // primeira carga ainda não feita, tela mostrando cópia do aparelho, ou salvando agora
    }
    try {
      const b = await firstValueFrom(this.api.minhaBanca());
      const dono = this.associadoId();
      const mexido =
        this.nome() !== atual.nome ||
        this.descricao() !== (atual.descricao ?? '') ||
        this.whatsapp() !== (atual.whatsappComercial ? formatarTelefoneGuardado(atual.whatsappComercial) : '');
      if (mexido) {
        const diferente =
          b.nome !== atual.nome ||
          (b.descricao ?? '') !== (atual.descricao ?? '') ||
          (b.whatsappComercial ?? '') !== (atual.whatsappComercial ?? '');
        this.banca.set(b);
        if (diferente) {
          this.mudouEmOutroAparelho.set(true);
        }
      } else {
        this.mostrar(b, null);
      }
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_BANCA, { associadoId: dono, valor: b, gravadoEm: Date.now() });
      }
    } catch {
      // Sem rede ou erro passageiro: a tela segue com o que tem, e o próximo aviso tenta de novo.
    }
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    this.semConexao.set(false);
    try {
      const b = await firstValueFrom(this.api.minhaBanca());
      this.mostrar(b, null);
      const dono = this.associadoId();
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_BANCA, { associadoId: dono, valor: b, gravadoEm: Date.now() });
      }
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        const guardado = await this.armazenamento.lerDado<DadosDaBanca>(CHAVE_BANCA);
        if (guardado && guardado.associadoId === this.associadoId()) {
          this.mostrar(guardado.valor, new Date(guardado.gravadoEm));
          return;
        }
        this.semConexao.set(true);
        this.erro.set('Sem conexão. Tente novamente.');
        return;
      }
      this.erro.set(erro.mensagem);
    }
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) {
      return;
    }
    this.aviso.set(null);
    this.erro.set(null);
    this.semConexao.set(false);
    if (!this.nome().trim()) {
      this.erros.set({ nome: 'Informe o nome da banca.' });
      focarPrimeiroErro(this.host.nativeElement);
      return;
    }
    this.erros.set({});
    this.salvando.set(true);
    try {
      const b = await firstValueFrom(this.api.salvarBanca(this.nome().trim(), this.descricao(), this.whatsapp()));
      this.mostrar(b, null);
      this.salva.set(true);
      this.aviso.set('Banca salva.');
      const dono = this.associadoId();
      if (dono !== null) {
        await this.armazenamento.gravarDado(CHAVE_BANCA, { associadoId: dono, valor: b, gravadoEm: Date.now() });
      }
    } catch (e) {
      const erro = paraErroApi(e);
      if (erro.semConexao) {
        this.semConexao.set(true);
        this.erro.set(SEM_CONEXAO_PARA_SALVAR);
      } else if (erro.campos) {
        this.erros.set(erro.campos);
        focarPrimeiroErro(this.host.nativeElement);
      } else {
        this.erro.set(erro.mensagem);
      }
    } finally {
      this.salvando.set(false);
    }
  }

  /** Guarda o `fotoId` novo na tela e na cópia do aparelho, sem mexer no que está sendo digitado. */
  protected async fotoTrocada(fotoId: string | null): Promise<void> {
    const atual = this.banca();
    if (!atual) {
      return;
    }
    const b = { ...atual, fotoId };
    this.banca.set(b);
    const dono = this.associadoId();
    if (dono !== null && !this.guardadoEm()) {
      await this.armazenamento.gravarDado(CHAVE_BANCA, { associadoId: dono, valor: b, gravadoEm: Date.now() });
    }
  }

  private mostrar(b: DadosDaBanca, guardadoEm: Date | null): void {
    this.mudouEmOutroAparelho.set(false);
    this.banca.set(b);
    this.guardadoEm.set(guardadoEm);
    this.nome.set(b.nome);
    this.descricao.set(b.descricao ?? '');
    this.whatsapp.set(b.whatsappComercial ? formatarTelefoneGuardado(b.whatsappComercial) : '');
  }
}
