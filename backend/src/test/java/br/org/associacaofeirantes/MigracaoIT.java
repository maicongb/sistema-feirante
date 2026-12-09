package br.org.associacaofeirantes;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Migration 1 aplicada em banco limpo; o JPA em modo validate já provou o esquema ao subir o contexto. */
class MigracaoIT extends IntegracaoBase {

    private List<String> tabelas() {
        return jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
    }

    @Test
    void aplicaAMigration1() {
        Integer sucesso = jdbc.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE version = '1' AND success", Integer.class);
        assertThat(sucesso).isEqualTo(1);
        assertThat(tabelas()).contains("usuario", "associado", "associado_status_hist", "setor", "box",
                "box_vinculo", "feira_dia", "auditoria");
    }

    /** E01-REQ-06 e Never: nada de banca, catálogo, reserva, cobrança, comunicado nem configuração. */
    @Test
    void naoCriaTabelasDeOutrasFatias() {
        assertThat(tabelas()).doesNotContain("banca", "categoria", "produto", "configuracao_associacao",
                "reserva", "reserva_item", "lancamento", "comunicado", "comunicado_leitura");
    }

    @Test
    void contaDaDiretoriaVemDoInicializadorENaoDaMigration() {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'",
                Integer.class);
        assertThat(total).isEqualTo(1);
        // A migration em si não insere nenhum usuário.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history", Integer.class)).isEqualTo(1);
    }
}
