-- Invariantes das rotinas da S5 (US-36, RNF-LGPD-02), desde a F2-S4 do comprovante (RN-ARQ-06), desde a F2-S5, da
-- foto da carteirinha (RN-ARQ-05) e, desde a F2-S6, do documento do mural (RN-ARQ-08), só leitura.
-- Cada linha é uma invariante com a quantidade de registros que a violam. Tudo zero = rotinas em dia.
--
-- Uso depois de restaurar um backup (deploy/restaurar.sh) ou em qualquer conferência manual:
--   psql -U <usuario> -d feira -f verificar-lgpd.sql
--
-- A margem de 1 dia na anonimização e no comprovante, e de 1 hora na expiração, evita falso alarme no horário em
-- que a rotina ainda está para rodar (03:30, 03:45 e a cada 5 minutos). O restante é recuperado pela rotina na partida do sistema.
SELECT 'reservas_com_dado_pessoal_alem_de_30_dias' AS invariante, count(*) AS violacoes
FROM reserva
WHERE anonimizado_em IS NULL AND criado_em < now() - interval '31 days'
UNION ALL
SELECT 'reservas_abertas_com_prazo_vencido', count(*)
FROM reserva
WHERE estado IN ('PENDENTE', 'CONFIRMADA') AND fechamento_em < now() - interval '1 hour'
UNION ALL
SELECT 'comprovantes_alem_de_90_dias', count(*)
FROM lancamento
WHERE comprovante_arquivo_id IS NOT NULL AND comprovante_apagar_em < now() - interval '1 day'
UNION ALL
SELECT 'comprovantes_sem_lancamento', count(*)
FROM arquivo a
WHERE a.finalidade = 'COMPROVANTE'
  AND NOT EXISTS (SELECT 1 FROM lancamento l WHERE l.comprovante_arquivo_id = a.id)
UNION ALL
SELECT 'fotos_de_associado_sem_associado', count(*)
FROM arquivo a
WHERE a.finalidade = 'FOTO_ASSOCIADO'
  AND NOT EXISTS (SELECT 1 FROM associado s WHERE s.foto_arquivo_id = a.id)
UNION ALL
SELECT 'documentos_do_mural_sem_comunicado', count(*)
FROM arquivo a
WHERE a.finalidade = 'DOCUMENTO_MURAL'
  AND NOT EXISTS (SELECT 1 FROM comunicado c WHERE c.documento_arquivo_id = a.id);
