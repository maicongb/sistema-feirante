package br.org.associacaofeirantes.comunicado.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.Finalidade;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc.Linha;
import br.org.associacaofeirantes.comunicado.service.ComunicadoService.Admin;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Documento em PDF no comunicado (F2-S6, US-47, DF-10). Só a Diretoria anexa, troca e remove. Baixa quem pode ler o
 * comunicado agora: Diretoria e feirante, qualquer vigente; visitante, só o público vigente (RN-ARQ-04). Vencido ou
 * retirado, ninguém baixa (RN-ARQ-08, C-4). Baixar não marca como lido (C-5).
 */
@Service
public class DocumentoDoComunicado {

    private final ComunicadoJdbc repositorio;
    private final ComunicadoService comunicados;
    private final Arquivos arquivos;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    DocumentoDoComunicado(ComunicadoJdbc repositorio, ComunicadoService comunicados, Arquivos arquivos,
            AuditoriaService auditoria, Clock relogio) {
        this.repositorio = repositorio;
        this.comunicados = comunicados;
        this.arquivos = arquivos;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /**
     * Confere e guarda o PDF, troca a referência e apaga o anterior, tudo na mesma transação: PDF recusado não muda
     * nada. A auditoria guarda quem anexou, sem o conteúdo nem o id do arquivo (C-7).
     */
    @Transactional
    public Admin anexar(long comunicadoId, long usuarioId, byte[] pdf) {
        Linha atual = bloquear(comunicadoId);
        if (!atual.ativo()) {
            throw new NegocioException(HttpStatus.CONFLICT, "COMUNICADO_RETIRADO",
                    "Este comunicado foi retirado e não pode ser editado.");
        }
        UUID novo = arquivos.guardarPdf(Finalidade.DOCUMENTO_MURAL, pdf, usuarioId);
        repositorio.trocarDocumento(comunicadoId, novo);
        apagarSeHouver(atual.documentoId());
        auditoria.registrar("comunicado", comunicadoId, "DOCUMENTO_ANEXADO", usuarioId,
                Map.of("troca", atual.documentoId() != null));
        return comunicados.admin(comunicadoId);
    }

    /** Sem documento (ou retirado, que nunca tem), responde igual e não registra nada. */
    @Transactional
    public Admin remover(long comunicadoId, long usuarioId) {
        Linha atual = bloquear(comunicadoId);
        if (atual.documentoId() != null) {
            repositorio.trocarDocumento(comunicadoId, null);
            arquivos.apagar(atual.documentoId());
            auditoria.registrar("comunicado", comunicadoId, "DOCUMENTO_REMOVIDO", usuarioId, Map.of());
        }
        return comunicados.admin(comunicadoId);
    }

    /** Diretoria: o documento de qualquer comunicado vigente. */
    @Transactional(readOnly = true)
    public byte[] daDiretoria(long comunicadoId) {
        return baixar(comunicadoId, false);
    }

    /** Feirante: o documento de um comunicado vigente, interno ou público, em qualquer status (como a leitura). */
    @Transactional(readOnly = true)
    public byte[] doFeirante(long comunicadoId) {
        return baixar(comunicadoId, false);
    }

    /**
     * Visitante: só de comunicado público e vigente. Interno, vencido, retirado, sem documento e inexistente
     * respondem igual, sem contar que o comunicado existe.
     */
    @Transactional(readOnly = true)
    public byte[] publico(long comunicadoId) {
        return baixar(comunicadoId, true);
    }

    private byte[] baixar(long comunicadoId, boolean soPublico) {
        return repositorio.documentoVigente(comunicadoId, relogio.instant(), soPublico)
                .flatMap(arquivos::pdf)
                .orElseThrow(DocumentoDoComunicado::documentoNaoEncontrado);
    }

    private Linha bloquear(long comunicadoId) {
        return repositorio.bloquear(comunicadoId).orElseThrow(ComunicadoService::naoEncontrado);
    }

    /** Depois de trocar a referência: a chave estrangeira deixa apagar. */
    private void apagarSeHouver(UUID arquivo) {
        Optional.ofNullable(arquivo).ifPresent(arquivos::apagar);
    }

    private static NegocioException documentoNaoEncontrado() {
        return NegocioException.naoEncontrado("Documento não encontrado.");
    }
}
