-- Migration 18: Pix da própria banca para o cliente pagar a reserva (pedido do usuário em 14/12/2026, sugestão da
-- revisão de segurança). Ver docs/pix-da-banca.md.
-- A banca guarda a chave Pix do feirante, já no formato do padrão do Pix (shared.util.ChavePix), e o nome do titular
-- como aparece no app do banco (até 25, como o campo 59 do BR Code). Os dois vêm juntos ou nenhum.
-- A reserva guarda quando o feirante marcou que recebeu o pagamento (o sistema não confere o Pix: o feirante olha o
-- extrato). Sem banco nem intermediador no meio.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE banca
    ADD COLUMN pix_chave       varchar(77),
    ADD COLUMN pix_titular     varchar(25),
    ADD COLUMN pix_alterado_em timestamptz,
    ADD CONSTRAINT ck_banca_pix_junto CHECK ((pix_chave IS NULL) = (pix_titular IS NULL)),
    ADD CONSTRAINT ck_banca_pix_titular CHECK (pix_titular IS NULL OR btrim(pix_titular) <> '');

ALTER TABLE reserva
    ADD COLUMN pago_em timestamptz,
    ADD CONSTRAINT ck_reserva_pago CHECK (pago_em IS NULL OR estado IN ('CONFIRMADA', 'CONCLUIDA', 'ENCERRADA'));
