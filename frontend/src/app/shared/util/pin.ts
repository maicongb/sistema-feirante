/** Política do PIN no mesmo critério do backend (a palavra final é do servidor). */

export const MENSAGEM_PIN_REGRA = '6 números. Não use 123456 nem números repetidos.';

export function pinComSeisNumeros(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

function sequencia(pin: string, passo: number): boolean {
  for (let i = 1; i < pin.length; i++) {
    if (pin.charCodeAt(i) - pin.charCodeAt(i - 1) !== passo) {
      return false;
    }
  }
  return true;
}

function repeticao(pin: string, tamanho: number): boolean {
  return pin.slice(0, tamanho).repeat(pin.length / tamanho) === pin;
}

export function pinFraco(pin: string): boolean {
  if (!pinComSeisNumeros(pin)) {
    return true;
  }
  return (
    sequencia(pin, 1) || sequencia(pin, -1) || repeticao(pin, 1) || repeticao(pin, 2) || repeticao(pin, 3)
  );
}

/** Mensagem de erro do PIN, ou null se está bom. */
export function validarPinNovo(pin: string): string | null {
  if (!pinComSeisNumeros(pin)) {
    return 'O PIN precisa ter 6 números.';
  }
  if (pinFraco(pin)) {
    return 'PIN muito fácil. Não use 123456 nem números repetidos.';
  }
  return null;
}
