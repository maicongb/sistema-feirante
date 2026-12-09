/** Leva o foco ao primeiro campo com erro (UX tokens, seção 5). */
export function focarPrimeiroErro(raiz: HTMLElement): void {
  setTimeout(() => {
    raiz.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, 0);
}
