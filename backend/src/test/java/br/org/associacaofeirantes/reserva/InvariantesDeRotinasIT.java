package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * S9: as consultas de deploy/verificar-lgpd.sql (a mesma que deploy/restaurar.sh executa) enxergam rotinas
 * paradas e voltam a zero depois que elas rodam. Prova que a verificação pós-restauração funciona de verdade.
 */
class InvariantesDeRotinasIT extends IntegracaoBase {

    private static final Path SQL = Path.of("..", "deploy", "verificar-lgpd.sql");

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private long violacoes() throws Exception {
        String consulta = Files.readString(SQL);
        List<Map<String, Object>> linhas = jdbc.queryForList(consulta);
        assertThat(linhas).extracting(l -> l.get("invariante")).containsExactly(
                "reservas_com_dado_pessoal_alem_de_30_dias", "reservas_abertas_com_prazo_vencido",
                "comprovantes_alem_de_90_dias", "comprovantes_sem_lancamento", "fotos_de_associado_sem_associado",
                "documentos_do_mural_sem_comunicado");
        return linhas.stream().mapToLong(l -> ((Number) l.get("violacoes")).longValue()).sum();
    }

    @Test
    void rotinasParadasViolamAsInvariantesEElasVoltamAZeroDepoisDeRodar() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        assertThat(violacoes()).isZero();

        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1]))
                .andExpect(status().isCreated());
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isCreated());
        long velha = jdbc.queryForObject("SELECT min(id) FROM reserva", Long.class);
        Timestamp haTrintaEUmDias = Timestamp.from(relogio.instant().minus(Duration.ofDays(31)));
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?", haTrintaEUmDias, velha);
        // A outra ficou pendente e o prazo dela venceu há duas horas (sistema parado).
        jdbc.update("UPDATE reserva SET fechamento_em = ? WHERE id <> ?",
                Timestamp.from(relogio.instant().minus(Duration.ofHours(2))), velha);
        jdbc.update("UPDATE reserva SET fechamento_em = ? WHERE id = ?",
                Timestamp.from(relogio.instant().plus(Duration.ofHours(2))), velha);

        assertThat(violacoes()).as("duas violações com as rotinas paradas").isEqualTo(2);

        ciclo.expirar();
        ciclo.anonimizar();

        assertThat(violacoes()).isZero();
    }

    /** F2-S4: comprovante esquecido além do prazo ou solto, sem lançamento, também acusa. */
    @Test
    void comprovanteAlemDoPrazoOuSemLancamentoViolaAsInvariantes() throws Exception {
        long associado = cadastrar("Maria", "11987654321", "483915");
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        UUID esquecido = UUID.randomUUID();
        UUID solto = UUID.randomUUID();
        for (UUID id : List.of(esquecido, solto)) {
            jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                    + " enviado_por_usuario_id, criado_em) VALUES (?, 'COMPROVANTE', 'image/jpeg', 3, ?, ?, ?, now())",
                    id, "b".repeat(64), new byte[] {1, 2, 3}, usuario);
        }
        jdbc.update("INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado, pago_em,"
                + " forma_pagamento, baixa_usuario_id, comprovante_arquivo_id, comprovante_apagar_em, criado_em,"
                + " atualizado_em) VALUES (?, 'TAXA', 'x', 10, current_date, 'PAGO', current_date, 'PIX', ?, ?,"
                + " now() - interval '2 days', now(), now())", associado, usuario, esquecido);

        assertThat(violacoes()).isEqualTo(2);
    }

    /** F2-S5: foto de associado solta, sem associado que a use, também acusa. A que está em uso não. */
    @Test
    void fotoDeAssociadoSoltaViolaAInvariante() throws Exception {
        long associado = cadastrar("Maria", "11987654321", "483915");
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        UUID emUso = UUID.randomUUID();
        UUID solta = UUID.randomUUID();
        for (UUID id : List.of(emUso, solta)) {
            jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                    + " enviado_por_usuario_id, criado_em) VALUES (?, 'FOTO_ASSOCIADO', 'image/jpeg', 3, ?, ?, ?,"
                    + " now())", id, "c".repeat(64), new byte[] {1, 2, 3}, usuario);
        }
        jdbc.update("UPDATE associado SET foto_arquivo_id = ? WHERE id = ?", emUso, associado);

        assertThat(violacoes()).isEqualTo(1);
    }

    /** F2-S6: documento do mural solto, sem comunicado que o use, também acusa. O que está em uso não. */
    @Test
    void documentoDoMuralSoltoViolaAInvariante() throws Exception {
        long usuario = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        UUID emUso = UUID.randomUUID();
        UUID solto = UUID.randomUUID();
        for (UUID id : List.of(emUso, solto)) {
            jdbc.update("INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo,"
                    + " enviado_por_usuario_id, criado_em) VALUES (?, 'DOCUMENTO_MURAL', 'application/pdf', 3, ?, ?,"
                    + " ?, now())", id, "d".repeat(64), new byte[] {1, 2, 3}, usuario);
        }
        jdbc.update("INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, autor_usuario_id,"
                + " documento_arquivo_id) VALUES ('Ata', 'Texto', 'INTERNO', now(), ?, ?)", usuario, emUso);

        assertThat(violacoes()).isEqualTo(1);
    }
}
