-- Migration 12 (FI-S1): feira itinerante. Lugares da feira, o lugar de costume de cada dia da semana e as mudanças
-- por data (feira cancelada ou em outro lugar). Ver docs/plano-feira-itinerante.md, seção 4.
-- O link do mapa não é guardado: é montado a partir do endereço na tela.
-- Imutável depois de aplicada em ambiente compartilhado.

CREATE TABLE local_feira (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome          varchar(80)  NOT NULL,
    endereco      varchar(200),
    ativo         boolean      NOT NULL DEFAULT true,
    criado_em     timestamptz  NOT NULL DEFAULT now(),
    atualizado_em timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_local_nome CHECK (btrim(nome) <> ''),
    CONSTRAINT ck_local_endereco CHECK (endereco IS NULL OR btrim(endereco) <> '')
);
CREATE UNIQUE INDEX uk_local_nome ON local_feira (lower(nome));

-- O lugar de quem usa o sistema hoje: todos os dias, setores e boxes vão para ele. A Diretoria troca o nome e
-- põe o endereço.
INSERT INTO local_feira (nome) VALUES ('Local da feira');

ALTER TABLE feira_dia ADD COLUMN local_id bigint REFERENCES local_feira (id) ON DELETE RESTRICT;
UPDATE feira_dia SET local_id = (SELECT min(id) FROM local_feira);
ALTER TABLE feira_dia ALTER COLUMN local_id SET NOT NULL;

CREATE TABLE feira_data_excecao (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    data       date         NOT NULL,
    tipo       varchar(12)  NOT NULL,
    local_id   bigint REFERENCES local_feira (id) ON DELETE RESTRICT,
    motivo     varchar(120),
    usuario_id bigint REFERENCES usuario (id) ON DELETE RESTRICT,
    criado_em  timestamptz  NOT NULL,
    CONSTRAINT uk_excecao_data UNIQUE (data),
    CONSTRAINT ck_excecao_tipo CHECK (tipo IN ('CANCELADA', 'OUTRO_LOCAL')),
    -- Só "em outro lugar" diz qual lugar.
    CONSTRAINT ck_excecao_local CHECK ((tipo = 'OUTRO_LOCAL') = (local_id IS NOT NULL))
);
