package br.org.associacaofeirantes.shared.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class CifraWebPushTest {

    /** Exemplo do Apêndice A da RFC 8291: mesmas chaves, mesmo salt, mesmo resultado byte a byte. */
    @Test
    void cifraIgualAoExemploDaRfc8291() throws Exception {
        byte[] privadaDoServidor = CifraWebPush.deBase64("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
        byte[] publicaDoServidor = CifraWebPush.deBase64(
                "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
        KeyPair efemero = new KeyPair(CifraWebPush.chavePublica(publicaDoServidor),
                CifraWebPush.chavePrivada(privadaDoServidor));
        byte[] aparelho = CifraWebPush.deBase64(
                "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] autenticacao = CifraWebPush.deBase64("BTBZMqHH6r4Tts7J_aSIgg");
        byte[] salt = CifraWebPush.deBase64("DGv6ra1nlYgDCS1FRnbzlw");

        byte[] corpo = CifraWebPush.cifrar("When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8),
                aparelho, autenticacao, efemero, salt);

        assertThat(CifraWebPush.paraBase64(corpo)).isEqualTo(
                "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
    }

    @Test
    void cifraDeVerdadeMudaACadaEnvioECabeNoCabecalho() throws Exception {
        KeyPair aparelho = novoPar();
        byte[] chave = CifraWebPush.pontoNaoComprimido((ECPublicKey) aparelho.getPublic());
        byte[] auth = new byte[16];

        byte[] a = CifraWebPush.cifrar("Reserva nova".getBytes(StandardCharsets.UTF_8), chave, auth);
        byte[] b = CifraWebPush.cifrar("Reserva nova".getBytes(StandardCharsets.UTF_8), chave, auth);

        assertThat(a).isNotEqualTo(b);
        // salt (16) + tamanho do registro (4) + tamanho da chave (1) + chave (65) + texto (12 + delimitador + 16 da marca)
        assertThat(a).hasSize(16 + 4 + 1 + 65 + 12 + 1 + 16);
        assertThat(a[20]).isEqualTo((byte) 65);
        assertThat(new String(a, StandardCharsets.UTF_8)).doesNotContain("Reserva");
    }

    @Test
    void recusaMensagemGrandeEChaveInvalidaDoAparelho() throws Exception {
        byte[] chave = CifraWebPush.pontoNaoComprimido((ECPublicKey) novoPar().getPublic());
        assertThatThrownBy(() -> CifraWebPush.cifrar(new byte[4000], chave, new byte[16]))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CifraWebPush.cifrar(new byte[10], new byte[10], new byte[16]))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void assinaturaVapidConfereComAChavePublicaEOParValidoSoParaParDoMesmoDono() throws Exception {
        KeyPair par = novoPar();
        String publica = CifraWebPush.paraBase64(CifraWebPush.pontoNaoComprimido((ECPublicKey) par.getPublic()));
        String privada = CifraWebPush.paraBase64(numeroSecreto(par));
        Instant agora = Instant.parse("2026-12-17T12:00:00Z");

        String cabecalho = CifraWebPush.cabecalhoVapid("https://fcm.googleapis.com/fcm/send/abc", "mailto:a@b.org",
                publica, privada, agora);

        assertThat(cabecalho).startsWith("vapid t=").endsWith(", k=" + publica);
        String jwt = cabecalho.substring("vapid t=".length(), cabecalho.indexOf(", k="));
        String[] partes = jwt.split("\\.");
        assertThat(new String(CifraWebPush.deBase64(partes[1]), StandardCharsets.UTF_8))
                .contains("\"aud\":\"https://fcm.googleapis.com\"")
                .contains("\"exp\":" + agora.plusSeconds(12 * 3600).getEpochSecond())
                .contains("\"sub\":\"mailto:a@b.org\"");
        Signature confere = Signature.getInstance("SHA256withECDSAinP1363Format");
        confere.initVerify(par.getPublic());
        confere.update((partes[0] + "." + partes[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(confere.verify(CifraWebPush.deBase64(partes[2]))).isTrue();

        assertThat(CifraWebPush.parValido(publica, privada)).isTrue();
        KeyPair outro = novoPar();
        assertThat(CifraWebPush.parValido(
                CifraWebPush.paraBase64(CifraWebPush.pontoNaoComprimido((ECPublicKey) outro.getPublic())), privada))
                .isFalse();
        assertThat(CifraWebPush.parValido("lixo", "lixo")).isFalse();
    }

    private static KeyPair novoPar() throws Exception {
        KeyPairGenerator gerador = KeyPairGenerator.getInstance("EC");
        gerador.initialize(new ECGenParameterSpec("secp256r1"));
        return gerador.generateKeyPair();
    }

    private static byte[] numeroSecreto(KeyPair par) {
        byte[] bruto = ((java.security.interfaces.ECPrivateKey) par.getPrivate()).getS().toByteArray();
        byte[] saida = new byte[32];
        int inicio = Math.max(0, bruto.length - 32);
        System.arraycopy(bruto, inicio, saida, 32 - (bruto.length - inicio), bruto.length - inicio);
        return saida;
    }
}
