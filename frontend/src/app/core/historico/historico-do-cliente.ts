import type { AcompanhamentoDaReserva, EstadoReserva, ReservaCriada } from '../http/api.service';
import { hojeIso } from '../../shared/util/data';

/**
 * Histórico do cliente no próprio aparelho (docs/plano-historico-do-cliente.md, opção A).
 * Mora só no `localStorage` do navegador: sem login, sem endpoint novo, sem dado novo no servidor.
 * HC-2: guarda só o que não identifica a pessoa. Nunca nome, telefone, observação nem a chave Pix: cada campo é
 * copiado um a um (lista branca), então um campo novo na resposta da API não entra aqui sem alguém escolher.
 */

/** Uma chave só para o histórico inteiro, para gravar e apagar de uma vez. */
export const CHAVE_HISTORICO = 'feira:historico';
/** Mesmo prefixo da cópia da página "Sua reserva" (F2-S9); repetido aqui para a tela inicial não carregar aquela. */
export const PREFIXO_COPIA = 'feira:acompanhamento:';
/** HC-10: até 50 reservas; acima disso sai a mais antiga. */
export const LIMITE_DO_HISTORICO = 50;
/** P-2: 6 meses no aparelho, contados da data em que a reserva foi feita. */
export const MESES_NO_HISTORICO = 6;
/** O link da reserva vale 30 dias (RN-RES-10); a cópia antiga não traz a data da reserva, então ela sai daqui. */
const DIAS_DO_LINK = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

export interface BoxDoDia {
  numero: string;
  setor: string;
}

/** Uma linha de "Minhas reservas". */
export interface ReservaNoHistorico {
  codigo: string;
  banca: { id: number; nome: string };
  /** Data da feira da retirada ("2026-12-12"). */
  diaFeira: string;
  retiradaHorario: string;
  local?: { nome: string; endereco?: string };
  /** HC-3: o box da banca no dia da reserva, gravado na hora; não muda depois. */
  boxesDoDia?: BoxDoDia[];
  itens: { nome: string; quantidade: string; subtotal?: number }[];
  somaDosItens?: number;
  itensSemPreco?: number;
  /** P-3: o valor que o feirante pôs para o Pix (só o número; a chave nunca fica). */
  valorCombinado?: number;
  /** P-3: o feirante marcou que recebeu o pagamento. */
  pagamentoRecebido?: boolean;
  estado: EstadoReserva;
  feiraCancelada?: boolean;
  /** Quando a reserva foi feita (base do prazo de 6 meses). */
  criadaEm: string;
  /** Até quando o link funciona (30 dias da reserva). */
  linkValeAte: string;
  /** Última vez que a linha veio do servidor. */
  atualizadoEm: string;
}

interface Guardado {
  versao: 1;
  /** HC-6: as cópias antigas já foram trazidas uma vez; depois disso, uma cópia não traz nada de volta (HC-11). */
  migrado: boolean;
  reservas: ReservaNoHistorico[];
}

/** O que saiu numa remoção, para o "Desfazer" devolver igual (HC-15). */
export interface Removidas {
  reservas: ReservaNoHistorico[];
  /** A cópia da página "Sua reserva" de cada código, como estava. */
  copias: Record<string, string>;
}

// ----- Leitura e escrita -----

function lerGuardado(): Guardado | null {
  const bruto = localStorage.getItem(CHAVE_HISTORICO);
  if (!bruto) {
    return null;
  }
  try {
    const g = JSON.parse(bruto) as Guardado;
    if (g && Array.isArray(g.reservas)) {
      return { versao: 1, migrado: !!g.migrado, reservas: g.reservas.filter(valida) };
    }
  } catch {
    // ilegível: começa de novo, sem quebrar a tela
  }
  return { versao: 1, migrado: true, reservas: [] };
}

function valida(r: ReservaNoHistorico): boolean {
  return !!r && typeof r.codigo === 'string' && !!r.banca && typeof r.criadaEm === 'string';
}

function gravarGuardado(g: Guardado): boolean {
  try {
    localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(g));
    return true;
  } catch {
    return false;
  }
}

/** 6 meses depois de `criadaEm`, pelo calendário. */
export function prazoDoHistorico(criadaEm: string): Date {
  const d = new Date(criadaEm);
  d.setMonth(d.getMonth() + MESES_NO_HISTORICO);
  return d;
}

/** Mais nova primeiro (pela data da feira, depois pela hora da reserva), sem as vencidas e só as 50 mais novas. */
function arrumar(reservas: ReservaNoHistorico[], agora: Date): ReservaNoHistorico[] {
  return reservas
    .filter((r) => prazoDoHistorico(r.criadaEm).getTime() > agora.getTime())
    .sort((a, b) => b.diaFeira.localeCompare(a.diaFeira) || b.criadaEm.localeCompare(a.criadaEm))
    .slice(0, LIMITE_DO_HISTORICO);
}

/**
 * Lê o histórico já arrumado. Na primeira vez, traz as cópias antigas da página "Sua reserva" (HC-6).
 * Sem `localStorage` (navegador bloqueado, modo privado restrito) devolve vazio, sem erro.
 */
export function lerHistorico(agora: Date = new Date()): ReservaNoHistorico[] {
  try {
    let g = lerGuardado();
    const antes = g ? JSON.stringify(g) : null;
    if (!g || !g.migrado) {
      g = { versao: 1, migrado: true, reservas: mesclar(g?.reservas ?? [], copiasAntigas(agora)) };
    }
    g.reservas = arrumar(g.reservas, agora);
    if (JSON.stringify(g) !== antes && (antes !== null || g.reservas.length > 0)) {
      gravarGuardado(g);
    }
    return g.reservas;
  } catch {
    return [];
  }
}

/** Há alguma reserva guardada? (o link "Minhas reservas" só aparece assim, HC-18) */
export function temHistorico(agora: Date = new Date()): boolean {
  return lerHistorico(agora).length > 0;
}

/** Junta sem repetir código; a primeira lista ganha. */
function mesclar(a: ReservaNoHistorico[], b: ReservaNoHistorico[]): ReservaNoHistorico[] {
  const codigos = new Set(a.map((r) => r.codigo));
  return [...a, ...b.filter((r) => !codigos.has(r.codigo))];
}

/** HC-6: as cópias que quem abriu o link já tem no aparelho. A cópia em si fica como está. */
function copiasAntigas(agora: Date): ReservaNoHistorico[] {
  const achadas: ReservaNoHistorico[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const chave = localStorage.key(i);
    if (!chave?.startsWith(PREFIXO_COPIA)) {
      continue;
    }
    try {
      const copia = JSON.parse(localStorage.getItem(chave) ?? '') as {
        reserva: AcompanhamentoDaReserva;
        gravadoEm: string;
      };
      if (copia?.reserva?.codigo && copia.reserva.banca && copia.reserva.disponivelAte) {
        const criadaEm = new Date(
          new Date(copia.reserva.disponivelAte).getTime() - DIAS_DO_LINK * DIA_MS,
        );
        achadas.push(
          daLeitura(copia.reserva, criadaEm, new Date(copia.gravadoEm ?? agora), undefined, agora),
        );
      }
    } catch {
      // cópia ilegível: fica de fora
    }
  }
  return achadas;
}

// ----- Montar a linha (lista branca, HC-2) -----

function itensSemDadosPessoais(itens: ReservaCriada['itens']): ReservaNoHistorico['itens'] {
  return (itens ?? []).map((i) => {
    const item: ReservaNoHistorico['itens'][number] = { nome: i.nome, quantidade: i.quantidade };
    if (i.subtotal != null) {
      item.subtotal = i.subtotal;
    }
    return item;
  });
}

function boxes(lista: { numero: string; setor: string }[] | undefined): BoxDoDia[] | undefined {
  return lista?.length ? lista.map((b) => ({ numero: b.numero, setor: b.setor })) : undefined;
}

function lugar(l: { nome: string; endereco?: string } | undefined): ReservaNoHistorico['local'] {
  return l ? (l.endereco ? { nome: l.nome, endereco: l.endereco } : { nome: l.nome }) : undefined;
}

function semVazios<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) {
    if (o[k] === undefined) {
      delete o[k];
    }
  }
  return o;
}

/** HC-1: a linha montada na tela "Reserva enviada", com a resposta do envio e a banca que estava na tela. */
export function daReservaCriada(
  r: ReservaCriada,
  banca: { id: number; nome: string },
  agora: Date = new Date(),
): ReservaNoHistorico {
  return semVazios({
    codigo: r.codigo,
    banca: { id: banca.id, nome: banca.nome },
    diaFeira: r.diaFeira,
    retiradaHorario: r.retiradaHorario,
    local: lugar(r.local),
    boxesDoDia: boxes(r.boxes),
    itens: itensSemDadosPessoais(r.itens),
    somaDosItens: r.somaDosItens,
    itensSemPreco: r.itensSemPreco,
    estado: r.estado,
    criadaEm: agora.toISOString(),
    linkValeAte: new Date(agora.getTime() + DIAS_DO_LINK * DIA_MS).toISOString(),
    atualizadoEm: agora.toISOString(),
  });
}

/**
 * A linha montada com a leitura da página "Sua reserva". `anterior` mantém o que só a reserva enviada sabia: o box
 * do dia (HC-3) e o valor combinado depois que o Pix some da resposta (o Pix só vem enquanto falta pagar).
 */
export function daLeitura(
  r: AcompanhamentoDaReserva,
  criadaEm: Date,
  atualizadoEm: Date,
  anterior?: ReservaNoHistorico,
  agora: Date = new Date(),
): ReservaNoHistorico {
  // Box de hoje só serve como "box do dia" se a feira ainda não passou (quem abriu o link sem ter reservado aqui).
  const boxDeHoje = r.diaFeira >= hojeIso(agora) ? boxes(r.boxes) : undefined;
  return semVazios({
    codigo: r.codigo,
    banca: { id: r.banca.id, nome: r.banca.nome },
    diaFeira: r.diaFeira,
    retiradaHorario: r.retiradaHorario,
    local: lugar(r.local) ?? anterior?.local,
    boxesDoDia: anterior ? anterior.boxesDoDia : boxDeHoje,
    itens: itensSemDadosPessoais(r.itens),
    somaDosItens: r.somaDosItens,
    itensSemPreco: r.itensSemPreco,
    valorCombinado: r.pix?.valor ?? anterior?.valorCombinado,
    pagamentoRecebido: r.pagamentoRecebido ? true : undefined,
    estado: r.estado,
    feiraCancelada: r.feiraCancelada ? true : undefined,
    criadaEm: anterior?.criadaEm ?? criadaEm.toISOString(),
    linkValeAte: r.disponivelAte,
    atualizadoEm: atualizadoEm.toISOString(),
  });
}

// ----- Gravar -----

/** Põe ou troca a linha do código. Devolve `false` se o aparelho não deixou gravar. */
export function gravarNoHistorico(linha: ReservaNoHistorico, agora: Date = new Date()): boolean {
  try {
    const reservas = lerHistorico(agora).filter((r) => r.codigo !== linha.codigo);
    return gravarGuardado({
      versao: 1,
      migrado: true,
      reservas: arrumar([linha, ...reservas], agora),
    });
  } catch {
    return false;
  }
}

/** Atualiza a linha com a leitura de "Sua reserva" (HC-1); se não havia, a reserva entra na lista (HC-16). */
export function anotarLeitura(r: AcompanhamentoDaReserva, agora: Date = new Date()): boolean {
  const anterior = lerHistorico(agora).find((x) => x.codigo === r.codigo);
  const criadaEm = new Date(new Date(r.disponivelAte).getTime() - DIAS_DO_LINK * DIA_MS);
  return gravarNoHistorico(daLeitura(r, criadaEm, agora, anterior, agora), agora);
}

/** O servidor não acha mais a reserva (passou dos 30 dias): a linha fica, com o link vencido. */
export function marcarLinkVencido(codigo: string, agora: Date = new Date()): void {
  const linha = lerHistorico(agora).find((r) => r.codigo === codigo);
  if (linha && new Date(linha.linkValeAte).getTime() > agora.getTime()) {
    gravarNoHistorico({ ...linha, linkValeAte: agora.toISOString() }, agora);
  }
}

// ----- Estados -----

export function linkVencido(r: ReservaNoHistorico, agora: Date = new Date()): boolean {
  return new Date(r.linkValeAte).getTime() <= agora.getTime();
}

/**
 * Seção 10.1: reserva aberta é a que ainda vai ser buscada (aguardando resposta, ou confirmada com a feira por vir
 * ou hoje), com o link valendo. Tirar uma aberta pede confirmação (HC-12).
 */
export function estaAberta(r: ReservaNoHistorico, agora: Date = new Date()): boolean {
  if (linkVencido(r, agora)) {
    return false;
  }
  return r.estado === 'PENDENTE' || (r.estado === 'CONFIRMADA' && r.diaFeira >= hojeIso(agora));
}

/**
 * HC-5: só consulta o servidor a que ainda pode mudar (aguardando ou confirmada, com o link valendo). Uma confirmada
 * de feira que já passou ainda pode virar "Retirada" ou "Encerrada", então também entra.
 */
export function podeMudar(r: ReservaNoHistorico, agora: Date = new Date()): boolean {
  return !linkVencido(r, agora) && (r.estado === 'PENDENTE' || r.estado === 'CONFIRMADA');
}

// ----- Apagar (seção 10) -----

/** HC-11: tira do histórico e apaga a cópia da página "Sua reserva", para a reserva não voltar sozinha. */
export function tirarDoHistorico(codigos: readonly string[], agora: Date = new Date()): Removidas {
  const removidas: Removidas = { reservas: [], copias: {} };
  try {
    const todas = lerHistorico(agora);
    removidas.reservas = todas.filter((r) => codigos.includes(r.codigo));
    gravarGuardado({
      versao: 1,
      migrado: true,
      reservas: todas.filter((r) => !codigos.includes(r.codigo)),
    });
    for (const codigo of codigos) {
      const copia = localStorage.getItem(PREFIXO_COPIA + codigo);
      if (copia !== null) {
        removidas.copias[codigo] = copia;
        localStorage.removeItem(PREFIXO_COPIA + codigo);
      }
    }
  } catch {
    // aparelho bloqueado: não havia o que apagar
  }
  return removidas;
}

/** "Limpar o histórico": tudo, ou só as terminadas (HC-14). */
export function limparHistorico(soTerminadas: boolean, agora: Date = new Date()): Removidas {
  const codigos = lerHistorico(agora)
    .filter((r) => !soTerminadas || !estaAberta(r, agora))
    .map((r) => r.codigo);
  return tirarDoHistorico(codigos, agora);
}

/** HC-15: "Desfazer" devolve as linhas e as cópias exatamente como estavam. */
export function devolverAoHistorico(removidas: Removidas, agora: Date = new Date()): void {
  try {
    const atuais = lerHistorico(agora);
    gravarGuardado({
      versao: 1,
      migrado: true,
      reservas: arrumar(mesclar(atuais, removidas.reservas), agora),
    });
    for (const [codigo, copia] of Object.entries(removidas.copias)) {
      localStorage.setItem(PREFIXO_COPIA + codigo, copia);
    }
  } catch {
    // aparelho bloqueado: nada a devolver
  }
}

// ----- Texto e link para mandar a si mesmo (opção B) -----

export function linkDaReserva(codigo: string): string {
  return `${location.origin}/reserva/${codigo}`;
}

/** "Minha reserva CODIGO na banca X, dia dd/mm às hh:mm: LINK" (seção 2.2). */
export function textoParaMandar(r: {
  codigo: string;
  banca: string;
  diaFeira: string;
  retiradaHorario: string;
}): string {
  const [, mes, dia] = r.diaFeira.slice(0, 10).split('-');
  return `Minha reserva ${r.codigo} na banca ${r.banca}, dia ${dia}/${mes} às ${r.retiradaHorario}: ${linkDaReserva(r.codigo)}`;
}
