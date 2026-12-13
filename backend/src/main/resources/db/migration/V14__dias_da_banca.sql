-- Migration 14 (FI-S3): feira itinerante. Em quais dias da semana cada feirante vai (com início e fim) e as datas
-- em que ele avisou que não vai. Ver docs/plano-feira-itinerante.md, seções 4 e 5.4.
-- Guarda o dia da semana, e não o feira_dia, porque os dias de feira são substituídos inteiros pela Diretoria.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE participacao (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    associado_id bigint   NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    dia_semana   smallint NOT NULL,
    inicio       date     NOT NULL,
    fim          date,
    CONSTRAINT ck_participacao_dia CHECK (dia_semana BETWEEN 1 AND 7),
    CONSTRAINT ck_participacao_periodo CHECK (fim IS NULL OR fim >= inicio)
);
-- Um período aberto por associado e dia da semana; os fechados ficam como histórico.
CREATE UNIQUE INDEX ux_participacao_aberta ON participacao (associado_id, dia_semana) WHERE fim IS NULL;
CREATE INDEX ix_participacao_associado ON participacao (associado_id);

CREATE TABLE ausencia (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    associado_id bigint      NOT NULL REFERENCES associado (id) ON DELETE RESTRICT,
    data         date        NOT NULL,
    usuario_id   bigint REFERENCES usuario (id) ON DELETE RESTRICT,
    criado_em    timestamptz NOT NULL,
    CONSTRAINT uk_ausencia_associado_data UNIQUE (associado_id, data)
);

-- Como é hoje na prática: quem tem box vigente vai a todos os dias ativos, desde o 1º dia do mês da migração.
INSERT INTO participacao (associado_id, dia_semana, inicio)
SELECT DISTINCT v.associado_id, d.dia_semana, date_trunc('month', current_date)::date
FROM box_vinculo v
CROSS JOIN feira_dia d
WHERE v.fim IS NULL AND d.ativo;
