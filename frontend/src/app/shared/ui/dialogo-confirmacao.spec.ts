import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Botao } from './botao';
import { DialogoConfirmacao } from './dialogo-confirmacao';

@Component({
  imports: [Botao, DialogoConfirmacao],
  template: `
    <button id="abrir" type="button" (click)="aberto.set(true)">Abrir</button>
    @if (aberto()) {
      <app-dialogo-confirmacao titulo="Remover?" texto="Texto." rotuloConfirmar="Remover" (cancelar)="aberto.set(false)" />
    }
    <button appBotao id="pag" type="button" [desabilitado]="bloqueado()">Anterior</button>
  `,
})
class Hospedeiro {
  readonly aberto = signal(false);
  readonly bloqueado = signal(true);
}

describe('DialogoConfirmacao e Botao desabilitado', () => {
  it('devolve o foco a quem abriu o diálogo ao fechar (WCAG 2.4.3)', async () => {
    const fixture = TestBed.createComponent(Hospedeiro);
    document.body.appendChild(fixture.nativeElement);
    const el = fixture.nativeElement as HTMLElement;
    const abrir = el.querySelector<HTMLButtonElement>('#abrir')!;
    abrir.focus();
    abrir.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement?.getAttribute('role')).toBe('dialog');

    fixture.componentInstance.aberto.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(abrir);
    fixture.nativeElement.remove();
  });

  it('botão desabilitado fica de fato desabilitado e volta ao normal', async () => {
    const fixture = TestBed.createComponent(Hospedeiro);
    fixture.detectChanges();
    const pag = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('#pag')!;
    expect(pag.disabled).toBe(true);
    expect(pag.hasAttribute('aria-busy')).toBe(false);
    fixture.componentInstance.bloqueado.set(false);
    fixture.detectChanges();
    expect(pag.disabled).toBe(false);
  });
});
