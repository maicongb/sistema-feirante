package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Configuração única da associação (US-11, RN-MEN-01). Linha única, gravada por inteiro. A tolerância é só
 * guardada na S6: quem a aplica na vitrine é a S7.
 */
@Service
public class ConfiguracaoService implements ConfiguracaoDaAssociacao {

    public static final int TOLERANCIA_PADRAO = 15;

    private final JdbcClient jdbc;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    ConfiguracaoService(JdbcClient jdbc, AuditoriaService auditoria, Clock relogio) {
        this.jdbc = jdbc;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /** Valores novos pedidos pela Diretoria. {@code toleranciaDias} e {@code limite} omitidos têm regra própria. */
    public record Alteracao(BigDecimal valorPadraoBox, Integer diaVencimento, Integer toleranciaDias,
            String chavePix, String whatsappAssociacao, Integer limiteReservasPendentes) {
    }

    @Override
    @Transactional(readOnly = true)
    public Configuracao atual() {
        return jdbc.sql("""
                SELECT valor_padrao_box, dia_vencimento, tolerancia_dias, chave_pix, whatsapp_associacao,
                       limite_reservas_pendentes
                FROM configuracao_associacao WHERE id = 1
                """).query((rs, n) -> new Configuracao(rs.getBigDecimal("valor_padrao_box"),
                        rs.getObject("dia_vencimento", Integer.class), rs.getInt("tolerancia_dias"),
                        rs.getString("chave_pix"), rs.getString("whatsapp_associacao"),
                        rs.getInt("limite_reservas_pendentes")))
                .single();
    }

    /** Substitui a configuração inteira. Só o que mudou vai para a auditoria, e Pix e WhatsApp sem o valor. */
    @Transactional
    public Configuracao atualizar(Alteracao a, long autorUsuarioId) {
        Configuracao antes = atual();
        String whatsapp = a.whatsappAssociacao() == null || a.whatsappAssociacao().isBlank() ? null
                : Telefone.normalizar(a.whatsappAssociacao()).orElseThrow(() -> NegocioException.campoInvalido(
                        "whatsappAssociacao", "WhatsApp inválido. Use DDD e número."));
        String pix = a.chavePix() == null || a.chavePix().isBlank() ? null : a.chavePix().trim();
        Configuracao depois = new Configuracao(
                a.valorPadraoBox() == null ? null : a.valorPadraoBox().setScale(2),
                a.diaVencimento(),
                a.toleranciaDias() == null ? TOLERANCIA_PADRAO : a.toleranciaDias(),
                pix, whatsapp,
                a.limiteReservasPendentes() == null ? antes.limiteReservasPendentes() : a.limiteReservasPendentes());

        Map<String, Object> mudancas = new LinkedHashMap<>();
        registrarSeMudou(mudancas, "valorPadraoBox", antes.valorPadraoBox(), depois.valorPadraoBox());
        registrarSeMudou(mudancas, "diaVencimento", antes.diaVencimento(), depois.diaVencimento());
        registrarSeMudou(mudancas, "toleranciaDias", antes.toleranciaDias(), depois.toleranciaDias());
        registrarSeMudou(mudancas, "limiteReservasPendentes", antes.limiteReservasPendentes(),
                depois.limiteReservasPendentes());
        if (!Objects.equals(antes.chavePix(), depois.chavePix())) {
            mudancas.put("chavePix", Map.of("alterado", true));
        }
        if (!Objects.equals(antes.whatsappAssociacao(), depois.whatsappAssociacao())) {
            mudancas.put("whatsappAssociacao", Map.of("alterado", true));
        }
        if (mudancas.isEmpty()) {
            return antes;
        }
        jdbc.sql("""
                UPDATE configuracao_associacao
                SET valor_padrao_box = :valor, dia_vencimento = :dia, tolerancia_dias = :tolerancia,
                    chave_pix = :pix, whatsapp_associacao = :whatsapp, limite_reservas_pendentes = :limite,
                    atualizado_em = :agora
                WHERE id = 1
                """)
                .param("valor", depois.valorPadraoBox())
                .param("dia", depois.diaVencimento(), java.sql.Types.SMALLINT)
                .param("tolerancia", depois.toleranciaDias())
                .param("pix", depois.chavePix())
                .param("whatsapp", depois.whatsappAssociacao())
                .param("limite", depois.limiteReservasPendentes())
                .param("agora", Timestamp.from(relogio.instant()))
                .update();
        auditoria.registrar("configuracao", 1, "CONFIGURACAO_ALTERADA", autorUsuarioId, mudancas);
        return depois;
    }

    private static void registrarSeMudou(Map<String, Object> mudancas, String campo, Object antes, Object depois) {
        if (!Objects.equals(antes, depois)) {
            Map<String, Object> par = new LinkedHashMap<>();
            par.put("de", antes == null ? null : antes.toString());
            par.put("para", depois == null ? null : depois.toString());
            mudancas.put(campo, par);
        }
    }
}
