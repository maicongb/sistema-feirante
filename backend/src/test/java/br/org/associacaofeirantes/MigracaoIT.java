package br.org.associacaofeirantes;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Migrations aplicadas em banco limpo; o JPA em modo validate já provou o esquema ao subir o contexto. */
class MigracaoIT extends IntegracaoBase {

    private List<String> tabelas() {
        return jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
    }

    @Test
    void aplicaAsMigrations1a3() {
        Integer sucesso = jdbc.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE version IN ('1', '2', '3') AND success",
                Integer.class);
        assertThat(sucesso).isEqualTo(3);
        assertThat(tabelas()).contains("usuario", "associado", "associado_status_hist", "setor", "box",
                "box_vinculo", "feira_dia", "auditoria", "banca", "categoria", "produto",
                "configuracao_associacao", "reserva", "reserva_item");
    }

    /** RN-VIT-05: seis categorias iniciais, nesta ordem. */
    @Test
    void migration2CriaAsCategoriasIniciais() {
        assertThat(jdbc.queryForList("SELECT nome FROM categoria WHERE ativa ORDER BY ordem", String.class))
                .containsExactly("Alimentos", "Hortifrúti", "Cosméticos", "Roupas", "Utilidades", "Outros");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_extension WHERE extname = 'pg_trgm'", Integer.class))
                .isEqualTo(1);
    }

    /** Never: nada de cobrança nem comunicado antes das fatias delas. */
    @Test
    void naoCriaTabelasDeOutrasFatias() {
        assertThat(tabelas()).doesNotContain("lancamento", "comunicado", "comunicado_leitura");
    }

    /** Q-4: a configuração nasce só com o limite de reservas pendentes (padrão 3); o resto é da S6. */
    @Test
    void configuracaoNasceSoComOLimiteDeReservasPendentes() {
        assertThat(jdbc.queryForObject("SELECT limite_reservas_pendentes FROM configuracao_associacao WHERE id = 1",
                Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'configuracao_associacao'"
                        + " ORDER BY ordinal_position", String.class))
                .containsExactly("id", "limite_reservas_pendentes", "atualizado_em");
    }

    @Test
    void contaDaDiretoriaVemDoInicializadorENaoDaMigration() {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'",
                Integer.class);
        assertThat(total).isEqualTo(1);
        // A migration em si não insere nenhum usuário.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history", Integer.class)).isEqualTo(3);
    }
}
