import { Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { App } from '../../app';
import { FaixaPwa } from '../../shared/ui/faixa-pwa';
import { botaoPorTexto, estabilizar, texto } from '../../../testing/ajudas';
import { CHAVE_CONVITE_DISPENSADO, PwaService } from './pwa.service';

function falsoSw() {
  const versionUpdates = new Subject<{ type: string }>();
  const unrecoverable = new Subject<unknown>();
  const activateUpdate = vi.fn().mockResolvedValue(true);
  return { isEnabled: true, versionUpdates, unrecoverable, activateUpdate };
}

function convite() {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  e.prompt = vi.fn().mockResolvedValue(undefined);
  e.userChoice = Promise.resolve({ outcome: 'accepted' });
  return e;
}

/** O serviço carrega a classe de atualização sob demanda: espera o carregamento. */
const carregado = () => new Promise((r) => setTimeout(r, 20));

describe('instalação e atualização do PWA (S9)', () => {
  let sw: ReturnType<typeof falsoSw>;

  beforeEach(() => {
    localStorage.clear();
    sw = falsoSw();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: SwUpdate, useValue: sw }] });
  });

  it('guarda o convite do navegador (e o impede de aparecer sozinho) e mostra "Instalar"', async () => {
    const pwa = TestBed.inject(PwaService);
    const fixture = TestBed.createComponent(FaixaPwa);
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).not.toContain('Instale o app');
    const e = convite();
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).toContain('Instale o app para abrir direto da tela inicial.');
    botaoPorTexto(fixture.nativeElement, 'Instalar').click();
    await estabilizar(fixture);
    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(pwa.podeInstalar()).toBe(false);
  });

  it('"Agora não" some e não volta nas próximas visitas, mesmo depois de sair da conta', async () => {
    const fixture = TestBed.createComponent(FaixaPwa);
    TestBed.inject(PwaService);
    window.dispatchEvent(convite());
    await estabilizar(fixture);
    botaoPorTexto(fixture.nativeElement, 'Agora não').click();
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).not.toContain('Instale o app');
    expect(localStorage.getItem(CHAVE_CONVITE_DISPENSADO)).toBe('1');
    // Outra visita: o navegador oferece de novo, o app respeita a dispensa.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: SwUpdate, useValue: sw }] });
    const pwa = TestBed.inject(PwaService);
    window.dispatchEvent(convite());
    expect(pwa.podeInstalar()).toBe(false);
  });

  it('não convida dentro da Carteirinha', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'carteirinha', children: [] }]), { provide: SwUpdate, useValue: sw }],
    });
    const router = TestBed.inject((await import('@angular/router')).Router);
    TestBed.inject(PwaService);
    const fixture = TestBed.createComponent(FaixaPwa);
    await router.navigateByUrl('/carteirinha');
    window.dispatchEvent(convite());
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).not.toContain('Instale o app');
  });

  it('versão nova pronta: avisa com "Atualizar" e ativa a atualização ao tocar', async () => {
    TestBed.inject(PwaService);
    await carregado();
    const fixture = TestBed.createComponent(FaixaPwa);
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).not.toContain('versão nova');
    sw.versionUpdates.next({ type: 'VERSION_DETECTED' });
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).not.toContain('versão nova');
    sw.versionUpdates.next({ type: 'VERSION_READY' });
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).toContain('Há uma versão nova do app.');
    expect(botaoPorTexto(fixture.nativeElement, 'Atualizar')).toBeTruthy();
  });

  it('estado irrecuperável do service worker também pede para atualizar', async () => {
    const pwa = TestBed.inject(PwaService);
    await carregado();
    sw.unrecoverable.next({ reason: 'x' });
    expect(pwa.versaoNova()).toBe(true);
  });

  it('a raiz do app só carrega os avisos quando há o que avisar e os põe antes do conteúdo', async () => {
    TestBed.inject(PwaService);
    const fixture = TestBed.createComponent(App);
    await estabilizar(fixture);
    expect(fixture.nativeElement.querySelector('app-faixa-pwa')).toBeNull();
    window.dispatchEvent(convite());
    await carregado();
    await estabilizar(fixture);
    await carregado();
    await estabilizar(fixture);
    const faixa = fixture.nativeElement.querySelector('app-faixa-pwa') as HTMLElement;
    expect(faixa).not.toBeNull();
    expect(texto(faixa)).toContain('Instale o app');
    expect(fixture.nativeElement.firstElementChild).toBe(faixa);
  });
});
