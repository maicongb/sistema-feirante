/** Telefone brasileiro: máscara visual `(DD) 9XXXX-XXXX` e conferência no mesmo critério do backend. */

export function apenasDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Tira o +55 (quando sobra dígito suficiente) e limita a 11 dígitos. */
function nacional(valor: string): string {
  let d = apenasDigitos(valor);
  if (d.length > 11 && d.startsWith('55')) {
    d = d.slice(2);
  }
  return d.slice(0, 11);
}

export function mascararTelefone(valor: string): string {
  const d = nacional(valor);
  if (d.length === 0) {
    return '';
  }
  if (d.length <= 2) {
    return `(${d}`;
  }
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) {
    return `(${ddd}) ${resto}`;
  }
  if (d.length <= 10) {
    return `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
  }
  return `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`;
}

/** Celular: 11 dígitos começando com 9 depois do DDD. Fixo: 10 dígitos começando com 2 a 5. */
export function telefoneValido(valor: string): boolean {
  const d = nacional(valor);
  if (d.length !== 10 && d.length !== 11) {
    return false;
  }
  if (d[0] === '0' || d[1] === '0') {
    return false;
  }
  const primeiro = d[2];
  if (d.length === 11) {
    return primeiro === '9';
  }
  return primeiro >= '2' && primeiro <= '5';
}

/** Mostra o telefone guardado no servidor (`+5511987654321`) com máscara. */
export function formatarTelefoneGuardado(e164: string): string {
  return mascararTelefone(e164);
}
