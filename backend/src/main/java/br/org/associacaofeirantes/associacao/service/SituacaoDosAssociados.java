package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.MudancaDeStatus;
import br.org.associacaofeirantes.associacao.domain.OrigemMudancaStatus;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.MudancaDeStatusRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Aplica o resultado da cobrança no associado. Nunca toca {@code suspenso} (RN-STA-03). */
@Service
class SituacaoDosAssociados implements SituacaoDoAssociado {

    static final String MOTIVO_INADIMPLENTE = "Lançamento vencido em aberto";
    static final String MOTIVO_REGULARIZADO = "Sem lançamento vencido em aberto";

    private final AssociadoRepository associados;
    private final MudancaDeStatusRepository historico;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    SituacaoDosAssociados(AssociadoRepository associados, MudancaDeStatusRepository historico, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.associados = associados;
        this.historico = historico;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Long> idsReavaliaveis() {
        return associados.idsDiferentesDe(StatusAssociado.SUSPENSO);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean bloquear(long associadoId) {
        return associados.bloquearPorId(associadoId).map(a -> a.status() != StatusAssociado.SUSPENSO)
                .orElse(false);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Efeito aplicar(long associadoId, LocalDate inadimplenteDesde, boolean visivelNaVitrine) {
        Associado a = associados.bloquearPorId(associadoId).orElseThrow();
        if (a.status() == StatusAssociado.SUSPENSO) {
            return Efeito.NENHUM;
        }
        StatusAssociado anterior = a.status();
        StatusAssociado novo = inadimplenteDesde == null ? StatusAssociado.ATIVO : StatusAssociado.INADIMPLENTE;
        boolean mudouStatus = anterior != novo;
        boolean mudouDesde = !Objects.equals(a.inadimplenteDesde(), inadimplenteDesde);
        boolean mudouVisibilidade = a.visivelVitrine() != visivelNaVitrine;
        if (!mudouStatus && !mudouDesde && !mudouVisibilidade) {
            return Efeito.NENHUM;
        }
        var agora = relogio.instant();
        a.aplicarInadimplencia(novo, inadimplenteDesde, visivelNaVitrine, agora);
        associados.saveAndFlush(a);
        if (mudouVisibilidade) {
            vitrine.mudouParaTodas(); // a banca saiu da vitrine ou voltou
        }
        if (mudouStatus) {
            historico.save(MudancaDeStatus.registrar(a.id(), anterior, novo, OrigemMudancaStatus.SISTEMA, null,
                    novo == StatusAssociado.INADIMPLENTE ? MOTIVO_INADIMPLENTE : MOTIVO_REGULARIZADO, agora));
            return novo == StatusAssociado.INADIMPLENTE ? Efeito.FICOU_INADIMPLENTE : Efeito.VOLTOU_ATIVO;
        }
        return mudouVisibilidade ? Efeito.MUDOU_VISIBILIDADE : Efeito.MUDOU_DESDE;
    }
}
