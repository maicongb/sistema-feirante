-- Migration 8 (F2-S4): comprovante opcional no "Informar pagamento" (US-45, US-46, DF-9, RN-ARQ-06).
-- O arquivo fica na tabela `arquivo` (F2-S3) com a finalidade COMPROVANTE. O lançamento guarda a referência e o
-- momento em que a rotina diária apaga o comprovante: 90 dias depois da baixa ou do cancelamento. Em aberto, sem
-- prazo (a Diretoria ainda vai conferir); o estorno volta a em aberto e limpa o prazo.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE lancamento
    ADD COLUMN comprovante_arquivo_id uuid REFERENCES arquivo (id),
    ADD COLUMN comprovante_apagar_em  timestamptz,
    ADD CONSTRAINT ck_lancamento_comprovante CHECK (
        (comprovante_arquivo_id IS NULL AND comprovante_apagar_em IS NULL)
        OR (comprovante_arquivo_id IS NOT NULL AND estado = 'EM_ABERTO' AND comprovante_apagar_em IS NULL)
        OR (comprovante_arquivo_id IS NOT NULL AND estado <> 'EM_ABERTO' AND comprovante_apagar_em IS NOT NULL));

-- Um arquivo serve a um lançamento só.
CREATE UNIQUE INDEX ux_lancamento_comprovante ON lancamento (comprovante_arquivo_id)
    WHERE comprovante_arquivo_id IS NOT NULL;

-- Rotina de apagar comprovantes vencidos.
CREATE INDEX ix_lancamento_comprovante_apagar ON lancamento (comprovante_apagar_em)
    WHERE comprovante_arquivo_id IS NOT NULL;
