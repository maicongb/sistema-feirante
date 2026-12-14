import { request } from '@playwright/test';
import { URL_BASE, prepararContaDaDiretoria } from './testes/ajudas';

/**
 * Espera a stack ficar pronta: o nginx responde antes do backend, então só segue quando o login
 * da Diretoria (conta inicial criada pelo ambiente) funciona de ponta a ponta. Na primeira rodada de cada stack, faz
 * também a troca de senha obrigatória da conta inicial (SEG-01).
 */
export default async function globalSetup(): Promise<void> {
  const api = await request.newContext({ baseURL: URL_BASE });
  const limite = Date.now() + 180_000;
  let ultimo = '';
  try {
    while (Date.now() < limite) {
      try {
        const status = await prepararContaDaDiretoria(api);
        if (status === 200) {
          return;
        }
        ultimo = `HTTP ${status}`;
      } catch (erro) {
        ultimo = String(erro);
      }
      await new Promise((ok) => setTimeout(ok, 2_000));
    }
    throw new Error(
      `A stack não ficou pronta em ${URL_BASE} (último resultado: ${ultimo}). Rode "npm run stack:subir" antes dos testes.`,
    );
  } finally {
    await api.dispose();
  }
}
