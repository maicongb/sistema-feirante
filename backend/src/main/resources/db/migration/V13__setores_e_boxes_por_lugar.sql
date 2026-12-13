-- Migration 13 (FI-S2): setores e boxes pertencem a um lugar da feira. O mesmo nome de setor e o mesmo número de box
-- podem existir em lugares diferentes; no mesmo lugar, não. Ver docs/plano-feira-itinerante.md, seções 4 e 5.3.
-- Tudo o que já existe vai para o primeiro lugar (o "Local da feira" da V12).
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE setor ADD COLUMN local_id bigint REFERENCES local_feira (id) ON DELETE RESTRICT;
UPDATE setor SET local_id = (SELECT min(id) FROM local_feira);
ALTER TABLE setor ALTER COLUMN local_id SET NOT NULL;
ALTER TABLE setor DROP CONSTRAINT uk_setor_nome;
ALTER TABLE setor ADD CONSTRAINT uk_setor_local_nome UNIQUE (local_id, nome);
-- Alvo da chave composta do box: o box fica sempre no lugar do seu setor.
ALTER TABLE setor ADD CONSTRAINT uk_setor_id_local UNIQUE (id, local_id);

ALTER TABLE box ADD COLUMN local_id bigint;
UPDATE box b SET local_id = s.local_id FROM setor s WHERE s.id = b.setor_id;
ALTER TABLE box ALTER COLUMN local_id SET NOT NULL;
ALTER TABLE box ADD CONSTRAINT fk_box_setor_local FOREIGN KEY (setor_id, local_id)
    REFERENCES setor (id, local_id) ON DELETE RESTRICT;
ALTER TABLE box DROP CONSTRAINT uk_box_numero;
ALTER TABLE box ADD CONSTRAINT uk_box_local_numero UNIQUE (local_id, numero);
