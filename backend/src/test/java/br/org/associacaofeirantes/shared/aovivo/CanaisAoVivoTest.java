package br.org.associacaofeirantes.shared.aovivo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** Registro de canais ao vivo: limites contra abuso e junção de avisos seguidos. */
class CanaisAoVivoTest {

    /** Guarda os avisos que de fato seriam entregues aos canais, sem precisar de uma conexão. */
    private static final class CanaisObservados extends CanaisAoVivo {
        final List<AvisoAoVivo> entregues = Collections.synchronizedList(new ArrayList<>());

        @Override
        public void avisar(AvisoAoVivo aviso) {
            entregues.add(aviso);
        }
    }

    private CanaisObservados canais;

    @BeforeEach
    void abrir() {
        canais = new CanaisObservados();
    }

    @AfterEach
    void fechar() {
        canais.encerrar();
    }

    @Test
    void oMaisAntigoSaiQuandoOTopicoEncheu() {
        for (int i = 0; i < 7; i++) {
            canais.abrirSubstituindo(Topicos.feirante(1), 5);
        }
        assertThat(canais.total(Topicos.feirante(1))).isEqualTo(5);
        // Outro feirante tem os canais dele.
        canais.abrirSubstituindo(Topicos.feirante(2), 5);
        assertThat(canais.total(Topicos.feirante(2))).isEqualTo(1);
        assertThat(canais.total()).isEqualTo(6);
    }

    @Test
    void ipAcimaDoLimiteRecebe503SemDerrubarQuemJaEstaConectado() {
        canais.abrirComTeto(Topicos.VITRINE, 100, "203.0.113.7", 2);
        canais.abrirComTeto(Topicos.VITRINE, 100, "203.0.113.7", 2);

        assertThatThrownBy(() -> canais.abrirComTeto(Topicos.VITRINE, 100, "203.0.113.7", 2))
                .isInstanceOfSatisfying(NegocioException.class,
                        e -> assertThat(e.status()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        assertThat(canais.total(Topicos.VITRINE)).isEqualTo(2);

        canais.abrirComTeto(Topicos.VITRINE, 100, "203.0.113.8", 2);
        assertThat(canais.total(Topicos.VITRINE)).isEqualTo(3);
    }

    @Test
    void tetoDoTopicoRecusaOExcedenteSemTirarOsQueJaEstao() {
        canais.abrirComTeto(Topicos.VITRINE, 2, "10.0.0.1", 5);
        canais.abrirComTeto(Topicos.VITRINE, 2, "10.0.0.2", 5);

        assertThatThrownBy(() -> canais.abrirComTeto(Topicos.VITRINE, 2, "10.0.0.3", 5))
                .isInstanceOf(NegocioException.class);
        assertThat(canais.total(Topicos.VITRINE)).isEqualTo(2);
    }

    @Test
    void fecharTodosEsvaziaORegistro() {
        canais.abrirSubstituindo(Topicos.reserva("ABCD2345"), 3);
        canais.abrirComTeto(Topicos.VITRINE, 10, "10.0.0.1", 5);
        canais.fecharTodos();
        assertThat(canais.total()).isZero();
    }

    @Test
    void avisoSemChaveVaiSempreNaHora() {
        AvisoAoVivo aviso = AvisoAoVivo.reservaMudou(Topicos.feirante(1));
        canais.aoAvisar(aviso);
        canais.aoAvisar(aviso);
        assertThat(canais.entregues).hasSize(2);
    }

    @Test
    void avisosSeguidosDaMesmaBancaViramUmAgoraEUmDepois() throws Exception {
        for (int i = 0; i < 10; i++) {
            canais.aoAvisar(AvisoAoVivo.disponibilidadeMudou(7));
        }
        // O primeiro sai na hora; os outros nove esperam o fim da janela.
        assertThat(canais.entregues).hasSize(1);
        esperar(() -> canais.entregues.size() == 2);
        Thread.sleep(300);
        assertThat(canais.entregues).hasSize(2);

        // Outra banca tem a janela dela.
        canais.aoAvisar(AvisoAoVivo.disponibilidadeMudou(8));
        assertThat(canais.entregues).hasSize(3);
    }

    @Test
    void depoisDaJanelaUmAvisoNovoSaiNaHora() throws Exception {
        canais.aoAvisar(AvisoAoVivo.disponibilidadeMudou(7));
        Thread.sleep(CanaisAoVivo.JANELA_DE_JUNCAO.toMillis() + 300);
        canais.aoAvisar(AvisoAoVivo.disponibilidadeMudou(7));
        assertThat(canais.entregues).hasSize(2);
    }

    private static void esperar(BooleanSupplier condicao) throws InterruptedException {
        long limite = System.currentTimeMillis() + 3_000;
        while (!condicao.getAsBoolean() && System.currentTimeMillis() < limite) {
            Thread.sleep(25);
        }
    }
}
