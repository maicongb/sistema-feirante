import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { DiretoriaLayout } from './diretoria-layout';

@Component({ template: '<main class="tela"><h1>Associados</h1></main>' })
class Tela {}

describe('DiretoriaLayout: atalho "Ir para o conteúdo" (UX-012)', () => {
  it('é o primeiro item e leva o foco ao main sem mudar a URL', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'diretoria', component: DiretoriaLayout, children: [{ path: 'associados', component: Tela }] }]),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/diretoria/associados');
    const fixture = TestBed.createComponent(DiretoriaLayout);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const link = el.querySelector<HTMLAnchorElement>('a.pular')!;
    expect(link.textContent?.trim()).toBe('Ir para o conteúdo');
    expect(el.querySelector('a, button')).toBe(link);

    link.click();
    expect(document.activeElement?.tagName).toBe('MAIN');
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
    expect(router.url).toBe('/diretoria/associados');
    el.remove();
  });
});
