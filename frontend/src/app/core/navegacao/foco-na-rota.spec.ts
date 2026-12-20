import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FocoNaRota } from './foco-na-rota';

@Component({ template: '<main><h1>Tela A</h1></main>' })
class A {}
@Component({ template: '<main><h1>Tela B</h1></main>' })
class B {}
@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class Raiz {}

describe('FocoNaRota', () => {
  afterEach(() => vi.useRealTimers());

  it('leva o foco ao h1 só quando a tela muda', async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'a', component: A }, { path: 'b', component: B }])],
    });
    const fixture = TestBed.createComponent(Raiz);
    document.body.appendChild(fixture.nativeElement);
    const router = TestBed.inject(Router);
    TestBed.inject(FocoNaRota).iniciar();

    await router.navigateByUrl('/a');
    fixture.detectChanges();
    vi.runAllTimers();
    expect(document.activeElement?.tagName).not.toBe('H1');

    await router.navigateByUrl('/b');
    fixture.detectChanges();
    vi.runAllTimers();
    expect(document.activeElement?.textContent).toBe('Tela B');
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');

    (document.activeElement as HTMLElement).blur();
    await router.navigateByUrl('/b?x=1');
    fixture.detectChanges();
    vi.runAllTimers();
    expect(document.activeElement?.tagName).not.toBe('H1');
    fixture.nativeElement.remove();
  });
});
