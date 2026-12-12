-- Migration 9 (F2-S5): foto do associado na carteirinha (US-07, DF-8, RN-ARQ-04 e 05).
-- O arquivo fica na tabela `arquivo` (F2-S3) com a finalidade FOTO_ASSOCIADO, já prevista no CHECK da V7.
-- Só a Diretoria põe, troca e remove; a foto nunca é pública. Trocar grava a nova e apaga a antiga na mesma transação.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE associado ADD COLUMN foto_arquivo_id uuid REFERENCES arquivo (id);

-- Um arquivo serve a um associado só.
CREATE UNIQUE INDEX ux_associado_foto ON associado (foto_arquivo_id) WHERE foto_arquivo_id IS NOT NULL;
