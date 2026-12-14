package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Configuracao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Regra;
import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.auth.api.ConfirmacaoDeSenha;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import br.org.associacaofeirantes.shared.util.TextoDoPix;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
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
    private final ConfirmacaoDeSenha confirmacao;
    private final Clock relogio;

    /** SEG-02: por quanto tempo todas as contas da Diretoria veem o aviso de que o destino do dinheiro mudou. */
    public static final Duration AVISO_DE_MUDANCA_NO_PIX = Duration.ofDays(7);
    /** Campos que decidem para onde vai o dinheiro ou com quem o feirante fala: mudar pede a senha (SEG-02). */
    static final List<String> CAMPOS_SENSIVEIS = List.of("chavePix", "pixNomeRecebedor", "pixCidade",
            "whatsappAssociacao");

    ConfiguracaoService(JdbcClient jdbc, ConfiguracaoDaAssociacao leitura, ReavaliadorDeInadimplencia reavaliador,
            AuditoriaService auditoria, ConfirmacaoDeSenha confirmacao, Clock relogio) {
        this.jdbc = jdbc;
        this.leitura = leitura;
        this.reavaliador = reavaliador;
        this.auditoria = auditoria;
        this.confirmacao = confirmacao;
        this.relogio = relogio;
    }

    /**
     * Valores novos pedidos pela Diretoria. {@code toleranciaDias} e {@code limite} omitidos têm regra própria.
     * Regra omitida (FI-S5) fica como está, para quem ainda não manda esse campo. {@code senhaAtual} só é exigida
     * quando muda chave Pix, nome do recebedor, cidade ou WhatsApp (SEG-02).
     */
    public record Alteracao(BigDecimal valorPadraoBox, Integer diaVencimento, Integer toleranciaDias,
            String chavePix, String whatsappAssociacao, Integer limiteReservasPendentes, String pixNomeRecebedor,
            String pixCidade, String regraCobranca, BigDecimal valorPorFeira, String senhaAtual) {
    }

    /** SEG-02: uma mudança recente no destino do Pix ou no WhatsApp, para o aviso a todas as contas da Diretoria. */
    public record MudancaSensivel(Instant quando, List<String> campos) {
    }

    @Transactional(readOnly = true)
    public Configuracao atual() {
        return leitura.atual();
    }

    /**
     * Substitui a configuração inteira. Só o que mudou vai para a auditoria. Chave Pix, nome do recebedor, cidade e
     * WhatsApp pedem a senha de quem muda e entram na auditoria com o valor de antes e o de depois (SEG-02, revê a
     * C-12 da F2-S8): os quatro já aparecem para todo feirante na tela de pagamento ou na vitrine.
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
                nomeRecebedor, cidade, regra(a.regraCobranca(), antes.regraCobranca()),
                a.valorPorFeira() == null ? null : a.valorPorFeira().setScale(2));

        if (depois.regraCobranca().porDia() && depois.valorPorFeira() == null) {
            throw NegocioException.campoInvalido("valorPorFeira",
                    "Informe o valor por feira para cobrar por dia de feira.");
        }

        Map<String, Object> mudancas = new LinkedHashMap<>();
        registrarSeMudou(mudancas, "valorPadraoBox", antes.valorPadraoBox(), depois.valorPadraoBox());
        registrarSeMudou(mudancas, "diaVencimento", antes.diaVencimento(), depois.diaVencimento());
        registrarSeMudou(mudancas, "toleranciaDias", antes.toleranciaDias(), depois.toleranciaDias());
        registrarSeMudou(mudancas, "limiteReservasPendentes", antes.limiteReservasPendentes(),
                depois.limiteReservasPendentes());
        registrarSeMudou(mudancas, "regraCobranca", antes.regraCobranca(), depois.regraCobranca());
        registrarSeMudou(mudancas, "valorPorFeira", antes.valorPorFeira(), depois.valorPorFeira());
        registrarSeMudou(mudancas, "chavePix", antes.chavePix(), depois.chavePix());
        registrarSeMudou(mudancas, "pixNomeRecebedor", antes.pixNomeRecebedor(), depois.pixNomeRecebedor());
        registrarSeMudou(mudancas, "pixCidade", antes.pixCidade(), depois.pixCidade());
        registrarSeMudou(mudancas, "whatsappAssociacao", antes.whatsappAssociacao(), depois.whatsappAssociacao());
        if (mudancas.isEmpty()) {
            return antes;
        }
        if (CAMPOS_SENSIVEIS.stream().anyMatch(mudancas::containsKey)) {
            confirmacao.confirmar(autorUsuarioId, a.senhaAtual(), "senhaAtual");
        }
        jdbc.sql("""
                UPDATE configuracao_associacao
                SET valor_padrao_box = :valor, dia_vencimento = :dia, tolerancia_dias = :tolerancia,
                    chave_pix = :pix, whatsapp_associacao = :whatsapp, limite_reservas_pendentes = :limite,
                    pix_nome_recebedor = :nomeRecebedor, pix_cidade = :cidade, regra_cobranca = :regra,
                    valor_por_feira = :valorPorFeira, atualizado_em = :agora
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
                .param("regra", depois.regraCobranca().name())
                .param("valorPorFeira", depois.valorPorFeira())
                .param("agora", Timestamp.from(relogio.instant()))
                .update();
        auditoria.registrar("configuracao", 1, "CONFIGURACAO_ALTERADA", autorUsuarioId, mudancas);
        if (antes.toleranciaDias() != depois.toleranciaDias()) {
            reavaliador.reavaliarTodos();
        }
        return depois;
    }

    /** FI-S5: regra omitida fica como está; texto desconhecido é recusado no campo. */
    private static Regra regra(String texto, Regra atual) {
        if (texto == null || texto.isBlank()) {
            return atual;
        }
        try {
            return Regra.valueOf(texto.trim());
        } catch (IllegalArgumentException e) {
            throw NegocioException.campoInvalido("regraCobranca", "Escolha a regra de cobrança.");
        }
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

    /**
     * SEG-02: mudanças na chave Pix, no recebedor, na cidade ou no WhatsApp dos últimos 7 dias, da mais nova para a
     * mais velha. Todas as contas da Diretoria veem o aviso, sem poder escondê-lo, para notar uma troca que ninguém
     * combinou.
     */
    @Transactional(readOnly = true)
    public List<MudancaSensivel> mudancasSensiveisRecentes() {
        Instant desde = relogio.instant().minus(AVISO_DE_MUDANCA_NO_PIX);
        // jsonb_exists em vez do operador "?", que o driver JDBC confunde com parâmetro.
        String campos = "ARRAY['" + String.join("','", CAMPOS_SENSIVEIS) + "']";
        return jdbc.sql("""
                SELECT criado_em,
                       ARRAY(SELECT c FROM unnest(%1$s) AS c WHERE jsonb_exists(detalhe, c)) AS campos
                FROM auditoria
                WHERE entidade = 'configuracao' AND acao = 'CONFIGURACAO_ALTERADA' AND criado_em >= :desde
                  AND jsonb_exists_any(detalhe, %1$s)
                ORDER BY criado_em DESC, id DESC
                LIMIT 20
                """.formatted(campos))
                .param("desde", Timestamp.from(desde))
                .query((rs, i) -> new MudancaSensivel(rs.getTimestamp("criado_em").toInstant(),
                        List.of((String[]) rs.getArray("campos").getArray())))
                .list();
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
