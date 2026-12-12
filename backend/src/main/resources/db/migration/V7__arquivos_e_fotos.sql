-- Migration 7 (F2-S3): plataforma de arquivos (DF-5: no próprio PostgreSQL) e as fotos de produto e banca.
-- Uma linha por arquivo, já regravado no servidor. Imagem guarda a versão grande (lado maior até 1280 px)
-- e a miniatura (até 320 px). As outras finalidades entram com as fatias delas (F2-S4, S5, S6, S11).
-- Trocar um arquivo grava um novo e apaga o antigo na mesma transação.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE arquivo (
    id                     uuid         PRIMARY KEY,
    finalidade             varchar(20)  NOT NULL,
    tipo_conteudo          varchar(40)  NOT NULL,
    tamanho_bytes          integer      NOT NULL,
    sha256                 char(64)     NOT NULL,
    conteudo               bytea        NOT NULL,
    miniatura              bytea,
    enviado_por_usuario_id bigint       NOT NULL REFERENCES usuario (id),
    criado_em              timestamptz  NOT NULL,
    CONSTRAINT ck_arquivo_finalidade CHECK (finalidade IN
        ('FOTO_PRODUTO', 'FOTO_BANCA', 'FOTO_ASSOCIADO', 'COMPROVANTE', 'DOCUMENTO_MURAL', 'PLANTA')),
    CONSTRAINT ck_arquivo_tipo CHECK (tipo_conteudo IN ('image/jpeg', 'application/pdf')),
    CONSTRAINT ck_arquivo_tamanho_real CHECK (tamanho_bytes = octet_length(conteudo)),
    CONSTRAINT ck_arquivo_tamanho_limite CHECK (
        (tipo_conteudo = 'image/jpeg' AND tamanho_bytes BETWEEN 1 AND 1048576)
        OR (tipo_conteudo = 'application/pdf' AND tamanho_bytes BETWEEN 1 AND 5242880)),
    CONSTRAINT ck_arquivo_miniatura CHECK (
        miniatura IS NULL OR (tipo_conteudo = 'image/jpeg' AND octet_length(miniatura) BETWEEN 1 AND 262144)),
    CONSTRAINT ck_arquivo_sha256 CHECK (sha256 ~ '^[0-9a-f]{64}$')
);

ALTER TABLE produto ADD COLUMN foto_arquivo_id uuid REFERENCES arquivo (id);
ALTER TABLE banca ADD COLUMN foto_arquivo_id uuid REFERENCES arquivo (id);

CREATE UNIQUE INDEX ux_produto_foto ON produto (foto_arquivo_id) WHERE foto_arquivo_id IS NOT NULL;
CREATE UNIQUE INDEX ux_banca_foto ON banca (foto_arquivo_id) WHERE foto_arquivo_id IS NOT NULL;
