-- Migration 18: Pix da própria banca para o cliente pagar a reserva (pedido do usuário em 14/12/2026, sugestão da
-- revisão de segurança; etapa 1 das duas que ele escolheu). Ver docs/pix-da-banca.md.
-- A banca guarda a chave Pix do feirante, já no formato do padrão do Pix (shared.util.ChavePix), o nome do titular
-- como aparece no app do banco (até 25, campo 59 do BR Code) e a cidade (até 15, campo 60). Os três vêm juntos ou
-- nenhum.
-- A reserva guarda o valor que o feirante pôs para o Pix (com desconto, se quis) e quando ele marcou que recebeu o
-- pagamento (o sistema não confere o Pix: o feirante olha o extrato). Sem banco nem intermediador no meio.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE banca
    ADD COLUMN pix_chave       varchar(77),
    ADD COLUMN pix_titular     varchar(25),
    ADD COLUMN pix_cidade      varchar(15),
    ADD COLUMN pix_alterado_em timestamptz,
    ADD CONSTRAINT ck_banca_pix_junto CHECK ((pix_chave IS NULL) = (pix_titular IS NULL)
        AND (pix_chave IS NULL) = (pix_cidade IS NULL)),
    ADD CONSTRAINT ck_banca_pix_titular CHECK (pix_titular IS NULL OR btrim(pix_titular) <> ''),
    ADD CONSTRAINT ck_banca_pix_cidade CHECK (pix_cidade IS NULL OR btrim(pix_cidade) <> '');

ALTER TABLE reserva
    ADD COLUMN valor_pix numeric(10, 2),
    ADD COLUMN pago_em   timestamptz,
    ADD CONSTRAINT ck_reserva_valor_pix CHECK (valor_pix IS NULL OR valor_pix > 0),
    ADD CONSTRAINT ck_reserva_pago CHECK (pago_em IS NULL OR estado IN ('CONFIRMADA', 'CONCLUIDA', 'ENCERRADA'));
