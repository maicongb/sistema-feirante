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
    void aplicaAsMigrations1e2() {
        Integer sucesso = jdbc.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE version IN ('1', '2') AND success", Integer.class);
        assertThat(sucesso).isEqualTo(2);
        assertThat(tabelas()).contains("usuario", "associado", "associado_status_hist", "setor", "box",
                "box_vinculo", "feira_dia", "auditoria", "banca", "categoria", "produto");
    }

    /** RN-VIT-05: seis categorias iniciais, nesta ordem. */
    @Test
    void migration2CriaAsCategoriasIniciais() {
        assertThat(jdbc.queryForList("SELECT nome FROM categoria WHERE ativa ORDER BY ordem", String.class))
                .containsExactly("Alimentos", "Hortifrúti", "Cosméticos", "Roupas", "Utilidades", "Outros");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_extension WHERE extname = 'pg_trgm'", Integer.class))
                .isEqualTo(1);
    }

    /** Never: nada de reserva, cobrança, comunicado nem configuração antes das fatias delas. */
    @Test
    void naoCriaTabelasDeOutrasFatias() {
        assertThat(tabelas()).doesNotContain("configuracao_associacao", "reserva", "reserva_item", "lancamento",
                "comunicado", "comunicado_leitura");
    }

    @Test
    void contaDaDiretoriaVemDoInicializadorENaoDaMigration() {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'",
                Integer.class);
        assertThat(total).isEqualTo(1);
        // A migration em si não insere nenhum usuário.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history", Integer.class)).isEqualTo(2);
    }
}
