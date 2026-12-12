package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Configuracao;
import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import br.org.associacaofeirantes.shared.util.TextoDoPix;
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
 * Configuração única da associação (US-11, RN-MEN-01). Linha única, gravada por inteiro. Mudar a tolerância
 * recalcula na mesma transação quem aparece na vitrine (S7, Arquitetura 6.5).
 */
@Service
public class ConfiguracaoService {

    public static final int TOLERANCIA_PADRAO = 15;
    /** Tamanhos do padrão do Pix (BR Code, campos 59 e 60). */
    public static final int TAMANHO_NOME_RECEBEDOR = 25;
    public static final int TAMANHO_CIDADE = 15;

    private final JdbcClient jdbc;
    private final ConfiguracaoDaAssociacao leitura;
    private final ReavaliadorDeInadimplencia reavaliador;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    ConfiguracaoService(JdbcClient jdbc, ConfiguracaoDaAssociacao leitura, ReavaliadorDeInadimplencia reavaliador,
            AuditoriaService auditoria, Clock relogio) {
        this.jdbc = jdbc;
        this.leitura = leitura;
        this.reavaliador = reavaliador;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /** Valores novos pedidos pela Diretoria. {@code toleranciaDias} e {@code limite} omitidos têm regra própria. */
    public record Alteracao(BigDecimal valorPadraoBox, Integer diaVencimento, Integer toleranciaDias,
            String chavePix, String whatsappAssociacao, Integer limiteReservasPendentes, String pixNomeRecebedor,
            String pixCidade) {
    }

    @Transactional(readOnly = true)
    public Configuracao atual() {
        return leitura.atual();
    }

    /**
     * Substitui a configuração inteira. Só o que mudou vai para a auditoria; Pix, WhatsApp, nome do recebedor e cidade
     * sem o valor (C-12 da F2-S8).
     */
    @Transactional
    public Configuracao atualizar(Alteracao a, long autorUsuarioId) {
        Configuracao antes = atual();
        String whatsapp = a.whatsappAssociacao() == null || a.whatsappAssociacao().isBlank() ? null
                : Telefone.normalizar(a.whatsappAssociacao()).orElseThrow(() -> NegocioException.campoInvalido(
                        "whatsappAssociacao", "WhatsApp inválido. Use DDD e número."));
        String pix = a.chavePix() == null || a.chavePix().isBlank() ? null : a.chavePix().trim();
        String nomeRecebedor = textoDoPix(a.pixNomeRecebedor(), "pixNomeRecebedor", TAMANHO_NOME_RECEBEDOR,
                "O nome do recebedor pode ter até 25 caracteres.");
        String cidade = textoDoPix(a.pixCidade(), "pixCidade", TAMANHO_CIDADE,
                "A cidade pode ter até 15 caracteres.");
        Configuracao depois = new Configuracao(
                a.valorPadraoBox() == null ? null : a.valorPadraoBox().setScale(2),
                a.diaVencimento(),
                a.toleranciaDias() == null ? TOLERANCIA_PADRAO : a.toleranciaDias(),
                pix, whatsapp,
                a.limiteReservasPendentes() == null ? antes.limiteReservasPendentes() : a.limiteReservasPendentes(),
                nomeRecebedor, cidade);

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
        if (!Objects.equals(antes.pixNomeRecebedor(), depois.pixNomeRecebedor())) {
            mudancas.put("pixNomeRecebedor", Map.of("alterado", true));
        }
        if (!Objects.equals(antes.pixCidade(), depois.pixCidade())) {
            mudancas.put("pixCidade", Map.of("alterado", true));
        }
        if (mudancas.isEmpty()) {
            return antes;
        }
        jdbc.sql("""
                UPDATE configuracao_associacao
                SET valor_padrao_box = :valor, dia_vencimento = :dia, tolerancia_dias = :tolerancia,
                    chave_pix = :pix, whatsapp_associacao = :whatsapp, limite_reservas_pendentes = :limite,
                    pix_nome_recebedor = :nomeRecebedor, pix_cidade = :cidade, atualizado_em = :agora
                WHERE id = 1
                """)
                .param("valor", depois.valorPadraoBox())
                .param("dia", depois.diaVencimento(), java.sql.Types.SMALLINT)
                .param("tolerancia", depois.toleranciaDias())
                .param("pix", depois.chavePix())
                .param("whatsapp", depois.whatsappAssociacao())
                .param("limite", depois.limiteReservasPendentes())
                .param("nomeRecebedor", depois.pixNomeRecebedor())
                .param("cidade", depois.pixCidade())
                .param("agora", Timestamp.from(relogio.instant()))
                .update();
        auditoria.registrar("configuracao", 1, "CONFIGURACAO_ALTERADA", autorUsuarioId, mudancas);
        if (antes.toleranciaDias() != depois.toleranciaDias()) {
            reavaliador.reavaliarTodos();
        }
        return depois;
    }

    /** Nome do recebedor e cidade do Pix com valor (F2-S8, C-7): vazio vira nulo; símbolos e excesso são recusados. */
    private static String textoDoPix(String entrada, String campo, int tamanho, String mensagemDeTamanho) {
        String texto = TextoDoPix.limpar(entrada).orElse(null);
        if (texto == null) {
            return null;
        }
        if (texto.length() > tamanho) {
            throw NegocioException.campoInvalido(campo, mensagemDeTamanho);
        }
        if (!TextoDoPix.aceito(texto)) {
            throw NegocioException.campoInvalido(campo, "Use só letras, números, espaço, ponto ou hífen.");
        }
        return texto;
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
