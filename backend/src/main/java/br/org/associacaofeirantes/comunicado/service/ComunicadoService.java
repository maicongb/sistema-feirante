package br.org.associacaofeirantes.comunicado.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.associacao.api.TotalDeAssociados;
import br.org.associacaofeirantes.comunicado.domain.SituacaoDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.VigenciaDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.Visibilidade;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc.Linha;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Pagina;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Comunicados: publicar, listar, editar e retirar (Diretoria) e as leituras do feirante e do visitante. */
@Service
public class ComunicadoService {

    public static final int TAMANHO_MAXIMO_PAGINA = 50;
    public static final int LIMITE_FEIRANTE = 30;
    public static final int LIMITE_PUBLICO = 20;
    public static final int MAX_TITULO = 120;
    public static final int MAX_TEXTO = 2000;

    /**
     * Visão da Diretoria. {@code validoAte} é a data digitada (último dia), não o instante interno.
     * {@code documentoTamanhoBytes} (F2-S6) é nulo, e some do JSON, sem documento.
     */
    public record Admin(long id, String titulo, String texto, Visibilidade visibilidade, Instant publicadoEm,
            LocalDate validoAte, SituacaoDoComunicado situacao, long leituras, long totalAssociados,
            Long documentoTamanhoBytes) {
    }

    /** Visão do feirante: sem autor, com a marca "lido" dele. */
    public record DoFeirante(long id, String titulo, String texto, Visibilidade visibilidade, Instant publicadoEm,
            LocalDate validoAte, boolean lido, Long documentoTamanhoBytes) {
    }

    /** Visão pública: sem visibilidade, autor nem contagem. */
    public record Publico(long id, String titulo, String texto, Instant publicadoEm, LocalDate validoAte,
            Long documentoTamanhoBytes) {
    }

    private final ComunicadoJdbc repositorio;
    private final AuditoriaService auditoria;
    private final TotalDeAssociados associados;
    private final Arquivos arquivos;
    private final Clock relogio;

    ComunicadoService(ComunicadoJdbc repositorio, AuditoriaService auditoria, TotalDeAssociados associados,
            Arquivos arquivos, Clock relogio) {
        this.repositorio = repositorio;
        this.auditoria = auditoria;
        this.associados = associados;
        this.arquivos = arquivos;
        this.relogio = relogio;
    }

    private ZoneId fuso() {
        return relogio.getZone();
    }

    @Transactional
    public Admin publicar(String titulo, String texto, String visibilidade, LocalDate validoAte, long usuarioId) {
        Conteudo c = conferir(titulo, texto, visibilidade, validoAte);
        long id = repositorio.inserir(c.titulo(), c.texto(), c.visibilidade(), relogio.instant(),
                VigenciaDoComunicado.limiteDaData(validoAte, fuso()), usuarioId);
        auditoria.registrar("comunicado", id, "COMUNICADO_PUBLICADO", usuarioId,
                Map.of("visibilidade", c.visibilidade().name()));
        return admin(repositorio.buscar(id).orElseThrow(), associados.total());
    }

    @Transactional
    public Admin editar(long id, String titulo, String texto, String visibilidade, LocalDate validoAte,
            long usuarioId) {
        Linha atual = repositorio.buscar(id).orElseThrow(ComunicadoService::naoEncontrado);
        if (!atual.ativo()) {
            throw new NegocioException(HttpStatus.CONFLICT, "COMUNICADO_RETIRADO",
                    "Este comunicado foi retirado e não pode ser editado.");
        }
        Conteudo c = conferir(titulo, texto, visibilidade, validoAte);
        repositorio.atualizar(id, c.titulo(), c.texto(), c.visibilidade(),
                VigenciaDoComunicado.limiteDaData(validoAte, fuso()));
        auditoria.registrar("comunicado", id, "COMUNICADO_EDITADO", usuarioId,
                Map.of("visibilidade", c.visibilidade().name()));
        return admin(repositorio.buscar(id).orElseThrow(), associados.total());
    }

    /**
     * Retirar é definitivo e idempotente; as leituras ficam no banco. O documento (F2-S6) é apagado na mesma
     * transação (RN-ARQ-08, C-3).
     */
    @Transactional
    public void retirar(long id, long usuarioId) {
        Linha atual = repositorio.bloquear(id).orElseThrow(ComunicadoService::naoEncontrado);
        if (!atual.ativo()) {
            return;
        }
        repositorio.retirar(id);
        if (atual.documentoId() != null) {
            arquivos.apagar(atual.documentoId());
        }
        auditoria.registrar("comunicado", id, "COMUNICADO_RETIRADO", usuarioId,
                Map.of("visibilidade", atual.visibilidade().name()));
    }

    @Transactional(readOnly = true)
    public Pagina<Admin> listar(String situacao, int pagina, int tamanho) {
        SituacaoDoComunicado filtro = null;
        if (situacao != null && !situacao.isBlank()) {
            try {
                filtro = SituacaoDoComunicado.valueOf(situacao);
            } catch (IllegalArgumentException e) {
                throw NegocioException.campoInvalido("situacao", "Escolha vigentes, vencidos ou retirados.");
            }
        }
        int tam = Math.min(Math.max(tamanho, 1), TAMANHO_MAXIMO_PAGINA);
        int pg = Math.max(pagina, 0);
        long total = associados.total();
        return repositorio.listar(filtro, relogio.instant(), pg, tam).mapear(l -> admin(l, total));
    }

    @Transactional(readOnly = true)
    public List<DoFeirante> doFeirante(long associadoId) {
        return repositorio.vigentesParaAssociado(associadoId, relogio.instant(), LIMITE_FEIRANTE).stream()
                .map(l -> new DoFeirante(l.id(), l.titulo(), l.texto(), l.visibilidade(), l.publicadoEm(),
                        VigenciaDoComunicado.ultimoDia(l.validoAte(), fuso()), l.lido(), l.documentoBytes()))
                .toList();
    }

    /** 404 para inexistente, retirado ou vencido. Vigente nunca falha por status do associado. */
    @Transactional
    public void marcarLido(long comunicadoId, long associadoId) {
        Instant agora = relogio.instant();
        if (!repositorio.vigente(comunicadoId, agora)) {
            throw naoEncontrado();
        }
        repositorio.marcarLido(comunicadoId, associadoId, agora);
    }

    @Transactional(readOnly = true)
    public List<Publico> publicos() {
        return repositorio.publicosVigentes(relogio.instant(), LIMITE_PUBLICO).stream()
                .map(l -> new Publico(l.id(), l.titulo(), l.texto(), l.publicadoEm(),
                        VigenciaDoComunicado.ultimoDia(l.validoAte(), fuso()), l.documentoBytes()))
                .toList();
    }

    /** Também usada pelo {@link DocumentoDoComunicado}, que devolve o comunicado depois de anexar ou remover. */
    Admin admin(long id) {
        return admin(repositorio.buscar(id).orElseThrow(ComunicadoService::naoEncontrado), associados.total());
    }

    private Admin admin(Linha l, long totalAssociados) {
        return new Admin(l.id(), l.titulo(), l.texto(), l.visibilidade(), l.publicadoEm(),
                VigenciaDoComunicado.ultimoDia(l.validoAte(), fuso()),
                VigenciaDoComunicado.situacao(l.ativo(), l.validoAte(), relogio.instant()), l.leituras(),
                totalAssociados, l.documentoBytes());
    }

    private record Conteudo(String titulo, String texto, Visibilidade visibilidade) {
    }

    private Conteudo conferir(String titulo, String texto, String visibilidade, LocalDate validoAte) {
        String t = titulo == null ? "" : titulo.strip();
        String x = texto == null ? "" : texto.strip();
        if (t.isEmpty()) {
            throw NegocioException.campoInvalido("titulo", "Escreva um título.");
        }
        if (t.length() > MAX_TITULO) {
            throw NegocioException.campoInvalido("titulo", "O título passa de " + MAX_TITULO + " letras.");
        }
        if (x.isEmpty()) {
            throw NegocioException.campoInvalido("texto", "Escreva o texto.");
        }
        if (x.length() > MAX_TEXTO) {
            throw NegocioException.campoInvalido("texto", "O texto passa de " + MAX_TEXTO + " letras.");
        }
        Visibilidade v;
        try {
            v = Visibilidade.valueOf(visibilidade == null ? "" : visibilidade);
        } catch (IllegalArgumentException e) {
            throw NegocioException.campoInvalido("visibilidade", "Escolha quem pode ler.");
        }
        if (VigenciaDoComunicado.dataJaPassou(validoAte, relogio.instant(), fuso())) {
            throw NegocioException.campoInvalido("validoAte", "A data de validade já passou.");
        }
        return new Conteudo(t, x, v);
    }

    static NegocioException naoEncontrado() {
        return new NegocioException(HttpStatus.NOT_FOUND, "COMUNICADO_NAO_ENCONTRADO", "Comunicado não encontrado.");
    }
}
