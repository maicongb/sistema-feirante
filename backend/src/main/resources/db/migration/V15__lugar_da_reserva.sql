-- Migration 15 (FI-S4): feira itinerante. A reserva guarda onde retirar (nome e endereço do lugar da feira naquela
-- data), mesmo que o lugar mude depois. Reservas antigas ficam sem lugar. Ver docs/plano-feira-itinerante.md, 5.5.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE reserva ADD COLUMN local_nome varchar(80);
ALTER TABLE reserva ADD COLUMN local_endereco varchar(200);
