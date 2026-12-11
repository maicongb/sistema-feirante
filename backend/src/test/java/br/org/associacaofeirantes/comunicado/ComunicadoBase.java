package br.org.associacaofeirantes.comunicado;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.test.web.servlet.ResultActions;

/** Apoio das suítes da S8: publicar pela API da Diretoria e datas na hora da feira. */
public abstract class ComunicadoBase extends IntegracaoBase {

    protected static final String ADMIN = "/api/v1/admin/comunicados";
    protected static final String FEIRANTE = "/api/v1/feirante/comunicados";
    protected static final String PUBLICO = "/api/v1/public/comunicados";
    protected static final String TEL = "11987654321";
    protected static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    protected static LocalDate hoje() {
        return LocalDate.now(FUSO);
    }

    protected static String corpo(String titulo, String texto, String visibilidade, LocalDate validoAte) {
        return "{\"titulo\":\"" + titulo + "\",\"texto\":\"" + texto + "\",\"visibilidade\":\"" + visibilidade
                + "\",\"validoAte\":" + (validoAte == null ? "null" : "\"" + validoAte + "\"") + "}";
    }

    protected ResultActions tentarPublicar(String titulo, String texto, String visibilidade, LocalDate validoAte)
            throws Exception {
        return postar(ADMIN, tokenDiretoria(), corpo(titulo, texto, visibilidade, validoAte));
    }

    protected long publicar(String titulo, String visibilidade, LocalDate validoAte) throws Exception {
        return Long.parseLong(lerCampo(tentarPublicar(titulo, "Texto de " + titulo, visibilidade, validoAte)
                .andExpect(status().isCreated()), "$.id"));
    }

    protected long publicar(String titulo, String visibilidade) throws Exception {
        return publicar(titulo, visibilidade, null);
    }

    protected ResultActions retirar(long id) throws Exception {
        return apagar(ADMIN + "/" + id, tokenDiretoria());
    }

    protected long leiturasNoBanco(long comunicadoId) {
        return jdbc.queryForObject("SELECT count(*) FROM comunicado_leitura WHERE comunicado_id = ?", Long.class,
                comunicadoId);
    }
}
