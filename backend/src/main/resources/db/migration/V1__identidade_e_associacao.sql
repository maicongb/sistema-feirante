-- Migration 1 (S1): identidade, associação e auditoria.
-- Sem configuracao_associacao (S4), sem banca/catálogo (S3), sem reservas, lançamentos e comunicados.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE usuario (
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    perfil            varchar(20)  NOT NULL,
    login             varchar(160) NOT NULL,
    senha_hash        varchar(100) NOT NULL,
    deve_trocar_senha boolean      NOT NULL DEFAULT false,
    tentativas_falhas integer      NOT NULL DEFAULT 0,
    bloqueado_ate     timestamptz,
    versao_token      integer      NOT NULL DEFAULT 0,
    ativo             boolean      NOT NULL DEFAULT true,
    criado_em         timestamptz  NOT NULL,
    atualizado_em     timestamptz  NOT NULL,
    CONSTRAINT uk_usuario_login UNIQUE (login),
    CONSTRAINT ck_usuario_perfil CHECK (perfil IN ('DIRETORIA', 'FEIRANTE'))
);

CREATE TABLE associado (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id         bigint       NOT NULL REFERENCES usuario (id) ON DELETE RESTRICT,
    nome               varchar(120) NOT NULL,
    telefone           varchar(14)  NOT NULL,
    status             varchar(20)  NOT NULL DEFAULT 'ativo',
    inadimplente_desde date,
    visivel_vitrine    boolean      NOT NULL DEFAULT true,
    versao             integer      NOT NULL DEFAULT 0,
    criado_em          timestamptz  NOT NULL,
    atualizado_em      timestamptz  NOT NULL,
    CONSTRAINT uk_associado_usuario UNIQUE (usuario_id),
    CONSTRAINT uk_associado_telefone UNIQUE (telefone),
    CONSTRAINT ck_associado_status CHECK (status IN ('ativo', 'inadimplente', 'suspenso')),
    CONSTRAINT ck_associado_telefone CHECK (telefone ~ '^\+55[0-9]{10,11}$')
);
CREATE INDEX ix_associado_status ON associado (status);

CREATE TABLE associado_status_hist (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    associado_id    bigint       NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    status_anterior varchar(20),
    status_novo     varchar(20)  NOT NULL,
    origem          varchar(20)  NOT NULL,
    usuario_id      bigint REFERENCES usuario (id) ON DELETE RESTRICT,
    motivo          varchar(300),
    criado_em       timestamptz  NOT NULL,
    CONSTRAINT ck_status_hist_origem CHECK (origem IN ('DIRETORIA', 'SISTEMA'))
);
CREATE INDEX ix_status_hist_associado ON associado_status_hist (associado_id, criado_em DESC);

-- Chegam vazias e sem endpoint. Usadas na S2.
CREATE TABLE setor (
    id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome  varchar(80) NOT NULL,
    ordem integer     NOT NULL DEFAULT 0,
    CONSTRAINT uk_setor_nome UNIQUE (nome)
);

CREATE TABLE box (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero           varchar(20) NOT NULL,
    setor_id         bigint      NOT NULL REFERENCES setor (id) ON DELETE RESTRICT,
    valor_individual numeric(10, 2),
    ativo            boolean     NOT NULL DEFAULT true,
    CONSTRAINT uk_box_numero UNIQUE (numero),
    CONSTRAINT ck_box_valor CHECK (valor_individual IS NULL OR valor_individual >= 0)
);

CREATE TABLE box_vinculo (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    box_id       bigint NOT NULL REFERENCES box (id) ON DELETE RESTRICT,
    associado_id bigint NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    inicio       date   NOT NULL,
    fim          date,
    CONSTRAINT ck_box_vinculo_periodo CHECK (fim IS NULL OR fim >= inicio)
);
CREATE UNIQUE INDEX ux_box_vinculo_box_ativo ON box_vinculo (box_id) WHERE fim IS NULL;
CREATE INDEX ix_box_vinculo_associado_ativo ON box_vinculo (associado_id) WHERE fim IS NULL;

CREATE TABLE feira_dia (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    dia_semana smallint NOT NULL,
    abertura   time     NOT NULL,
    fechamento time     NOT NULL,
    ativo      boolean  NOT NULL DEFAULT true,
    CONSTRAINT uk_feira_dia_semana UNIQUE (dia_semana),
    CONSTRAINT ck_feira_dia_semana CHECK (dia_semana BETWEEN 1 AND 7),
    CONSTRAINT ck_feira_dia_horario CHECK (fechamento > abertura)
);

-- Nunca guarda PIN, senha nem dado de cliente.
CREATE TABLE auditoria (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entidade    varchar(60)  NOT NULL,
    entidade_id bigint       NOT NULL,
    acao        varchar(60)  NOT NULL,
    usuario_id  bigint REFERENCES usuario (id) ON DELETE RESTRICT,
    detalhe     jsonb        NOT NULL DEFAULT '{}'::jsonb,
    criado_em   timestamptz  NOT NULL
);
CREATE INDEX ix_auditoria_entidade ON auditoria (entidade, entidade_id, criado_em DESC);
