-- Migration 20: posição do box no mapa. Latitude e longitude do box (lugar físico), informadas pelo feirante dono do
-- box ou pela Diretoria. As duas ou nenhuma. A reserva não guarda cópia: lê a posição de hoje, como já lê o número do
-- box (AcompanhamentoDaReserva), para uma correção da posição valer também para quem já reservou.
-- Ver docs/plano-posicao-do-box.md. Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE box ADD COLUMN latitude numeric(9, 6);
ALTER TABLE box ADD COLUMN longitude numeric(9, 6);
ALTER TABLE box ADD CONSTRAINT ck_box_posicao_par CHECK ((latitude IS NULL) = (longitude IS NULL));
ALTER TABLE box ADD CONSTRAINT ck_box_latitude CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90);
ALTER TABLE box ADD CONSTRAINT ck_box_longitude CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);
