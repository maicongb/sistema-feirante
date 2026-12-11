-- Migration 4 (S6): configuração de cobrança e lançamentos (mensalidades e taxas).
-- A configuração ganha as colunas que a S4 deixou para esta fatia; valor, vencimento, Pix e WhatsApp nascem
-- vazios (Q-3): são dados reais da associação e a geração recusa enquanto faltarem.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE configuracao_associacao
    ADD COLUMN valor_padrao_box     numeric(10, 2),
    ADD COLUMN dia_vencimento       smallint,
    ADD COLUMN tolerancia_dias      integer     NOT NULL DEFAULT 15,
    ADD COLUMN chave_pix            varchar(77),
    ADD COLUMN whatsapp_associacao  varchar(14),
    ADD CONSTRAINT ck_configuracao_valor_padrao CHECK (valor_padrao_box IS NULL OR valor_padrao_box > 0),
    ADD CONSTRAINT ck_configuracao_vencimento CHECK (dia_vencimento IS NULL OR dia_vencimento BETWEEN 1 AND 28),
    ADD CONSTRAINT ck_configuracao_tolerancia CHECK (tolerancia_dias BETWEEN 0 AND 90),
    ADD CONSTRAINT ck_configuracao_whatsapp CHECK (whatsapp_associacao IS NULL
        OR whatsapp_associacao ~ '^\+55[0-9]{10,11}$');

CREATE TABLE lancamento (
    id                      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    associado_id            bigint         NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    tipo                    varchar(11)    NOT NULL,
    competencia             date,
    descricao               varchar(120)   NOT NULL,
    valor                   numeric(10, 2) NOT NULL,
    vencimento              date           NOT NULL,
    estado                  varchar(9)     NOT NULL,
    pagamento_informado_em  timestamptz,
    pago_em                 date,
    forma_pagamento         varchar(8),
    observacao              varchar(300),
    baixa_usuario_id        bigint REFERENCES usuario (id) ON DELETE RESTRICT,
    criado_em               timestamptz    NOT NULL,
    atualizado_em           timestamptz    NOT NULL,
    CONSTRAINT ck_lancamento_tipo CHECK (tipo IN ('MENSALIDADE', 'TAXA')),
    CONSTRAINT ck_lancamento_competencia CHECK (
        (tipo = 'MENSALIDADE') = (competencia IS NOT NULL)
        AND (competencia IS NULL OR EXTRACT(DAY FROM competencia) = 1)),
    CONSTRAINT ck_lancamento_valor CHECK (valor > 0),
    CONSTRAINT ck_lancamento_estado CHECK (estado IN ('EM_ABERTO', 'PAGO', 'CANCELADO')),
    CONSTRAINT ck_lancamento_forma CHECK (forma_pagamento IS NULL
        OR forma_pagamento IN ('PIX', 'DINHEIRO', 'BOLETO', 'OUTRO')),
    -- A baixa é tudo ou nada: pago exige data, forma e autor; qualquer outro estado não pode tê-los.
    CONSTRAINT ck_lancamento_baixa CHECK (
        (estado = 'PAGO' AND pago_em IS NOT NULL AND forma_pagamento IS NOT NULL AND baixa_usuario_id IS NOT NULL)
        OR (estado <> 'PAGO' AND pago_em IS NULL AND forma_pagamento IS NULL AND baixa_usuario_id IS NULL))
);

-- Geração idempotente (RN-MEN-03): uma mensalidade viva por associado e competência.
-- Cancelada sai do índice, então gerar de novo cria a nova com o valor atual.
CREATE UNIQUE INDEX uk_lancamento_mensalidade ON lancamento (associado_id, competencia)
    WHERE tipo = 'MENSALIDADE' AND estado <> 'CANCELADO';
CREATE INDEX ix_lancamento_associado ON lancamento (associado_id, estado, vencimento);
CREATE INDEX ix_lancamento_estado_vencimento ON lancamento (estado, vencimento);
