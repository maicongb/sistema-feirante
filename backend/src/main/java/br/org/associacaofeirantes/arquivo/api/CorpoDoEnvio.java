package br.org.associacaofeirantes.arquivo.api;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Lê o corpo de um envio sem passar do limite: para de ler assim que passa, sem guardar o resto na memória. */
public final class CorpoDoEnvio {

    private CorpoDoEnvio() {
    }

    /**
     * @param tamanhoDeclarado o {@code Content-Length}, ou -1 quando não veio
     * @throws br.org.associacaofeirantes.shared.erro.NegocioException 413 acima do limite, 400 vazio
     */
    public static byte[] ler(InputStream corpo, long tamanhoDeclarado, int limite) throws IOException {
        if (tamanhoDeclarado > limite) {
            throw ErrosDeFoto.grandeDemais();
        }
        ByteArrayOutputStream saida = new ByteArrayOutputStream(
                (int) Math.min(Math.max(tamanhoDeclarado, 8192), limite));
        byte[] pedaco = new byte[8192];
        int total = 0;
        int lidos;
        while ((lidos = corpo.read(pedaco)) != -1) {
            total += lidos;
            if (total > limite) {
                throw ErrosDeFoto.grandeDemais();
            }
            saida.write(pedaco, 0, lidos);
        }
        if (total == 0) {
            throw ErrosDeFoto.invalida();
        }
        return saida.toByteArray();
    }
}
