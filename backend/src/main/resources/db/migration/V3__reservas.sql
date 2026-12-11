-- Migration 3 (S4): reservas sem cadastro e a configuração mínima da associação.
-- A configuração nasce só com o limite de reservas pendentes (Q-4); valores de cobrança chegam na S6.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE configuracao_associacao (
    id                        smallint    PRIMARY KEY DEFAULT 1,
    limite_reservas_pendentes integer     NOT NULL DEFAULT 3,
    atualizado_em             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_configuracao_linha_unica CHECK (id = 1),
    CONSTRAINT ck_configuracao_limite CHECK (limite_reservas_pendentes >= 1)
);
INSERT INTO configuracao_associacao (id) VALUES (1);

CREATE TABLE reserva (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo             char(8)      NOT NULL,
    banca_id           bigint       NOT NULL REFERENCES banca (id) ON DELETE RESTRICT,
    dia_feira          date         NOT NULL,
    retirada_horario   time         NOT NULL,
    fechamento_em      timestamptz  NOT NULL,
    estado             varchar(12)  NOT NULL,
    cliente_nome       varchar(60),
    cliente_telefone   varchar(14),
    observacao         varchar(300),
    anonimizado_em     timestamptz,
    chave_idempotencia uuid         NOT NULL,
    hash_requisicao    char(64)     NOT NULL,
    criado_em          timestamptz  NOT NULL,
    atualizado_em      timestamptz  NOT NULL,
    respondido_em      timestamptz,
    CONSTRAINT uk_reserva_codigo UNIQUE (codigo),
    CONSTRAINT uk_reserva_chave UNIQUE (chave_idempotencia),
    CONSTRAINT ck_reserva_estado CHECK (estado IN
        ('PENDENTE', 'CONFIRMADA', 'RECUSADA', 'EXPIRADA', 'CONCLUIDA', 'ENCERRADA')),
    CONSTRAINT ck_reserva_telefone CHECK (cliente_telefone IS NULL OR cliente_telefone ~ '^\+55[0-9]{10,11}$'),
    CONSTRAINT ck_reserva_anonimizacao CHECK (
        (anonimizado_em IS NULL AND cliente_nome IS NOT NULL AND cliente_telefone IS NOT NULL)
        OR (anonimizado_em IS NOT NULL AND cliente_nome IS NULL AND cliente_telefone IS NULL
            AND observacao IS NULL))
);
CREATE INDEX ix_reserva_banca_estado_dia ON reserva (banca_id, estado, dia_feira);
-- Rotina de expiração da S5.
CREATE INDEX ix_reserva_expiracao ON reserva (estado, fechamento_em) WHERE estado IN ('PENDENTE', 'CONFIRMADA');
-- Rotina de anonimização da S5.
CREATE INDEX ix_reserva_anonimizacao ON reserva (criado_em) WHERE anonimizado_em IS NULL;
-- Limite de pendentes por telefone e banca (RN-RES-08).
CREATE INDEX ix_reserva_limite_pendentes ON reserva (cliente_telefone, banca_id) WHERE estado = 'PENDENTE';

CREATE TABLE reserva_item (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reserva_id   bigint      NOT NULL REFERENCES reserva (id) ON DELETE RESTRICT,
    produto_id   bigint      NOT NULL REFERENCES produto (id) ON DELETE RESTRICT,
    nome_produto varchar(60) NOT NULL,
    quantidade   varchar(30) NOT NULL,
    ordem        integer     NOT NULL
);
CREATE INDEX ix_reserva_item_reserva ON reserva_item (reserva_id);
