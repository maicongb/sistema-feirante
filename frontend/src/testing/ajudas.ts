import { ComponentFixture } from '@angular/core/testing';

/** Acha o campo pelo texto do rótulo visível (como a pessoa faz). */
export function campoPorRotulo(raiz: HTMLElement, rotulo: string): HTMLInputElement {
  const label = Array.from(raiz.querySelectorAll('label')).find((l) => l.textContent?.trim() === rotulo);
  if (!label) {
    throw new Error(`Rótulo "${rotulo}" não encontrado`);
  }
  const campo = raiz.querySelector<HTMLInputElement>(`#${label.htmlFor}`);
  if (!campo) {
    throw new Error(`Campo do rótulo "${rotulo}" não encontrado`);
  }
  return campo;
}

export function digitar(raiz: HTMLElement, rotulo: string, valor: string): HTMLInputElement {
  const campo = campoPorRotulo(raiz, rotulo);
  campo.value = valor;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  return campo;
}

export function botaoPorTexto(raiz: HTMLElement, texto: string): HTMLElement {
  const el = Array.from(raiz.querySelectorAll<HTMLElement>('button, a')).find((b) =>
    b.textContent?.replace(/\s+/g, ' ').trim().includes(texto),
  );
  if (!el) {
    throw new Error(`Botão "${texto}" não encontrado`);
  }
  return el;
}

export function enviar(raiz: HTMLElement): void {
  raiz.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

export async function estabilizar(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

export function texto(raiz: HTMLElement): string {
  return (raiz.textContent ?? '').replace(/\s+/g, ' ').trim();
}
