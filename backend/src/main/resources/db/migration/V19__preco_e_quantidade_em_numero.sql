-- Migration 19: preço e quantidade em número, com a soma da reserva (pedido do usuário em 14/12/2026, etapa 2 do
-- Pix da banca). Ver docs/pix-da-banca.md seção 11.
-- O produto pode ter um preço em número e a unidade dele (shared.util.Unidade). Os dois vêm juntos ou nenhum. O
-- texto livre preco_info continua, para quem não quer pôr número ou quer explicar algo ("3 por R$ 10").
-- O item da reserva guarda a foto do preço e da unidade na hora do pedido e a quantidade em número; a soma não
-- muda se o feirante trocar o preço depois. Item sem número (produto sem preço) fica como antes, só com texto.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE produto
    ADD COLUMN preco   numeric(8, 2),
    ADD COLUMN unidade varchar(10),
    ADD CONSTRAINT ck_produto_preco_junto CHECK ((preco IS NULL) = (unidade IS NULL)),
    ADD CONSTRAINT ck_produto_preco CHECK (preco IS NULL OR (preco > 0 AND preco <= 9999.99)),
    ADD CONSTRAINT ck_produto_unidade CHECK (unidade IS NULL
        OR unidade IN ('KG', 'UNIDADE', 'MACO', 'DUZIA', 'BANDEJA', 'PACOTE', 'LITRO'));

ALTER TABLE reserva_item
    ADD COLUMN preco_unitario    numeric(8, 2),
    ADD COLUMN unidade           varchar(10),
    ADD COLUMN quantidade_numero numeric(7, 3),
    ADD CONSTRAINT ck_reserva_item_preco_junto CHECK ((preco_unitario IS NULL) = (unidade IS NULL)
        AND (preco_unitario IS NULL) = (quantidade_numero IS NULL)),
    ADD CONSTRAINT ck_reserva_item_numeros CHECK (preco_unitario IS NULL
        OR (preco_unitario > 0 AND quantidade_numero > 0 AND quantidade_numero <= 999));
