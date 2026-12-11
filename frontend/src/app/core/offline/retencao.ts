import { ReservaDoFeirante } from '../http/api.service';

/** O servidor apaga nome, telefone e observação do cliente 30 dias depois da reserva (RN-RES-10). */
export const RETENCAO_DIAS = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * S5 (Q-5): o aparelho não pode guardar dado que o servidor já apagou. Tira nome, telefone, observação e a mensagem
 * pronta das reservas criadas há mais de 30 dias. Devolve a mesma lista quando não há nada a podar.
 */
export function podarReservasVencidas(lista: ReservaDoFeirante[], agora = Date.now()): ReservaDoFeirante[] {
  let mudou = false;
  const podada = lista.map((r) => {
    const vencida = agora - new Date(r.criadoEm).getTime() > RETENCAO_DIAS * DIA_MS;
    if (!vencida || (!r.clienteNome && !r.clienteTelefone && !r.observacao && !r.mensagemSugerida)) {
      return r;
    }
    mudou = true;
    const { clienteNome, clienteTelefone, observacao, mensagemSugerida, ...resto } = r;
    void clienteNome, clienteTelefone, observacao, mensagemSugerida;
    return resto as ReservaDoFeirante;
  });
  return mudou ? podada : lista;
}
