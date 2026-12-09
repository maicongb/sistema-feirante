package br.org.associacaofeirantes.shared.auditoria;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Registra autor, data e ação. O detalhe nunca pode conter PIN, senha ou dado de cliente:
 * quem chama passa só identificadores e rótulos fixos.
 */
@Service
public class AuditoriaService {

    private final JdbcClient jdbc;
    private final Clock relogio;
    private final JsonMapper json;

    AuditoriaService(JdbcClient jdbc, Clock relogio, JsonMapper json) {
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.json = json;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void registrar(String entidade, long entidadeId, String acao, Long usuarioId,
            Map<String, Object> detalhe) {
        jdbc.sql("""
                INSERT INTO auditoria (entidade, entidade_id, acao, usuario_id, detalhe, criado_em)
                VALUES (:entidade, :entidadeId, :acao, :usuarioId, CAST(:detalhe AS jsonb), :criadoEm)
                """)
                .param("entidade", entidade)
                .param("entidadeId", entidadeId)
                .param("acao", acao)
                .param("usuarioId", usuarioId)
                .param("detalhe", json.writeValueAsString(detalhe == null ? Map.of() : detalhe))
                .param("criadoEm", Timestamp.from(relogio.instant()))
                .update();
    }
}
