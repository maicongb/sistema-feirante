package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Regra;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Leitura da configuração única, exposta aos outros módulos. Separada da escrita ({@link ConfiguracaoService})
 * porque a escrita chama a cobrança, e a cobrança lê a configuração: sem isso os dois beans se enrolariam.
 */
@Service
class LeituraDaConfiguracao implements ConfiguracaoDaAssociacao {

    private final JdbcClient jdbc;

    LeituraDaConfiguracao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public Configuracao atual() {
        return jdbc.sql("""
                SELECT valor_padrao_box, dia_vencimento, tolerancia_dias, chave_pix, whatsapp_associacao,
                       limite_reservas_pendentes, pix_nome_recebedor, pix_cidade, regra_cobranca, valor_por_feira,
                       arredondar_para_baixo
                FROM configuracao_associacao WHERE id = 1
                """).query((rs, n) -> new Configuracao(rs.getBigDecimal("valor_padrao_box"),
                        rs.getObject("dia_vencimento", Integer.class), rs.getInt("tolerancia_dias"),
                        rs.getString("chave_pix"), rs.getString("whatsapp_associacao"),
                        rs.getInt("limite_reservas_pendentes"), rs.getString("pix_nome_recebedor"),
                        rs.getString("pix_cidade"), Regra.valueOf(rs.getString("regra_cobranca")),
                        rs.getBigDecimal("valor_por_feira"), rs.getBoolean("arredondar_para_baixo")))
                .single();
    }
}
