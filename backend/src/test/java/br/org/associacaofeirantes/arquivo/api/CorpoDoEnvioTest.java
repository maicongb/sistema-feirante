package br.org.associacaofeirantes.arquivo.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.io.ByteArrayInputStream;
import org.junit.jupiter.api.Test;

/** F2-S3: o servidor para de ler o corpo ao passar do limite, mesmo sem {@code Content-Length}. */
class CorpoDoEnvioTest {

    @Test
    void leAteOLimite() throws Exception {
        assertThat(CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[10]), 10, 10)).hasSize(10);
        assertThat(CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[10]), -1, 10)).hasSize(10);
    }

    @Test
    void recusaAcimaDoLimitePeloTamanhoDeclaradoOuPeloLido() {
        assertThatThrownBy(() -> CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[1]), 11, 10))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.codigo()).isEqualTo("FOTO_GRANDE_DEMAIS"));
        assertThatThrownBy(() -> CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[11]), -1, 10))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.codigo()).isEqualTo("FOTO_GRANDE_DEMAIS"));
    }

    @Test
    void corpoVazioNaoEFoto() {
        assertThatThrownBy(() -> CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[0]), 0, 10))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.codigo()).isEqualTo("FOTO_INVALIDA"));
    }

    /** F2-S6: o documento usa as suas próprias recusas e o seu limite. */
    @Test
    void documentoUsaAsSuasRecusas() {
        assertThatThrownBy(() -> CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[11]), -1, 10,
                ErrosDeDocumento::grandeDemais, ErrosDeDocumento::invalido))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.codigo()).isEqualTo("DOCUMENTO_GRANDE_DEMAIS"));
        assertThatThrownBy(() -> CorpoDoEnvio.ler(new ByteArrayInputStream(new byte[0]), 0, 10,
                ErrosDeDocumento::grandeDemais, ErrosDeDocumento::invalido))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.codigo()).isEqualTo("DOCUMENTO_INVALIDO"));
    }
}
