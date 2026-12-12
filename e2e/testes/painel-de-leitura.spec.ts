import { APIRequestContext, expect, test } from '@playwright/test';
import {
  criarAssociado,
  criarAssociadoComPinTrocado,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoTitulo,
  publicarComunicado,
  retirarComunicado,
  semRolagemLateral,
  tokenDaDiretoria,
  tokenDoFeirante,
} from './ajudas';

/**
 * F2-S10, US-52: a Diretoria vê "lido por N de M" de um comunicado interno e chama no WhatsApp quem não abriu; o
 * feirante não vê o painel. O banco é compartilhado por todos os testes (rodam em paralelo), então o total de
 * associados muda o tempo todo: o teste confere as pessoas que ele mesmo criou e que o número bate com a lista da
 * mesma resposta, nunca um total fixo.
 */
interface Painel {
  lidos: number;
  total: number;
  naoLeram: { associadoId: number; nome: string; telefone: string }[];
}

async function painelPelaApi(api: APIRequestContext, id: number): Promise<Painel> {
  const r = await api.get(`/api/v1/admin/comunicados/${id}/leitura`, {
    headers: { Authorization: `Bearer ${await tokenDaDiretoria(api)}` },
  });
  expect(r.status(), 'painel de leitura pela API').toBe(200);
  return (await r.json()) as Painel;
}

test.describe('Painel de leitura dos comunicados (US-52)', () => {
  test('a Diretoria abre o painel, vê quem não leu com o WhatsApp e o que "lido" quer dizer', async ({ page, request }) => {
    const leitor = await criarAssociadoComPinTrocado(request);
    const naoLeitor = await criarAssociado(request);
    const titulo = novoTitulo('Leitura');
    const id = await publicarComunicado(request, titulo, 'INTERNO');
    try {
      const marcar = await request.post(`/api/v1/feirante/comunicados/${id}/leitura`, {
        headers: { Authorization: `Bearer ${await tokenDoFeirante(request, leitor.telefone, leitor.pin)}` },
      });
      expect(marcar.status(), 'leitura do feirante pela API').toBe(204);

      await entrarComoDiretoria(page);
      await page.getByRole('link', { name: 'Comunicados', exact: true }).click();
      await expect(page).toHaveURL(/\/diretoria\/comunicados$/);
      const item = page.getByRole('listitem').filter({ hasText: titulo });
      await expect(item).toContainText('Lido por 1 de');

      const resposta = page.waitForResponse(
        (r) => new URL(r.url()).pathname === `/api/v1/admin/comunicados/${id}/leitura` && r.request().method() === 'GET',
      );
      const abrir = item.getByRole('button', { name: 'Ver quem não leu' });
      await expect(abrir).toHaveAttribute('aria-expanded', 'false');
      await abrir.click();
      const dados = (await (await resposta).json()) as Painel;

      const painel = page.getByRole('region', { name: 'Leitura' });
      await expect(painel).toBeVisible();
      await expect(item.getByRole('button', { name: 'Fechar a leitura' })).toHaveAttribute('aria-expanded', 'true');
      // Pronto 3: o painel diz que "lido" é abrir, não compreender.
      await expect(painel).toContainText('“Lido” quer dizer que a pessoa abriu o comunicado no app.');
      await expect(painel).toContainText('Não quer dizer que ela entendeu ou concordou.');
      // Pronto 1: o número da tela é o da resposta, e lidos + quem não leu = total.
      await expect(painel).toContainText(`Lido por ${dados.lidos} de ${dados.total} associados`);
      await expect(painel).toContainText(`Ainda não abriram (${dados.naoLeram.length}):`);
      expect(dados.lidos + dados.naoLeram.length).toBe(dados.total);
      expect(dados.lidos).toBe(1);
      expect(dados.naoLeram.map((p) => p.associadoId)).not.toContain(leitor.id);
      expect(dados.naoLeram.map((p) => p.associadoId)).toContain(naoLeitor.id);

      // Quem leu não aparece; quem não leu aparece com o telefone e o botão de WhatsApp com a mensagem pronta.
      await expect(painel.getByText(leitor.nome)).toHaveCount(0);
      const pessoa = painel.getByRole('listitem').filter({ hasText: naoLeitor.nome });
      await expect(pessoa).toContainText(naoLeitor.telefone.mascarado);
      const whatsapp = pessoa.getByRole('link', { name: `Chamar ${naoLeitor.nome} no WhatsApp` });
      const href = (await whatsapp.getAttribute('href'))!;
      expect(href.startsWith(`https://wa.me/55${naoLeitor.telefone.digitos}?text=`)).toBe(true);
      expect(decodeURIComponent(href.split('?text=')[1])).toContain(`“${titulo}”`);
      await expect(whatsapp).toHaveAttribute('target', '_blank');
      const caixa = await whatsapp.boundingBox();
      expect(caixa!.height).toBeGreaterThanOrEqual(48);
      await semRolagemLateral(page);

      await item.getByRole('button', { name: 'Fechar a leitura' }).click();
      await expect(painel).toHaveCount(0);
    } finally {
      await retirarComunicado(request, id);
    }
  });

  test('o feirante abre o comunicado, passa a contar como lido e não vê o painel', async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'jornada do feirante: celular');
    const feirante = await criarAssociadoComPinTrocado(request);
    const titulo = novoTitulo('Leitura');
    const id = await publicarComunicado(request, titulo, 'INTERNO', 'Reunião na sexta.');
    try {
      const antes = await painelPelaApi(request, id);
      expect(antes.naoLeram.map((p) => p.associadoId)).toContain(feirante.id);

      await entrarComoFeirante(page, feirante.telefone.e164, feirante.pin);
      await expect(page).toHaveURL(/\/carteirinha$/);
      await page.getByRole('link', { name: /^Comunicados/ }).click();
      await expect(page).toHaveURL(/\/comunicados$/);
      const item = page.getByRole('listitem').filter({ hasText: titulo });
      await item.getByRole('button', { name: 'Ler' }).click();
      await expect(item.getByText('Reunião na sexta.')).toBeVisible();

      // Pronto 2: nada do painel nas telas do feirante.
      await expect(page.getByText(/Lido por \d+ de \d+/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ver quem não leu' })).toHaveCount(0);
      const proibido = await request.get(`/api/v1/admin/comunicados/${id}/leitura`, {
        headers: { Authorization: `Bearer ${await tokenDoFeirante(request, feirante.telefone, feirante.pin)}` },
      });
      expect(proibido.status(), 'o feirante não lê o painel').toBe(403);

      // A abertura vai pela fila do aparelho; quando chega, o feirante sai da lista de quem não leu.
      await expect
        .poll(async () => (await painelPelaApi(request, id)).naoLeram.map((p) => p.associadoId))
        .not.toContain(feirante.id);
    } finally {
      await retirarComunicado(request, id);
    }
  });
});
