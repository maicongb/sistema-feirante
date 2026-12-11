import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { SwUpdate } from '@angular/service-worker';

/** Chave só de preferência (não é dado pessoal): sobrevive ao "Sair", porque é do aparelho, não da pessoa. */
export const CHAVE_CONVITE_DISPENSADO = 'feira.instalar.dispensado';

interface EventoDeInstalacao extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Instalação e atualização do PWA (S9, Arquitetura 5.1; RNF-PWA-01 e 02).
 *
 * O navegador dispara `beforeinstallprompt` uma vez, cedo; por isso o serviço nasce na inicialização do app
 * (ver `provideAppInitializer` em app.config.ts) e guarda o evento até a pessoa tocar em "Instalar".
 * Quando o service worker baixa uma versão nova, avisa e deixa a pessoa escolher o momento de atualizar:
 * recarregar no meio de uma ação perderia o que está na tela.
 */
@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly injetor = inject(Injector);
  private atualizacoes: SwUpdate | null = null;
  private convite: EventoDeInstalacao | null = null;

  /** Há um convite de instalação guardado e a pessoa ainda não dispensou. */
  readonly podeInstalar = signal(false);
  /** O service worker baixou uma versão nova, pronta para usar. */
  readonly versaoNova = signal(false);

  /** Há algum aviso a mostrar (convite ou versão nova). */
  readonly temAviso = computed(() => this.podeInstalar() || this.versaoNova());

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        this.convite = e as EventoDeInstalacao;
        this.podeInstalar.set(!this.dispensado());
      });
      window.addEventListener('appinstalled', () => {
        this.convite = null;
        this.podeInstalar.set(false);
      });
    }
    // A classe de atualização só é carregada depois do primeiro desenho, para não pesar no JS inicial (RNF-PWA-04).
    void import('@angular/service-worker').then(({ SwUpdate }) => {
      let sw: SwUpdate | null = null;
      try {
        sw = this.injetor.get(SwUpdate, null);
      } catch {
        return; // o app já foi encerrado
      }
      if (!sw?.isEnabled) {
        return;
      }
      this.atualizacoes = sw;
      sw.versionUpdates.subscribe((e) => {
        if (e.type === 'VERSION_READY') {
          this.versaoNova.set(true);
        }
      });
      // Estado quebrado (arquivo que o cache perdeu): só recarregar resolve.
      sw.unrecoverable.subscribe(() => this.versaoNova.set(true));
    });
  }

  async instalar(): Promise<void> {
    const convite = this.convite;
    if (!convite) {
      return;
    }
    this.convite = null;
    this.podeInstalar.set(false);
    await convite.prompt();
    await convite.userChoice;
  }

  /** "Agora não": não insiste mais neste aparelho. */
  dispensarConvite(): void {
    try {
      localStorage.setItem(CHAVE_CONVITE_DISPENSADO, '1');
    } catch {
      /* sem armazenamento: o convite só some nesta visita */
    }
    this.podeInstalar.set(false);
  }

  async atualizar(): Promise<void> {
    try {
      await this.atualizacoes?.activateUpdate();
    } catch {
      /* se não deu para ativar, recarregar ainda pega a versão nova */
    }
    location.reload();
  }

  private dispensado(): boolean {
    try {
      return localStorage.getItem(CHAVE_CONVITE_DISPENSADO) === '1';
    } catch {
      return false;
    }
  }
}
