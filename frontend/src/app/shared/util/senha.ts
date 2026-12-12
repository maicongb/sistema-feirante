/** Política da senha da Diretoria no mesmo critério do backend (`PoliticaDeSenha`). A palavra final é do servidor. */

export const SENHA_MINIMO = 10;
export const SENHA_MAXIMO = 128;
export const MENSAGEM_SENHA_REGRA = 'Pelo menos 10 caracteres. Uma frase curta é uma boa senha.';

/** Conta caracteres como o servidor: acentos e emojis valem um cada, espaços contam. */
function caracteres(senha: string): number {
  return [...senha].length;
}

/** Mensagem do problema da senha nova, ou null se ela passa na regra. */
export function validarSenhaNova(senha: string): string | null {
  const n = caracteres(senha);
  if (n < SENHA_MINIMO) {
    return 'A senha precisa ter pelo menos 10 caracteres.';
  }
  if (n > SENHA_MAXIMO) {
    return 'A senha pode ter no máximo 128 caracteres.';
  }
  return null;
}
