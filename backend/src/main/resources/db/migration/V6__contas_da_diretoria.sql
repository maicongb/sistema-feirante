-- Migration 6 (F2-S1): contas individuais da Diretoria.
-- A tabela usuario já tem perfil, login (e-mail), senha, troca pendente, bloqueio, versão do token e ativo.
-- Falta só o nome da pessoa da Diretoria; o feirante continua com o nome em associado.
-- Imutável depois de aplicada em ambiente compartilhado.

ALTER TABLE usuario ADD COLUMN nome varchar(120);

UPDATE usuario SET nome = 'Diretoria' WHERE perfil = 'DIRETORIA' AND nome IS NULL;

ALTER TABLE usuario ADD CONSTRAINT ck_usuario_nome_diretoria
    CHECK (perfil <> 'DIRETORIA' OR (nome IS NOT NULL AND length(btrim(nome)) > 0));
