-- Migration 10 (F2-S6): documento em PDF no comunicado (US-47, DF-10, RN-ARQ-03, 04 e 08).
-- O arquivo fica na tabela `arquivo` (F2-S3) com a finalidade DOCUMENTO_MURAL e o tipo application/pdf, já previstos
-- nos CHECK da V7 (até 5 MB). Um documento por comunicado; trocar grava o novo e apaga o antigo na mesma transação.
-- Retirar o comunicado apaga o documento: o banco não aceita documento em comunicado retirado.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE comunicado
    ADD COLUMN documento_arquivo_id uuid REFERENCES arquivo (id),
    ADD CONSTRAINT ck_comunicado_documento_ativo CHECK (ativo OR documento_arquivo_id IS NULL);

-- Um arquivo serve a um comunicado só.
CREATE UNIQUE INDEX ux_comunicado_documento ON comunicado (documento_arquivo_id)
    WHERE documento_arquivo_id IS NOT NULL;
