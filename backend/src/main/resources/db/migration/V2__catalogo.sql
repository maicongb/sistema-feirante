-- Migration 2 (S3): catálogo da vitrine. Banca, categoria e produto, com busca por trigram.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE banca (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    associado_id       bigint       NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    nome               varchar(60)  NOT NULL,
    nome_busca         varchar(60)  NOT NULL,
    descricao          varchar(300),
    whatsapp_comercial varchar(14),
    -- Falso até o feirante salvar a banca pela primeira vez: a tela mostra a dica do nome (T-F4).
    revisada           boolean      NOT NULL DEFAULT false,
    atualizado_em      timestamptz  NOT NULL,
    CONSTRAINT uk_banca_associado UNIQUE (associado_id),
    CONSTRAINT ck_banca_whatsapp CHECK (whatsapp_comercial IS NULL OR whatsapp_comercial ~ '^\+55[0-9]{10,11}$')
);
CREATE INDEX ix_banca_nome_busca ON banca USING gin (nome_busca gin_trgm_ops);

CREATE TABLE categoria (
    id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome  varchar(40) NOT NULL,
    ordem integer     NOT NULL DEFAULT 0,
    ativa boolean     NOT NULL DEFAULT true,
    CONSTRAINT uk_categoria_nome UNIQUE (nome)
);

CREATE TABLE produto (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    banca_id        bigint       NOT NULL REFERENCES banca (id) ON DELETE RESTRICT,
    categoria_id    bigint       NOT NULL REFERENCES categoria (id) ON DELETE RESTRICT,
    nome            varchar(60)  NOT NULL,
    nome_busca      varchar(60)  NOT NULL,
    descricao_curta varchar(140),
    preco_info      varchar(40),
    disponivel      boolean      NOT NULL DEFAULT true,
    ativo           boolean      NOT NULL DEFAULT true,
    criado_em       timestamptz  NOT NULL,
    atualizado_em   timestamptz  NOT NULL
);
CREATE INDEX ix_produto_banca_ativo ON produto (banca_id) WHERE ativo;
CREATE INDEX ix_produto_categoria_ativo ON produto (categoria_id) WHERE ativo;
CREATE INDEX ix_produto_nome_busca ON produto USING gin (nome_busca gin_trgm_ops);

-- Categorias iniciais (RN-VIT-05), nesta ordem.
INSERT INTO categoria (nome, ordem) VALUES
    ('Alimentos', 1),
    ('Hortifrúti', 2),
    ('Cosméticos', 3),
    ('Roupas', 4),
    ('Utilidades', 5),
    ('Outros', 6);
