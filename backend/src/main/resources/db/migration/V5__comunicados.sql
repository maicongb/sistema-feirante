-- Migration 5 (S8): comunicados internos e públicos e o registro de leitura por associado.
-- Conteúdo da Arquitetura 3.5, sem coluna a mais. A vigência é calculada na consulta (sem rotina agendada):
-- valido_ate guarda o início do dia seguinte à data digitada, em America/Sao_Paulo (limite exclusivo).
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE comunicado (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    titulo           varchar(120)  NOT NULL,
    texto            varchar(2000) NOT NULL,
    visibilidade     varchar(7)    NOT NULL,
    publicado_em     timestamptz   NOT NULL,
    valido_ate       timestamptz,
    ativo            boolean       NOT NULL DEFAULT true,
    autor_usuario_id bigint        NOT NULL REFERENCES usuario (id) ON DELETE RESTRICT,
    CONSTRAINT ck_comunicado_visibilidade CHECK (visibilidade IN ('INTERNO', 'PUBLICO')),
    CONSTRAINT ck_comunicado_validade CHECK (valido_ate IS NULL OR valido_ate > publicado_em)
);

CREATE INDEX ix_comunicado_visibilidade ON comunicado (visibilidade, publicado_em DESC) WHERE ativo;

-- A chave composta torna "marcar como lido" idempotente por construção (Arquitetura 5.4).
CREATE TABLE comunicado_leitura (
    comunicado_id bigint      NOT NULL REFERENCES comunicado (id) ON DELETE RESTRICT,
    associado_id  bigint      NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    lido_em       timestamptz NOT NULL,
    PRIMARY KEY (comunicado_id, associado_id)
);
