package br.org.associacaofeirantes.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/** SEG-06: IPv6 conta pelo /64; IPv4 e textos estranhos ficam como vieram. */
class IpDoClienteTest {

    @Test
    void ipv6PeloPrefixo64() {
        assertThat(IpDoCliente.agrupar("2001:db8:1234:5678:aaaa:bbbb:cccc:dddd")).isEqualTo("2001:db8:1234:5678::/64");
        assertThat(IpDoCliente.agrupar("2001:DB8:1234:5678::1")).isEqualTo("2001:db8:1234:5678::/64");
        assertThat(IpDoCliente.agrupar("[2001:db8::1]")).isEqualTo("2001:db8:0:0::/64");
        assertThat(IpDoCliente.agrupar("fe80::1%eth0")).isEqualTo("fe80:0:0:0::/64");
    }

    @Test
    void ipv4EMapeadoFicamComoIpv4() {
        assertThat(IpDoCliente.agrupar("10.0.0.1")).isEqualTo("10.0.0.1");
        assertThat(IpDoCliente.agrupar("::ffff:10.0.0.1")).isEqualTo("10.0.0.1");
    }

    @Test
    void textoQueNaoEEnderecoVoltaComoVeio() {
        assertThat(IpDoCliente.agrupar("nao:e:ip:zz")).isEqualTo("nao:e:ip:zz");
        assertThat(IpDoCliente.agrupar(null)).isNull();
    }

    @Test
    void soConfiaNoXForwardedForDeProxyConfiavel() {
        MockHttpServletRequest r = new MockHttpServletRequest();
        r.setRemoteAddr("172.18.0.5");
        r.addHeader("X-Forwarded-For", "2001:db8:1:2:3:4:5:6, 172.18.0.4");
        assertThat(IpDoCliente.de(r, List.of())).isEqualTo("172.18.0.5");
        assertThat(IpDoCliente.de(r, List.of("172.18.0.5"))).isEqualTo("2001:db8:1:2::/64");
    }
}
