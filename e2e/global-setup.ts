import { request } from '@playwright/test';
import { DIRETORIA, URL_BASE } from './testes/ajudas';

/**
 * Espera a stack ficar pronta: o nginx responde antes do backend, então só segue quando o login
 * da Diretoria (conta inicial criada pelo ambiente) funciona de ponta a ponta.
 */
export default async function globalSetup(): Promise<void> {
  const api = await request.newContext({ baseURL: URL_BASE });
  const limite = Date.now() + 180_000;
  let ultimo = '';
  try {
    while (Date.now() < limite) {
      try {
        const r = await api.post('/api/v1/auth/diretoria/login', {
          data: { email: DIRETORIA.email, senha: DIRETORIA.senha },
        });
        if (r.ok()) {
          return;
        }
        ultimo = `HTTP ${r.status()}`;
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
