import { Injectable, Injector, inject, signal } from '@angular/core';
import type { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';
import { ApiService } from '../http/api.service';
import { paraErroApi } from '../http/erro-api';

/** Só o endereço deste aparelho no serviço de push, para o "Sair" tirá-lo do servidor sem esperar o navegador. */
export const CHAVE_ENDERECO_DO_AVISO = 'feira.aviso.endereco';

export type EstadoDoAviso =
  | 'carregando'
  /** Sem suporte, sem service worker (modo de desenvolvimento) ou desligado no servidor: o cartão não aparece. */
  | 'indisponivel'
  /** iPhone só recebe aviso com o app instalado na tela inicial. */
  | 'instalar-no-iphone'
  | 'sem-conexao'
  | 'bloqueado'
  | 'desligado'
  | 'ligado';

/**
 * Aviso de reserva nova no celular, com o app fechado (Web Push). O service worker do Angular mostra a notificação
 * e abre as reservas ao toque; aqui ficam só a autorização, a inscrição no servidor e o teste. Num celular
 * compartilhado, "Sair" tira este aparelho da conta, para o feirante seguinte não receber os avisos do anterior.
 */
@Injectable({ providedIn: 'root' })
export class AvisoNoCelular {
  private readonly api = inject(ApiService);
  private readonly injetor = inject(Injector);
  private readonly sessoes = inject(SessaoService);
  private sw: SwPush | null = null;
  private chavePublica: string | null = null;

  readonly estado = signal<EstadoDoAviso>('carregando');
  /** Resultado da última ação, para a tela anunciar. */
  readonly mensagem = signal<string | null>(null);
  readonly ocupado = signal(false);

  constructor() {
    this.sessoes.antesDeSair((token) => this.tirarEsteAparelho(token));
  }

  /** Descobre o que este aparelho consegue e se já está ligado. Chamado ao abrir o cartão. */
  async carregar(): Promise<void> {
    this.mensagem.set(null);
    this.estado.set('carregando');
    if (ehIphoneForaDaTelaInicial()) {
      this.estado.set('instalar-no-iphone');
      return;
    }
    if (!('Notification' in globalThis) || !('PushManager' in globalThis)) {
      this.estado.set('indisponivel');
      return;
    }
    const sw = await this.servico();
    if (!sw?.isEnabled) {
      this.estado.set('indisponivel');
      return;
    }
    try {
      this.chavePublica = (await firstValueFrom(this.api.chaveDoAvisoNoCelular())).chavePublica;
    } catch (e) {
      const erro = paraErroApi(e);
      this.estado.set(erro.semConexao ? 'sem-conexao' : 'indisponivel');
      return;
    }
    if (Notification.permission === 'denied') {
      this.estado.set('bloqueado');
      return;
    }
    const existente = await firstValueFrom(sw.subscription).catch(() => null);
    if (existente && Notification.permission === 'granted') {
      this.estado.set('ligado');
      // Garante que o servidor tem este aparelho na conta de quem está logado agora (celular emprestado).
      void this.registrar(existente).catch(() => undefined);
      return;
    }
    this.estado.set('desligado');
  }

  async ativar(): Promise<void> {
    const sw = this.sw;
    if (!sw || !this.chavePublica || this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.mensagem.set(null);
    try {
      const inscricao = await sw.requestSubscription({ serverPublicKey: this.chavePublica });
      await this.registrar(inscricao);
      this.estado.set('ligado');
      this.mensagem.set('Avisos ativados neste aparelho. Toque em "Enviar aviso de teste" para conferir.');
    } catch (e) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        this.estado.set('bloqueado');
      } else if (e instanceof Error && e.name === 'NotAllowedError') {
        this.mensagem.set('Você não permitiu os avisos. Toque em "Ativar avisos" e escolha Permitir.');
      } else {
        this.mensagem.set(paraErroApi(e).mensagem);
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  async desativar(): Promise<void> {
    const sw = this.sw;
    if (!sw || this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.mensagem.set(null);
    try {
      const atual = await firstValueFrom(sw.subscription).catch(() => null);
      if (atual) {
        await firstValueFrom(this.api.removerAvisoNoCelular(atual.endpoint));
      }
      await sw.unsubscribe().catch(() => undefined);
      apagarEndereco();
      this.estado.set('desligado');
      this.mensagem.set('Avisos desativados neste aparelho.');
    } catch (e) {
      this.mensagem.set(paraErroApi(e).mensagem);
    } finally {
      this.ocupado.set(false);
    }
  }

  async testar(): Promise<void> {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.mensagem.set(null);
    try {
      await firstValueFrom(this.api.testarAvisoNoCelular());
      this.mensagem.set('Aviso de teste enviado. Ele deve chegar em alguns segundos.');
    } catch (e) {
      this.mensagem.set(paraErroApi(e).mensagem);
    } finally {
      this.ocupado.set(false);
    }
  }

  private async registrar(inscricao: PushSubscription): Promise<void> {
    const { endpoint, keys } = inscricao.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    if (!endpoint || !keys?.p256dh || !keys.auth) {
      throw new Error('Inscrição incompleta.');
    }
    await firstValueFrom(this.api.inscreverAvisoNoCelular(endpoint, keys.p256dh, keys.auth));
    guardarEndereco(endpoint);
  }

  /** Carrega a classe do service worker só quando alguém abre o cartão, para não pesar no JS inicial. */
  private async servico(): Promise<SwPush | null> {
    if (this.sw) {
      return this.sw;
    }
    try {
      const { SwPush } = await import('@angular/service-worker');
      this.sw = this.injetor.get(SwPush, null);
    } catch {
      this.sw = null;
    }
    return this.sw;
  }

  /**
   * "Sair": tira o aparelho da conta enquanto o token ainda vale (a chamada segue mesmo com a página fechando) e
   * cancela a inscrição no navegador. Sem rede, o servidor tira o aparelho no próximo aviso que o serviço de push
   * recusar, ou quando outro feirante ativar os avisos neste mesmo celular.
   */
  private tirarEsteAparelho(token: string): void {
    const endereco = lerEndereco();
    apagarEndereco();
    if (endereco && typeof fetch !== 'undefined') {
      void fetch('/api/v1/feirante/push/inscricao/remocao', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ endpoint: endereco }),
      }).catch(() => undefined);
    }
    void this.sw?.unsubscribe().catch(() => undefined);
    this.estado.set('carregando');
    this.mensagem.set(null);
  }
}

function ehIphoneForaDaTelaInicial(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const instalado =
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !instalado;
}

function guardarEndereco(endereco: string): void {
  try {
    localStorage.setItem(CHAVE_ENDERECO_DO_AVISO, endereco);
  } catch {
    /* sem armazenamento: o servidor ainda limpa quando o serviço de push recusar */
  }
}

function lerEndereco(): string | null {
  try {
    return localStorage.getItem(CHAVE_ENDERECO_DO_AVISO);
  } catch {
    return null;
  }
}

function apagarEndereco(): void {
  try {
    localStorage.removeItem(CHAVE_ENDERECO_DO_AVISO);
  } catch {
    /* ignorado */
  }
}
