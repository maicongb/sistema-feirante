package br.org.associacaofeirantes.shared.push;

import java.math.BigInteger;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Web Push só com o JDK, sem biblioteca de fora: a cifra do corpo (RFC 8291, {@code aes128gcm} de um registro só) e a
 * assinatura VAPID (RFC 8292, JWT ES256). O corpo vai cifrado de ponta a ponta para o aparelho: o serviço de push do
 * Google, da Apple ou da Mozilla só repassa bytes. O teste confere o resultado com o exemplo da própria RFC.
 */
public final class CifraWebPush {

    /** Tamanho do registro declarado no cabeçalho. A mensagem inteira cabe em um registro (limite de 4096 bytes). */
    private static final int TAMANHO_DO_REGISTRO = 4096;
    /** Um aviso é curto; acima disso algo está errado, e os serviços de push recusam corpos grandes. */
    public static final int TAMANHO_MAXIMO_DA_MENSAGEM = 3000;
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DE_B64 = Base64.getUrlDecoder();
    private static final SecureRandom ALEATORIO = new SecureRandom();

    private CifraWebPush() {
    }

    /** O corpo pronto para o POST: salt, tamanho do registro, chave efêmera do servidor e o texto cifrado. */
    public static byte[] cifrar(byte[] mensagem, byte[] chaveDoAparelho, byte[] segredoDeAutenticacao) {
        try {
            KeyPairGenerator gerador = KeyPairGenerator.getInstance("EC");
            gerador.initialize(new ECGenParameterSpec("secp256r1"));
            KeyPair efemero = gerador.generateKeyPair();
            byte[] salt = new byte[16];
            ALEATORIO.nextBytes(salt);
            return cifrar(mensagem, chaveDoAparelho, segredoDeAutenticacao, efemero, salt);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Não foi possível cifrar o aviso.", e);
        }
    }

    /** Versão com a chave efêmera e o salt de fora, para o teste repetir o exemplo da RFC 8291. */
    static byte[] cifrar(byte[] mensagem, byte[] chaveDoAparelho, byte[] segredoDeAutenticacao, KeyPair efemero,
            byte[] salt) throws GeneralSecurityException {
        if (mensagem.length > TAMANHO_MAXIMO_DA_MENSAGEM) {
            throw new IllegalArgumentException("Mensagem grande demais para um aviso.");
        }
        byte[] chaveDoServidor = pontoNaoComprimido((ECPublicKey) efemero.getPublic());
        KeyAgreement acordo = KeyAgreement.getInstance("ECDH");
        acordo.init(efemero.getPrivate());
        acordo.doPhase(chavePublica(chaveDoAparelho), true);
        byte[] segredoCompartilhado = acordo.generateSecret();

        // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info\0" || chave do aparelho || chave do servidor, 32)
        byte[] infoDaChave = juntar("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), chaveDoAparelho,
                chaveDoServidor);
        byte[] ikm = hkdf(segredoDeAutenticacao, segredoCompartilhado, infoDaChave, 32);
        byte[] chaveDeConteudo = hkdf(salt, ikm, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = hkdf(salt, ikm, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);

        // O último (e único) registro termina com o delimitador 0x02.
        byte[] aberto = Arrays.copyOf(mensagem, mensagem.length + 1);
        aberto[mensagem.length] = 0x02;
        Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
        cifra.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(chaveDeConteudo, "AES"), new GCMParameterSpec(128, nonce));
        byte[] cifrado = cifra.doFinal(aberto);

        ByteBuffer corpo = ByteBuffer.allocate(16 + 4 + 1 + chaveDoServidor.length + cifrado.length);
        corpo.put(salt).putInt(TAMANHO_DO_REGISTRO).put((byte) chaveDoServidor.length).put(chaveDoServidor)
                .put(cifrado);
        return corpo.array();
    }

    /** Valor do cabeçalho {@code Authorization} (RFC 8292): {@code vapid t=<jwt>, k=<chave pública>}. */
    public static String cabecalhoVapid(String endpoint, String contato, String chavePublica, String chavePrivada,
            Instant agora) {
        try {
            URI uri = URI.create(endpoint);
            String origem = uri.getScheme() + "://" + uri.getAuthority();
            String cabecalho = B64.encodeToString("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8));
            // Validade de 12 h: o máximo permitido é 24 h.
            String corpo = B64.encodeToString(("{\"aud\":\"" + origem + "\",\"exp\":" + agora.plusSeconds(12 * 3600).getEpochSecond()
                    + ",\"sub\":\"" + contato + "\"}").getBytes(StandardCharsets.UTF_8));
            Signature assinatura = Signature.getInstance("SHA256withECDSAinP1363Format");
            assinatura.initSign(chavePrivada(DE_B64.decode(chavePrivada)));
            assinatura.update((cabecalho + "." + corpo).getBytes(StandardCharsets.US_ASCII));
            return "vapid t=" + cabecalho + "." + corpo + "." + B64.encodeToString(assinatura.sign()) + ", k=" + chavePublica;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Não foi possível assinar o aviso (confira as chaves VAPID).", e);
        }
    }

    /** Confere se a chave privada e a pública informadas formam um par (a configuração errada falha na partida). */
    public static boolean parValido(String chavePublica, String chavePrivada) {
        try {
            byte[] teste = "par".getBytes(StandardCharsets.US_ASCII);
            Signature assinatura = Signature.getInstance("SHA256withECDSAinP1363Format");
            assinatura.initSign(chavePrivada(DE_B64.decode(chavePrivada)));
            assinatura.update(teste);
            byte[] sinal = assinatura.sign();
            Signature confere = Signature.getInstance("SHA256withECDSAinP1363Format");
            confere.initVerify(chavePublica(DE_B64.decode(chavePublica)));
            confere.update(teste);
            return confere.verify(sinal);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            return false;
        }
    }

    // ---- HKDF (RFC 5869) com HMAC-SHA-256. Todas as saídas aqui têm até 32 bytes: um bloco só. ----

    private static byte[] hkdf(byte[] salt, byte[] material, byte[] info, int tamanho) throws GeneralSecurityException {
        byte[] pseudoChave = hmac(salt, material);
        byte[] bloco = hmac(pseudoChave, juntar(info, new byte[] {0x01}));
        return Arrays.copyOf(bloco, tamanho);
    }

    private static byte[] hmac(byte[] chave, byte[] dados) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(chave.length == 0 ? new byte[32] : chave, "HmacSHA256"));
        return mac.doFinal(dados);
    }

    // ---- Chaves P-256 ----

    private static ECParameterSpec curva() throws GeneralSecurityException {
        AlgorithmParameters parametros = AlgorithmParameters.getInstance("EC");
        parametros.init(new ECGenParameterSpec("secp256r1"));
        return parametros.getParameterSpec(ECParameterSpec.class);
    }

    /** Ponto não comprimido (65 bytes: 0x04, X, Y), como o navegador entrega a chave do aparelho. */
    static PublicKey chavePublica(byte[] ponto) throws GeneralSecurityException {
        if (ponto.length != 65 || ponto[0] != 0x04) {
            throw new IllegalArgumentException("Chave pública inválida.");
        }
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(ponto, 1, 33));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(ponto, 33, 65));
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), curva()));
    }

    /** Chave privada de 32 bytes (o número secreto do par), como as chaves VAPID são guardadas. */
    static PrivateKey chavePrivada(byte[] numeroSecreto) throws GeneralSecurityException {
        return KeyFactory.getInstance("EC")
                .generatePrivate(new ECPrivateKeySpec(new BigInteger(1, numeroSecreto), curva()));
    }

    static byte[] pontoNaoComprimido(ECPublicKey chave) {
        byte[] ponto = new byte[65];
        ponto[0] = 0x04;
        copiar(chave.getW().getAffineX(), ponto, 1);
        copiar(chave.getW().getAffineY(), ponto, 33);
        return ponto;
    }

    private static void copiar(BigInteger numero, byte[] destino, int posicao) {
        byte[] bytes = numero.toByteArray();
        int inicio = Math.max(0, bytes.length - 32);
        int tamanho = bytes.length - inicio;
        System.arraycopy(bytes, inicio, destino, posicao + 32 - tamanho, tamanho);
    }

    private static byte[] juntar(byte[]... partes) {
        int total = 0;
        for (byte[] p : partes) {
            total += p.length;
        }
        byte[] saida = new byte[total];
        int posicao = 0;
        for (byte[] p : partes) {
            System.arraycopy(p, 0, saida, posicao, p.length);
            posicao += p.length;
        }
        return saida;
    }

    public static byte[] deBase64(String texto) {
        return DE_B64.decode(texto);
    }

    public static String paraBase64(byte[] bytes) {
        return B64.encodeToString(bytes);
    }
}
