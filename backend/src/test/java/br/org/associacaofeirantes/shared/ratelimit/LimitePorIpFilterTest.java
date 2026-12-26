package br.org.associacaofeirantes.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/** Memória do limite por IP: IPs vencidos saem do mapa e o mapa tem teto. Cada regra conta o seu. */
class LimitePorIpFilterTest {

    private final RelogioManual relogio = new RelogioManual();

    @Test
    void bloqueiaAcimaDoLimiteComRetryAfter() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 3, List.of());
        for (int i = 0; i < 3; i++) {
            assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(200);
        }
        relogio.avancar(Duration.ofSeconds(20));
        MockHttpServletResponse bloqueada = tentar(filtro, "10.0.0.1");
        assertThat(bloqueada.getStatus()).isEqualTo(429);
        assertThat(bloqueada.getHeader("Retry-After")).isEqualTo("40");
        assertThat(tentar(filtro, "10.0.0.2").getStatus()).isEqualTo(200);
    }

    @Test
    void ipQueParouDeTentarSaiDoMapaNaLimpeza() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 10, List.of());
        for (int i = 0; i < 1_000; i++) {
            tentar(filtro, "10.0." + (i / 256) + "." + (i % 256));
        }
        assertThat(filtro.ipsContados()).isEqualTo(1_000);

        relogio.avancar(Duration.ofSeconds(61));
        tentar(filtro, "192.168.0.1");

        assertThat(filtro.ipsContados()).isEqualTo(1);
    }

    @Test
    void limpezaMantemIpComTentativaDentroDaJanela() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 10, List.of());
        tentar(filtro, "10.0.0.1");
        relogio.avancar(Duration.ofSeconds(30));
        tentar(filtro, "10.0.0.2");
        relogio.avancar(Duration.ofSeconds(31));

        tentar(filtro, "10.0.0.3");

        assertThat(filtro.ipsContados()).isEqualTo(2);
    }

    @Test
    void bloqueioDeUmIpContinuaDepoisDaLimpeza() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 2, List.of());
        relogio.avancar(Duration.ofSeconds(50));
        tentar(filtro, "10.0.0.1");
        tentar(filtro, "10.0.0.1");
        relogio.avancar(Duration.ofSeconds(11));

        assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(429);
        relogio.avancar(Duration.ofSeconds(50));
        assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(200);
    }

    @Test
    void tetoCheioRecusaIpNovoMasNaoOsJaContados() throws Exception {
        LimitePorIpFilter filtro = new LimitePorIpFilter(LimitePorIpFilter.Regra.LOGIN, relogio, 10, List.of(), 3);
        tentar(filtro, "10.0.0.1");
        tentar(filtro, "10.0.0.2");
        tentar(filtro, "10.0.0.3");
        relogio.avancar(Duration.ofSeconds(15));

        MockHttpServletResponse novo = tentar(filtro, "10.0.0.4");
        assertThat(novo.getStatus()).isEqualTo(429);
        assertThat(novo.getHeader("Retry-After")).isEqualTo("45");
        assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(filtro.ipsContados()).isEqualTo(3);

        relogio.avancar(Duration.ofSeconds(46));
        assertThat(tentar(filtro, "10.0.0.4").getStatus()).isEqualTo(200);
    }

    @Test
    void naoFiltraOutrasRotas() throws Exception {
        LimitePorIpFilter filtro = new LimitePorIpFilter(LimitePorIpFilter.Regra.LOGIN, relogio, 1, List.of(), 1);
        tentar(filtro, "10.0.0.1");
        MockHttpServletRequest outra = new MockHttpServletRequest("GET", "/api/v1/auth/me");
        outra.setRemoteAddr("10.0.0.2");
        MockHttpServletResponse resposta = new MockHttpServletResponse();
        filtro.doFilter(outra, resposta, new MockFilterChain());

        assertThat(resposta.getStatus()).isEqualTo(200);
        assertThat(filtro.ipsContados()).isEqualTo(1);
    }

    @Test
    void leiturasPublicasTemContadorProprioESaudeFicaDeFora() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLeiturasPublicas(relogio, 2, List.of());
        assertThat(pedir(filtro, "GET", "/api/v1/public/bancas", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(filtro, "GET", "/api/v1/public/produtos", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(filtro, "GET", "/api/v1/public/categorias", "10.0.0.1").getStatus()).isEqualTo(429);
        assertThat(pedir(filtro, "GET", "/api/v1/public/saude", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(filtro, "POST", "/api/v1/auth/feirante/login", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(filtro.ipsContados()).isEqualTo(1);
    }

    @Test
    void fotosTemContadorProprioForaDasLeiturasPublicas() throws Exception {
        String foto = "/api/v1/public/imagens/2f1d9c1e-0000-4000-8000-000000000001/miniatura";
        LimitePorIpFilter leituras = LimitePorIpFilter.paraLeiturasPublicas(relogio, 1, List.of());
        assertThat(pedir(leituras, "GET", foto, "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(leituras, "GET", foto, "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(leituras.ipsContados()).isZero();

        LimitePorIpFilter imagens = LimitePorIpFilter.paraImagens(relogio, 2, List.of());
        assertThat(pedir(imagens, "GET", foto, "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(imagens, "GET", foto, "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(imagens, "GET", foto, "10.0.0.1").getStatus()).isEqualTo(429);
        assertThat(pedir(imagens, "GET", "/api/v1/public/bancas", "10.0.0.1").getStatus()).isEqualTo(200);
    }

    @Test
    void seg06EnderecosDoMesmoBlocoIpv6ContamComoUmSo() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 10, List.of());
        int liberadas = 0;
        for (int i = 0; i < 50_001; i++) {
            String ip = "2001:db8:1234:5678:" + Integer.toHexString(i >>> 16) + ":" + Integer.toHexString(i & 0xffff)
                    + ":0:1";
            if (tentar(filtro, ip).getStatus() == 200) {
                liberadas++;
            }
        }
        assertThat(filtro.ipsContados()).isEqualTo(1);
        assertThat(liberadas).isEqualTo(10);
        assertThat(tentar(filtro, "2001:db8:1234:9999::1").getStatus()).isEqualTo(200);
    }

    @Test
    void seg06TetoCheioSoRecusaIpNovoNoLogin() throws Exception {
        LimitePorIpFilter leituras = new LimitePorIpFilter(LimitePorIpFilter.Regra.LEITURA_PUBLICA, relogio, 10,
                List.of(), 2);
        pedir(leituras, "GET", "/api/v1/public/bancas", "10.0.0.1");
        pedir(leituras, "GET", "/api/v1/public/bancas", "10.0.0.2");
        assertThat(pedir(leituras, "GET", "/api/v1/public/bancas", "10.0.0.3").getStatus()).isEqualTo(200);
        assertThat(leituras.ipsContados()).isEqualTo(2);
    }

    @Test
    void seg06ReservaDeUmaHoraLimpaACadaMinuto() throws Exception {
        LimitePorIpFilter reservas = LimitePorIpFilter.paraReservas(relogio, 20, Duration.ofHours(1), List.of());
        String rota = "/api/v1/public/bancas/1/reservas";
        pedir(reservas, "POST", rota, "10.0.0.1");
        relogio.avancar(Duration.ofMinutes(5));
        pedir(reservas, "POST", rota, "10.0.0.2");
        relogio.avancar(Duration.ofMinutes(56));
        pedir(reservas, "POST", rota, "10.0.0.3");
        assertThat(reservas.ipsContados()).isEqualTo(2);
        // Limpando só de hora em hora, o 10.0.0.2 (vencido aos 65 minutos) ficaria no mapa até os 121 minutos.
        relogio.avancar(Duration.ofMinutes(5));
        pedir(reservas, "POST", rota, "10.0.0.4");
        assertThat(reservas.ipsContados()).isEqualTo(2);
    }

    @Test
    void relogioQueVoltaNaoDeixaTentativasPresasNoFuturo() throws Exception {
        LimitePorIpFilter filtro = LimitePorIpFilter.paraLogin(relogio, 3, List.of());
        relogio.avancar(Duration.ofDays(2));
        for (int i = 0; i < 3; i++) {
            assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(200);
        }
        relogio.avancar(Duration.ofDays(-2));
        assertThat(tentar(filtro, "10.0.0.1").getStatus()).isEqualTo(200);
    }

    @Test
    void aud01CaminhoComLetraCodificadaContaComoOCaminhoNormal() throws Exception {
        LimitePorIpFilter login = LimitePorIpFilter.paraLogin(relogio, 2, List.of());
        assertThat(pedir(login, "POST", "/api/v1/auth/feirante/login", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(login, "POST", "/api/v1/%61uth/feirante/login", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(login, "POST", "/api/v1/auth/diretoria/logi%6E", "10.0.0.1").getStatus()).isEqualTo(429);

        LimitePorIpFilter reserva = LimitePorIpFilter.paraReservas(relogio, 1, Duration.ofMinutes(1), List.of());
        assertThat(pedir(reserva, "POST", "/api/v1/public/banc%61s/7/reservas", "10.0.0.1").getStatus())
                .isEqualTo(200);
        assertThat(pedir(reserva, "POST", "/api/v1/public/bancas/7/reservas", "10.0.0.1").getStatus()).isEqualTo(429);

        LimitePorIpFilter consulta = LimitePorIpFilter.paraConsultasDeReserva(relogio, 1, List.of());
        assertThat(pedir(consulta, "GET", "/api/v1/public/r%65servas/ABCDEFGH", "10.0.0.1").getStatus())
                .isEqualTo(200);
        assertThat(pedir(consulta, "GET", "/api/v1/public/reservas/ABCDEFGH", "10.0.0.1").getStatus()).isEqualTo(429);

        LimitePorIpFilter leitura = LimitePorIpFilter.paraLeiturasPublicas(relogio, 1, List.of());
        assertThat(pedir(leitura, "GET", "/api/v1/%70ublic/bancas", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(leitura, "GET", "/api/v1/public/b%61ncas", "10.0.0.1").getStatus()).isEqualTo(429);
        // A saúde e as fotos continuam fora das leituras públicas, também codificadas.
        assertThat(pedir(leitura, "GET", "/api/v1/public/s%61ude", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(leitura, "GET", "/api/v1/public/im%61gens/x", "10.0.0.1").getStatus()).isEqualTo(200);

        LimitePorIpFilter imagem = LimitePorIpFilter.paraImagens(relogio, 1, List.of());
        assertThat(pedir(imagem, "GET", "/api/v1/public/im%61gens/x", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(pedir(imagem, "GET", "/api/v1/public/imagens/x", "10.0.0.1").getStatus()).isEqualTo(429);
    }

    private static MockHttpServletResponse tentar(LimitePorIpFilter filtro, String ip) throws Exception {
        return pedir(filtro, "POST", "/api/v1/auth/feirante/login", ip);
    }

    private static MockHttpServletResponse pedir(LimitePorIpFilter filtro, String metodo, String caminho, String ip)
            throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(metodo, caminho);
        request.setRemoteAddr(ip);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        filtro.doFilter(request, response, chain);
        if (response.getStatus() == 200) {
            assertThat(chain.getRequest()).as("requisição liberada segue a cadeia").isNotNull();
        }
        return response;
    }

    /** Relógio parado que só anda quando o teste manda. */
    private static final class RelogioManual extends Clock {

        private Instant agora = Instant.parse("2026-01-01T12:00:00Z");

        void avancar(Duration duracao) {
            agora = agora.plus(duracao);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return agora;
        }
    }
}
