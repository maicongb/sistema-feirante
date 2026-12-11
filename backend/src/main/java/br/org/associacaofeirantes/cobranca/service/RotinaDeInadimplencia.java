package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado;
import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado.Efeito;
import java.util.EnumMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * A rotina diária (Arquitetura 3.3): reavalia cada associado não suspenso, cada um na sua transação. Uma falha em
 * um associado é registrada e não interrompe os demais; a próxima execução recalcula tudo.
 */
@Service
public class RotinaDeInadimplencia {

    private static final Logger LOG = LoggerFactory.getLogger(RotinaDeInadimplencia.class);

    public record Resumo(int verificados, int falhas, Map<Efeito, Integer> efeitos) {

        public int de(Efeito efeito) {
            return efeitos.getOrDefault(efeito, 0);
        }
    }

    private final SituacaoDoAssociado situacao;
    private final ReavaliacaoDeInadimplencia reavaliacao;

    RotinaDeInadimplencia(SituacaoDoAssociado situacao, ReavaliacaoDeInadimplencia reavaliacao) {
        this.situacao = situacao;
        this.reavaliacao = reavaliacao;
    }

    public Resumo executar() {
        Map<Efeito, Integer> efeitos = new EnumMap<>(Efeito.class);
        int verificados = 0;
        int falhas = 0;
        for (long id : situacao.idsReavaliaveis()) {
            try {
                efeitos.merge(reavaliacao.reavaliarComEfeito(id), 1, Integer::sum);
                verificados++;
            } catch (RuntimeException e) {
                falhas++;
                // Só o tipo vai para o log: mensagens de exceção podem carregar dado pessoal.
                LOG.error("A reavaliação do associado {} falhou ({}); a próxima execução tenta de novo.", id,
                        e.getClass().getSimpleName());
            }
        }
        LOG.info("Inadimplência: {} verificados, {} falhas, {} ficaram inadimplentes, {} voltaram a ativo, "
                + "{} mudaram a visibilidade.", verificados, falhas, efeitos.getOrDefault(Efeito.FICOU_INADIMPLENTE, 0),
                efeitos.getOrDefault(Efeito.VOLTOU_ATIVO, 0), efeitos.getOrDefault(Efeito.MUDOU_VISIBILIDADE, 0));
        return new Resumo(verificados, falhas, efeitos);
    }
}
