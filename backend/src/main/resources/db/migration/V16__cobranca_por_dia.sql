-- Migration 16 (FI-S5): feira itinerante. Regra de cobrança escolhida pela Diretoria (mensal por box, como antes;
-- por dia de feira; por dia e por lugar), valor por feira, arredondamento para baixo e valor próprio de cada lugar.
-- Cada mensalidade gerada guarda os itens da conta ("5 quintas × R$ 32,50"). Mensalidades antigas ficam sem itens.
-- Ver docs/plano-feira-itinerante.md, 5.6. Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE configuracao_associacao
    ADD COLUMN regra_cobranca        varchar(16)    NOT NULL DEFAULT 'MENSAL_POR_BOX',
    ADD COLUMN valor_por_feira       numeric(10, 2),
    ADD COLUMN arredondar_para_baixo boolean        NOT NULL DEFAULT true,
    ADD CONSTRAINT ck_configuracao_regra CHECK (regra_cobranca IN ('MENSAL_POR_BOX', 'POR_DIA', 'POR_DIA_E_LOCAL')),
    ADD CONSTRAINT ck_configuracao_valor_por_feira CHECK (valor_por_feira IS NULL OR valor_por_feira > 0);

ALTER TABLE local_feira
    ADD COLUMN valor_por_feira numeric(10, 2),
    ADD CONSTRAINT ck_local_valor_por_feira CHECK (valor_por_feira IS NULL OR valor_por_feira > 0);

-- Itens da conta de uma mensalidade, na ordem em que aparecem. Valor nulo é linha só informativa ("Feira de 21/04
-- cancelada: não cobrada"); o arredondamento entra com valor negativo.
CREATE TABLE lancamento_item (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lancamento_id bigint         NOT NULL REFERENCES lancamento (id) ON DELETE CASCADE,
    ordem         smallint       NOT NULL,
    descricao     varchar(200)   NOT NULL,
    valor         numeric(10, 2),
    CONSTRAINT uk_lancamento_item_ordem UNIQUE (lancamento_id, ordem)
);
