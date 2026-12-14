package br.org.associacaofeirantes.shared.erro;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** Todo erro sai como RFC 7807, sem stack trace e sem detalhe interno. */
@RestControllerAdvice
public class TratadorDeErros {

    private static final Logger LOG = LoggerFactory.getLogger(TratadorDeErros.class);

    @ExceptionHandler(NegocioException.class)
    ResponseEntity<ProblemDetail> negocio(NegocioException e) {
        ProblemDetail p = problema(e.status(), e.getMessage(), e.codigo());
        e.extras().forEach(p::setProperty);
        ResponseEntity.BodyBuilder b = ResponseEntity.status(e.status());
        if (e instanceof BloqueioException bloqueio) {
            b.header(HttpHeaders.RETRY_AFTER, String.valueOf(bloqueio.retryAfterSegundos()));
        }
        return b.body(p);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> validacao(MethodArgumentNotValidException e) {
        Map<String, String> campos = new LinkedHashMap<>();
        e.getBindingResult().getFieldErrors()
                .forEach(f -> campos.putIfAbsent(f.getField(), f.getDefaultMessage()));
        ProblemDetail p = problema(HttpStatus.BAD_REQUEST, "Confira os campos e tente de novo.", "VALIDACAO");
        p.setProperty("campos", campos);
        return ResponseEntity.badRequest().body(p);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingServletRequestParameterException.class,
            MethodArgumentTypeMismatchException.class})
    ResponseEntity<ProblemDetail> requisicaoInvalida(Exception e) {
        return ResponseEntity.badRequest()
                .body(problema(HttpStatus.BAD_REQUEST, "Pedido inválido. Confira os dados e tente de novo.",
                        "REQUISICAO_INVALIDA"));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ProblemDetail> semRecurso(NoResourceFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(problema(HttpStatus.NOT_FOUND, "Não encontrado.", "NAO_ENCONTRADO"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integridade(DataIntegrityViolationException e) {
        LOG.warn("Violação de integridade no banco: {}", ResumoDeExcecao.de(e));
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(problema(HttpStatus.CONFLICT, "Esse dado já existe ou está em uso.", "CONFLITO"));
    }

    /** Duas pessoas (ou a rotina e a Diretoria) mexeram no mesmo registro: quem chegou depois recarrega. */
    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> conflitoDeVersao(OptimisticLockingFailureException e) {
        LOG.warn("Conflito de versão: {}", e.getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problema(HttpStatus.CONFLICT,
                "Os dados mudaram. Recarregue e tente de novo.", "CONFLITO_DE_VERSAO"));
    }

    /**
     * SEG-12: o log leva só os tipos e onde o erro nasceu (ResumoDeExcecao), nunca a mensagem, que pode carregar dado
     * pessoal. A referência sai na resposta e no log, para o operador achar a linha quando alguém relatar o erro.
     */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> inesperado(Exception e) {
        String referencia = UUID.randomUUID().toString().substring(0, 8);
        LOG.error("Erro inesperado (referência {}): {}", referencia, ResumoDeExcecao.de(e));
        ProblemDetail p = problema(HttpStatus.INTERNAL_SERVER_ERROR,
                "Algo deu errado. Tente de novo em instantes.", "ERRO_INTERNO");
        p.setProperty("referencia", referencia);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(p);
    }

    private static ProblemDetail problema(HttpStatus status, String detalhe, String codigo) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(status, detalhe);
        p.setTitle(status.getReasonPhrase());
        p.setProperty("codigo", codigo);
        return p;
    }
}
