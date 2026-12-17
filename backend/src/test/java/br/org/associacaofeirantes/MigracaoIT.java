package br.org.associacaofeirantes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.springframework.beans.factory.annotation.Autowired;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/** Migrations aplicadas em banco limpo; o JPA em modo validate já provou o esquema ao subir o contexto. */
class MigracaoIT extends IntegracaoBase {

    @Autowired
    private DataSource dataSource;

    private List<String> tabelas() {
        return jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
    }

    @Test
    void aplicaAsMigrations1a21() {
        Integer sucesso = jdbc.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE version IN ('1', '2', '3', '4', '5', '6', '7', '8', '9',"
                        + " '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21')"
                        + " AND success",
                Integer.class);
        assertThat(sucesso).isEqualTo(21);
        assertThat(jdbc.queryForObject("SELECT max(version::int) FROM flyway_schema_history", Integer.class))
                .isEqualTo(21);
        assertThat(tabelas()).contains("usuario", "associado", "associado_status_hist", "setor", "box",
                "box_vinculo", "feira_dia", "auditoria", "banca", "categoria", "produto",
                "configuracao_associacao", "reserva", "reserva_item", "lancamento", "comunicado",
                "comunicado_leitura", "arquivo", "local_feira", "feira_data_excecao", "participacao", "ausencia",
                "lancamento_item", "inscricao_push");
    }

    /** A posição do box vem em par e dentro da faixa do mapa. */
    @Test
    void migration20CobraPosicaoEmParEDentroDaFaixa() throws Exception {
        String token = tokenDiretoria();
        long box = criarBox(token, "P1", criarSetor(token, "Hortifrúti", 1));
        assertThatThrownBy(() -> jdbc.update("UPDATE box SET latitude = -15.8 WHERE id = ?", box))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE box SET latitude = 91, longitude = 0 WHERE id = ?", box))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE box SET latitude = 0, longitude = -181 WHERE id = ?", box))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.update("UPDATE box SET latitude = -15.8765, longitude = -48.0987 WHERE id = ?", box))
                .isEqualTo(1);
    }

    /** FI-S1: dia de feira sempre tem lugar, e a mudança por data é coerente com o tipo. */
    @Test
    void migration12CobraLugarNoDiaEMudancaCoerente() {
        assertThat(jdbc.queryForObject("SELECT count(*) FROM local_feira WHERE nome = 'Local da feira'",
                Integer.class)).isEqualTo(1);
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO feira_dia (dia_semana, abertura, fechamento, ativo) VALUES (6, '07:00', '13:00', true)"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO feira_data_excecao (data, tipo, criado_em)"
                + " VALUES (DATE '2027-04-21', 'OUTRO_LOCAL', now())"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO local_feira (nome) VALUES ('  ')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** FI-S2: setor e box têm lugar; o box fica no lugar do setor; nome e número são únicos por lugar. */
    @Test
    void migration13PoeSetorEBoxNoLugar() {
        long padrao = jdbc.queryForObject("SELECT min(id) FROM local_feira", Long.class);
        jdbc.update("INSERT INTO local_feira (nome) VALUES ('Samambaia')");
        long samambaia = jdbc.queryForObject("SELECT id FROM local_feira WHERE nome = 'Samambaia'", Long.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO setor (nome) VALUES ('Sem lugar')"))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("INSERT INTO setor (nome, local_id) VALUES ('Setor B', ?), ('Setor B', ?)", padrao, samambaia);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO setor (nome, local_id) VALUES ('Setor B', ?)", padrao))
                .isInstanceOf(DataIntegrityViolationException.class);
        long setorPadrao = jdbc.queryForObject("SELECT id FROM setor WHERE local_id = ?", Long.class, padrao);
        long setorSamambaia = jdbc.queryForObject("SELECT id FROM setor WHERE local_id = ?", Long.class, samambaia);
        jdbc.update("INSERT INTO box (numero, setor_id, local_id) VALUES ('12', ?, ?), ('12', ?, ?)",
                setorPadrao, padrao, setorSamambaia, samambaia);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO box (numero, setor_id, local_id) VALUES ('13', ?, ?)",
                setorPadrao, samambaia)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO box (numero, setor_id, local_id) VALUES ('12', ?, ?)",
                setorPadrao, padrao)).isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Pix da banca: chave, titular e cidade juntos ou nenhum; valor do Pix positivo; paga só depois de confirmada. */
    @Test
    void migration18GuardaOPixDaBancaEOPagamentoDaReserva() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        jdbc.update("INSERT INTO banca (associado_id, nome, nome_busca, atualizado_em) VALUES (?, 'B', 'b', now())"
                + " ON CONFLICT (associado_id) DO NOTHING", maria);
        long banca = jdbc.queryForObject("SELECT id FROM banca WHERE associado_id = ?", Long.class, maria);
        assertThatThrownBy(() -> jdbc.update("UPDATE banca SET pix_chave = '52998224725' WHERE id = ?", banca))
                .as("chave sem titular e cidade").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE banca SET pix_chave = '52998224725', pix_titular = 'Maria',"
                + " pix_cidade = ' ' WHERE id = ?", banca)).isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("UPDATE banca SET pix_chave = '52998224725', pix_titular = 'Maria', pix_cidade = 'Brasilia'"
                + " WHERE id = ?", banca);

        jdbc.update("""
                INSERT INTO reserva (codigo, banca_id, dia_feira, retirada_horario, fechamento_em, estado,
                                     cliente_nome, cliente_telefone, chave_idempotencia, hash_requisicao,
                                     criado_em, atualizado_em)
                VALUES ('ABCD2345', ?, DATE '2027-04-22', '08:00', now(), 'PENDENTE', 'Ana', '+5511977778888',
                        gen_random_uuid(), repeat('a', 64), now(), now())
                """, banca);
        long reserva = jdbc.queryForObject("SELECT id FROM reserva", Long.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE reserva SET pago_em = now() WHERE id = ?", reserva))
                .as("pendente não fica paga").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE reserva SET valor_pix = 0 WHERE id = ?", reserva))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("UPDATE reserva SET estado = 'CONFIRMADA', valor_pix = 45.50, pago_em = now() WHERE id = ?",
                reserva);
    }

    /** Etapa 2 do Pix da banca: preço e unidade juntos no produto; no item, preço, unidade e número juntos. */
    @Test
    void migration19GuardaPrecoEQuantidadeEmNumero() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        jdbc.update("INSERT INTO banca (associado_id, nome, nome_busca, atualizado_em) VALUES (?, 'B', 'b', now())"
                + " ON CONFLICT (associado_id) DO NOTHING", maria);
        long banca = jdbc.queryForObject("SELECT id FROM banca WHERE associado_id = ?", Long.class, maria);
        jdbc.update("""
                INSERT INTO produto (banca_id, categoria_id, nome, nome_busca, criado_em, atualizado_em)
                VALUES (?, (SELECT min(id) FROM categoria), 'Tomate', 'tomate', now(), now())
                """, banca);
        long produto = jdbc.queryForObject("SELECT id FROM produto WHERE banca_id = ?", Long.class, banca);
        assertThatThrownBy(() -> jdbc.update("UPDATE produto SET preco = 8.5 WHERE id = ?", produto))
                .as("preço sem unidade").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE produto SET preco = 8.5, unidade = 'CAIXA' WHERE id = ?",
                produto)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE produto SET preco = 0, unidade = 'KG' WHERE id = ?", produto))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("UPDATE produto SET preco = 8.5, unidade = 'KG' WHERE id = ?", produto);

        jdbc.update("""
                INSERT INTO reserva (codigo, banca_id, dia_feira, retirada_horario, fechamento_em, estado,
                                     cliente_nome, cliente_telefone, chave_idempotencia, hash_requisicao,
                                     criado_em, atualizado_em)
                VALUES ('ABCD2345', ?, DATE '2027-04-22', '08:00', now(), 'PENDENTE', 'Ana', '+5511977778888',
                        gen_random_uuid(), repeat('a', 64), now(), now())
                """, banca);
        long reserva = jdbc.queryForObject("SELECT id FROM reserva", Long.class);
        String item = "INSERT INTO reserva_item (reserva_id, produto_id, nome_produto, quantidade, ordem,"
                + " preco_unitario, unidade, quantidade_numero) VALUES (?, ?, 'Tomate', '1,5 kg', 0, ?, ?, ?)";
        assertThatThrownBy(() -> jdbc.update(item, reserva, produto, 8.5, "KG", null))
                .as("preço sem número").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(item, reserva, produto, 8.5, "KG", 0))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(item, reserva, produto, 8.5, "KG", 1.5);
        jdbc.update(item, reserva, produto, null, null, null);
    }

    /**
     * FI-S5: a configuração nasce na regra mensal por box, como antes; valor por feira só positivo; itens da conta
     * somem com o lançamento. A migration 17 tirou a coluna do arredondamento (valor exato desde 13/12/2026).
     */
    @Test
    void migration16GuardaARegraDeCobrancaEOsItensDaConta() throws Exception {
        Map<String, Object> cfg = jdbc.queryForMap(
                "SELECT regra_cobranca, valor_por_feira FROM configuracao_associacao");
        assertThat(cfg.get("regra_cobranca")).isEqualTo("MENSAL_POR_BOX");
        assertThat(cfg.get("valor_por_feira")).isNull();
        assertThat(jdbc.queryForList("SELECT column_name FROM information_schema.columns"
                + " WHERE table_name = 'configuracao_associacao'", String.class))
                .doesNotContain("arredondar_para_baixo");
        assertThatThrownBy(() -> jdbc.update("UPDATE configuracao_associacao SET regra_cobranca = 'OUTRA'"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE configuracao_associacao SET valor_por_feira = 0"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE local_feira SET valor_por_feira = -1"))
                .isInstanceOf(DataIntegrityViolationException.class);

        long maria = cadastrar("Maria", "11987654321", "483915");
        jdbc.update("""
                INSERT INTO lancamento (associado_id, tipo, competencia, descricao, valor, vencimento, estado,
                                        criado_em, atualizado_em)
                VALUES (?, 'MENSALIDADE', DATE '2027-04-01', 'Mensalidade 04/2027', 162, DATE '2027-04-10',
                        'EM_ABERTO', now(), now())
                """, maria);
        long lancamento = jdbc.queryForObject("SELECT id FROM lancamento", Long.class);
        jdbc.update("INSERT INTO lancamento_item (lancamento_id, ordem, descricao, valor) VALUES (?, 1, 'A', 162.5)",
                lancamento);
        jdbc.update("INSERT INTO lancamento_item (lancamento_id, ordem, descricao) VALUES (?, 2, 'B')", lancamento);
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO lancamento_item (lancamento_id, ordem, descricao) VALUES (?, 2, 'C')", lancamento))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("DELETE FROM lancamento");
        assertThat(contar("lancamento_item")).isZero();
    }

    /** FI-S4: a reserva guarda o lugar de retirada; as reservas antigas ficam sem lugar (colunas opcionais). */
    @Test
    void migration15GuardaOLugarDaReserva() {
        assertThat(jdbc.queryForList("""
                SELECT column_name FROM information_schema.columns
                WHERE table_name = 'reserva' AND column_name IN ('local_nome', 'local_endereco') AND is_nullable = 'YES'
                """, String.class)).containsExactlyInAnyOrder("local_nome", "local_endereco");
    }

    /** FI-S3: um dia aberto por associado e dia da semana, período coerente e uma falta por data. */
    @Test
    void migration14GuardaDiasDaBancaEFaltas() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        jdbc.update("INSERT INTO participacao (associado_id, dia_semana, inicio) VALUES (?, 4, DATE '2027-04-01')", maria);
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO participacao (associado_id, dia_semana, inicio) VALUES (?, 4, DATE '2027-05-01')", maria))
                .as("dois períodos abertos no mesmo dia").isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("INSERT INTO participacao (associado_id, dia_semana, inicio, fim)"
                + " VALUES (?, 4, DATE '2027-01-01', DATE '2027-02-01')", maria);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO participacao (associado_id, dia_semana, inicio, fim)"
                + " VALUES (?, 1, DATE '2027-04-01', DATE '2027-03-01')", maria))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO participacao (associado_id, dia_semana, inicio) VALUES (?, 8, DATE '2027-04-01')", maria))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("INSERT INTO ausencia (associado_id, data, criado_em) VALUES (?, DATE '2027-04-22', now())", maria);
        assertThatThrownBy(() -> jdbc.update(
                "INSERT INTO ausencia (associado_id, data, criado_em) VALUES (?, DATE '2027-04-22', now())", maria))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** F2-S8: nome do recebedor e cidade do Pix são opcionais, mas nunca em branco. */
    @Test
    void migration11AceitaNomeECidadeDoPixOuNulo() {
        jdbc.update("UPDATE configuracao_associacao SET pix_nome_recebedor = 'Associacao', pix_cidade = 'Brasilia'");
        jdbc.update("UPDATE configuracao_associacao SET pix_nome_recebedor = NULL, pix_cidade = NULL");
        assertThatThrownBy(() -> jdbc.update("UPDATE configuracao_associacao SET pix_nome_recebedor = '  '"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE configuracao_associacao SET pix_cidade = ''"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE configuracao_associacao SET pix_cidade = ?", "x".repeat(16)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** F2-S3: a tabela de arquivos só aceita os tipos e tamanhos previstos, e a miniatura só em imagem. */
    @Test
    void migration7LimitaTipoETamanhoDosArquivos() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'FEIRANTE'", Long.class);
        String inserir = "INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                + " miniatura, enviado_por_usuario_id, criado_em) VALUES (gen_random_uuid(), ?, ?, ?, ?, ?, ?, ?, now())";
        String sha = "a".repeat(64);
        jdbc.update(inserir, "FOTO_PRODUTO", "image/jpeg", 3, sha, new byte[3], new byte[2], usuario);
        assertThatThrownBy(() -> jdbc.update(inserir, "FOTO_PRODUTO", "image/gif", 3, sha, new byte[3], new byte[1], usuario))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir, "OUTRA", "image/jpeg", 3, sha, new byte[3], new byte[1], usuario))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir, "FOTO_PRODUTO", "image/jpeg", 4, sha, new byte[3], new byte[1], usuario))
                .as("tamanho informado diferente do real").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir, "FOTO_BANCA", "image/jpeg", 1_048_577, sha,
                new byte[1_048_577], new byte[1], usuario)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir, "COMPROVANTE", "application/pdf", 3, sha, new byte[3],
                new byte[2], usuario)).as("miniatura só em imagem").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir, "FOTO_BANCA", "image/jpeg", 3, "x", new byte[3], new byte[1], usuario))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(contar("arquivo")).isEqualTo(1);
    }

    /** F2-S1: a conta da Diretoria precisa de nome; o feirante continua sem nome em usuario (P-1). */
    @Test
    void migration6ExigeNomeSoDaDiretoria() throws Exception {
        assertThat(jdbc.queryForObject("SELECT nome FROM usuario WHERE perfil = 'DIRETORIA'", String.class))
                .isEqualTo("Diretoria");
        String inserir = "INSERT INTO usuario (perfil, login, senha_hash, nome, criado_em, atualizado_em)"
                + " VALUES ('%s', '%s', 'x', %s, now(), now())";
        assertThatThrownBy(() -> jdbc.update(inserir.formatted("DIRETORIA", "sem-nome@teste.local", "NULL")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(inserir.formatted("DIRETORIA", "branco@teste.local", "'   '")))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(inserir.formatted("FEIRANTE", "+5511987654321", "NULL"));
        cadastrar("Maria", "11912345678", "483915");
        assertThat(jdbc.queryForObject("SELECT nome FROM usuario WHERE login = '+5511912345678'", String.class))
                .isNull();
    }

    /** F2-S1: num banco que já tem a conta inicial (instalação da Fase 1), a migration 6 dá a ela o nome padrão. */
    @Test
    void migration6DaNomeAContaQueJaExistia() {
        String esquema = "fase1_existente";
        jdbc.execute("DROP SCHEMA IF EXISTS " + esquema + " CASCADE");
        try {
            Flyway ate5 = Flyway.configure().dataSource(dataSource).schemas(esquema).createSchemas(true)
                    .target(MigrationVersion.fromVersion("5")).load();
            ate5.migrate();
            jdbc.update("INSERT INTO " + esquema + ".usuario (perfil, login, senha_hash, criado_em, atualizado_em)"
                    + " VALUES ('DIRETORIA', 'antiga@teste.local', 'x', now(), now())");
            Flyway.configure().dataSource(dataSource).schemas(esquema).load().migrate();
            assertThat(jdbc.queryForObject("SELECT nome FROM " + esquema + ".usuario", String.class))
                    .isEqualTo("Diretoria");
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS " + esquema + " CASCADE");
        }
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
        assertThat(linha.get("pix_nome_recebedor")).isNull();
        assertThat(linha.get("pix_cidade")).isNull();
        assertThat(jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'configuracao_associacao'"
                        + " ORDER BY ordinal_position", String.class))
                .containsExactly("id", "limite_reservas_pendentes", "atualizado_em", "valor_padrao_box",
                        "dia_vencimento", "tolerancia_dias", "chave_pix", "whatsapp_associacao", "pix_nome_recebedor",
                        "pix_cidade", "regra_cobranca", "valor_por_feira");
        // FI-S5: começa na regra de sempre (mensal por box), sem valor por feira (sem arredondamento desde a V17).
        assertThat(linha.get("regra_cobranca")).isEqualTo("MENSAL_POR_BOX");
        assertThat(linha.get("valor_por_feira")).isNull();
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
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history", Integer.class)).isEqualTo(21);
    }

    /** F2-S4: comprovante só com prazo de apagar depois da baixa ou do cancelamento, e um por lançamento. */
    @Test
    void bancoRecusaComprovanteIncoerente() throws Exception {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        long associado = cadastrar("Maria", "11987654321", "483915");
        java.util.UUID arquivo = java.util.UUID.randomUUID();
        jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                + " enviado_por_usuario_id, criado_em) VALUES (?, 'COMPROVANTE', 'image/jpeg', 3, ?, ?, ?, now())",
                arquivo, "a".repeat(64), new byte[] {1, 2, 3}, usuario);
        String aberto = "INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado,"
                + " comprovante_arquivo_id, %s criado_em, atualizado_em) VALUES (" + associado
                + ", 'TAXA', 'x', 10, current_date, 'EM_ABERTO', '" + arquivo + "', %s now(), now())";
        assertThatThrownBy(() -> jdbc.update(aberto.formatted("comprovante_apagar_em,", "now(),")))
                .isInstanceOf(DataIntegrityViolationException.class);
        String pago = "INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado,"
                + " pago_em, forma_pagamento, baixa_usuario_id, comprovante_arquivo_id, %s criado_em, atualizado_em)"
                + " VALUES (" + associado + ", 'TAXA', 'x', 10, current_date, 'PAGO', current_date, 'PIX', "
                + usuario + ", '" + arquivo + "', %s now(), now())";
        assertThatThrownBy(() -> jdbc.update(pago.formatted("", "")))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(aberto.formatted("", ""));
        assertThatThrownBy(() -> jdbc.update(aberto.formatted("", "")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** F2-S5: um arquivo serve à foto de um associado só, e o arquivo em uso não pode ser apagado. */
    @Test
    void migration9LigaAFotoAoAssociado() throws Exception {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        long maria = cadastrar("Maria", "11987654321", "483915");
        long joao = cadastrar("João", "11987654322", "483916");
        java.util.UUID arquivo = java.util.UUID.randomUUID();
        jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                + " enviado_por_usuario_id, criado_em) VALUES (?, 'FOTO_ASSOCIADO', 'image/jpeg', 3, ?, ?, ?, now())",
                arquivo, "a".repeat(64), new byte[] {1, 2, 3}, usuario);
        jdbc.update("UPDATE associado SET foto_arquivo_id = ? WHERE id = ?", arquivo, maria);
        assertThatThrownBy(() -> jdbc.update("UPDATE associado SET foto_arquivo_id = ? WHERE id = ?", arquivo, joao))
                .as("a mesma foto em dois associados").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM arquivo WHERE id = ?", arquivo))
                .as("arquivo ainda usado").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE associado SET foto_arquivo_id = ? WHERE id = ?",
                java.util.UUID.randomUUID(), joao)).as("arquivo que não existe")
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** F2-S6: um arquivo serve ao documento de um comunicado só, e comunicado retirado não guarda documento. */
    @Test
    void migration10LigaODocumentoAoComunicado() {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        java.util.UUID arquivo = java.util.UUID.randomUUID();
        jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                + " enviado_por_usuario_id, criado_em) VALUES (?, 'DOCUMENTO_MURAL', 'application/pdf', 3, ?, ?, ?,"
                + " now())", arquivo, "a".repeat(64), new byte[] {1, 2, 3}, usuario);
        String inserir = "INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, autor_usuario_id,"
                + " ativo, documento_arquivo_id) VALUES ('Ata', 'Texto', 'INTERNO', now(), ?, ?, ?)";
        assertThatThrownBy(() -> jdbc.update(inserir, usuario, false, arquivo))
                .as("retirado com documento").isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(inserir, usuario, true, arquivo);
        assertThatThrownBy(() -> jdbc.update(inserir, usuario, true, arquivo))
                .as("o mesmo documento em dois comunicados").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM arquivo WHERE id = ?", arquivo))
                .as("arquivo ainda usado").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE comunicado SET ativo = false WHERE documento_arquivo_id = ?",
                arquivo)).as("retirar sem tirar o documento").isInstanceOf(DataIntegrityViolationException.class);
    }
}
