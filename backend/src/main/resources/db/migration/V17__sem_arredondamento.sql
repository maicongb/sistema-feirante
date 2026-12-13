-- Migration 17: a mensalidade por dia passa a ser o valor exato, sem arredondar (R$ 162,50 em mês de 5 quintas a
-- R$ 32,50, como no comunicado de Samambaia). Pedido do usuário em 13/12/2026; DD-5 e DI-4 revistas em
-- docs/plano-feira-itinerante.md. A caixa "Arredondar o total do mês para baixo" sai da configuração.
-- Mensalidades já geradas não mudam: valor e itens (inclusive a linha "Arredondamento") ficam como foram cobrados.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE configuracao_associacao
    DROP COLUMN arredondar_para_baixo;
