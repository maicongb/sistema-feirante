package br.org.associacaofeirantes.shared.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.List;

/**
 * IP de quem fez a requisição, para os limites. O IP só vem de X-Forwarded-For quando a conexão é de um proxy
 * confiável. SEG-06: um endereço IPv6 conta pelo prefixo /64, porque quem tem um bloco IPv6 (comum em VPS) troca
 * de endereço à vontade dentro dele; com isso um bloco inteiro vale como um só cliente.
 */
public final class IpDoCliente {

    private IpDoCliente() {
    }

    /** Chave de contagem: IPv4 como veio, IPv6 pelo /64. */
    public static String de(HttpServletRequest request, List<String> proxiesConfiaveis) {
        return agrupar(bruto(request, proxiesConfiaveis));
    }

    static String bruto(HttpServletRequest request, List<String> proxiesConfiaveis) {
        String remoto = request.getRemoteAddr();
        String encaminhado = request.getHeader("X-Forwarded-For");
        if (encaminhado != null && !encaminhado.isBlank() && proxiesConfiaveis.contains(remoto)) {
            return encaminhado.split(",")[0].trim();
        }
        return remoto;
    }

    /**
     * Só endereços com ":" são lidos como IPv6 literal (sem consulta de DNS). IPv4 mapeado em IPv6 vira o IPv4. Um
     * texto que não é endereço volta como veio: ainda é uma chave, só não é agrupada.
     */
    public static String agrupar(String ip) {
        if (ip == null || ip.indexOf(':') < 0) {
            return ip;
        }
        String semZona = ip.startsWith("[") && ip.endsWith("]") ? ip.substring(1, ip.length() - 1) : ip;
        int zona = semZona.indexOf('%');
        if (zona >= 0) {
            semZona = semZona.substring(0, zona);
        }
        try {
            InetAddress endereco = InetAddress.getByName(semZona);
            if (!(endereco instanceof Inet6Address)) {
                return endereco.getHostAddress();
            }
            byte[] b = endereco.getAddress();
            StringBuilder prefixo = new StringBuilder();
            for (int i = 0; i < 8; i += 2) {
                prefixo.append(Integer.toHexString(((b[i] & 0xff) << 8) | (b[i + 1] & 0xff))).append(':');
            }
            return prefixo.append(":/64").toString();
        } catch (UnknownHostException | IllegalArgumentException e) {
            return ip;
        }
    }
}
