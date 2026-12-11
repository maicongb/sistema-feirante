import { ConexaoService } from '../../core/conexao.service';

const CINCO_MINUTOS_MS = 5 * 60 * 1000;

/**
 * Momento a mostrar no carimbo "Atualizado em": só quando está sem conexão ou o dado passou de 5 minutos
 * (seção 6.1). Fora disso, null.
 */
export function momentoDoCarimbo(conexao: ConexaoService, geradoEm: Date | null): Date | null {
  if (!geradoEm) {
    return null;
  }
  return !conexao.online() || Date.now() - geradoEm.getTime() > CINCO_MINUTOS_MS ? geradoEm : null;
}
