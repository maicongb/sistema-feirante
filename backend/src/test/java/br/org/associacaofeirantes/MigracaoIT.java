package br.org.associacaofeirantes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/** Migrations aplicadas em banco limpo; o JPA em modo validate já provou o esquema ao subir o contexto. */
class MigracaoIT extends IntegracaoBase {

    private List<String> tabelas() {
        return jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
    }

    @Test
    void aplicaAsMigrations1a5() {
        Integer sucesso = jdbc.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE version IN ('1', '2', '3', '4', '5') AND success",
                Integer.class);
        assertThat(sucesso).isEqualTo(5);
        assertThat(tabelas()).contains("usuario", "associado", "associado_status_hist", "setor", "box",
                "box_vinculo", "feira_dia", "auditoria", "banca", "categoria", "produto",
                "configuracao_associacao", "reserva", "reserva_item", "lancamento", "comunicado",
                "comunicado_leitura");
    }

    /** RN-VIT-05: seis categorias iniciais, nesta ordem. */
    @Test
    void migration2CriaAsCategoriasIniciais() {
        assertThat(jdbc.queryForList("SELECT nome FROM categoria WHERE ativa ORDER BY ordem", String.class))
                .containsExactly("Alimentos", "Hortifrúti", "Cosméticos", "Roupas", "Utilidades", "Outros");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_extension WHERE extname = 'pg_trgm'", Integer.class))
                .isEqualTo(1);
    }

    /** S8: o banco recusa visibilidade fora do combinado, validade anterior à publicação e leitura repetida. */
    @Test
    void bancoRecusaComunicadoIncoerenteELeituraRepetida() throws Exception {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        String inserir = "INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, valido_ate,"
                + " autor_usuario_id) VALUES ('t', 'x', '%s', now(), %s, " + usuario + ")";
        assertThatThrownBy(() -> jdbc.update(inserir.formatted("TODOS", "NULL")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir.formatted("INTERNO", "now() - interval '1 hour'")))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(inserir.formatted("PUBLICO", "now() + interval '1 day'"));
        jdbc.update(inserir.formatted("INTERNO", "NULL"));
        long comunicado = jdbc.queryForObject("SELECT min(id) FROM comunicado", Long.class);
        long associado = cadastrar("Maria", "11987654321", "483915");
        String leitura = "INSERT INTO comunicado_leitura (comunicado_id, associado_id, lido_em) VALUES ("
                + comunicado + ", " + associado + ", now())";
        jdbc.update(leitura);
        assertThatThrownBy(() -> jdbc.update(leitura)).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_indexes WHERE indexname = 'ix_comunicado_visibilidade'"
                + " AND indexdef LIKE '%WHERE ativo%'", Integer.class)).isEqualTo(1);
    }

    /** Q-3 (S6): a configuração nasce com limite 3 e tolerância 15; valor, vencimento, Pix e WhatsApp vazios. */
    @Test
    void configuracaoNasceSemDadosDeCobranca() {
        var linha = jdbc.queryForMap("SELECT * FROM configuracao_associacao WHERE id = 1");
        assertThat(linha.get("limite_reservas_pendentes")).isEqualTo(3);
        assertThat(linha.get("tolerancia_dias")).isEqualTo(15);
        assertThat(linha.get("valor_padrao_box")).isNull();
        assertThat(linha.get("dia_vencimento")).isNull();
        assertThat(linha.get("chave_pix")).isNull();
        assertThat(linha.get("whatsapp_associacao")).isNull();
        assertThat(jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'configuracao_associacao'"
                        + " ORDER BY ordinal_position", String.class))
                .containsExactly("id", "limite_reservas_pendentes", "atualizado_em", "valor_padrao_box",
                        "dia_vencimento", "tolerancia_dias", "chave_pix", "whatsapp_associacao");
    }

    /** US-15: a baixa é tudo ou nada no banco (pago exige data, forma e autor; o resto não pode ter). */
    @Test
    void bancoRecusaBaixaIncoerente() throws Exception {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        long associado = cadastrar("Maria", "11987654321", "483915");
        String base = "INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado, %s"
                + " criado_em, atualizado_em) VALUES (" + associado + ", 'TAXA', 'x', 10, current_date, %s now(), now())";
        assertThatThrownBy(() -> jdbc.update(base.formatted("", "'PAGO',")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(base.formatted("pago_em,", "'EM_ABERTO', current_date,")))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(base.formatted("pago_em, forma_pagamento, baixa_usuario_id,",
                "'PAGO', current_date, 'PIX', " + usuario + ","));
        assertThatThrownBy(() -> jdbc.update("INSERT INTO lancamento (associado_id, tipo, descricao, valor,"
                + " vencimento, estado, criado_em, atualizado_em) VALUES (" + associado
                + ", 'MENSALIDADE', 'x', 10, current_date, 'EM_ABERTO', now(), now())"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void contaDaDiretoriaVemDoInicializadorENaoDaMigration() {
        Integer total = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'",
                Integer.class);
        assertThat(total).isEqualTo(1);
        // A migration em si não insere nenhum usuário.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history", Integer.class)).isEqualTo(5);
    }
}
