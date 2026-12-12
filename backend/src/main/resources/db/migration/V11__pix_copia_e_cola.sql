-- Migration 11 (F2-S8): nome do recebedor e cidade do Pix "Copia e Cola" com valor (US-48, DF-11).
-- Tamanhos do padrão BR Code do Banco Central (campos 59 e 60: até 25 e até 15 caracteres). Nascem vazios: são dados
-- reais da associação e, sem eles, o Pix com valor fica desligado. O código não é guardado: é montado a cada leitura.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE configuracao_associacao
    ADD COLUMN pix_nome_recebedor varchar(25),
    ADD COLUMN pix_cidade         varchar(15),
    ADD CONSTRAINT ck_configuracao_pix_nome CHECK (pix_nome_recebedor IS NULL OR btrim(pix_nome_recebedor) <> ''),
    ADD CONSTRAINT ck_configuracao_pix_cidade CHECK (pix_cidade IS NULL OR btrim(pix_cidade) <> '');
