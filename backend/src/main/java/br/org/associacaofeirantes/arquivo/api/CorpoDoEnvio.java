package br.org.associacaofeirantes.arquivo.api;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.function.Supplier;

/** Lê o corpo de um envio sem passar do limite: para de ler assim que passa, sem guardar o resto na memória. */
public final class CorpoDoEnvio {

    private CorpoDoEnvio() {
    }

    /**
     * @param tamanhoDeclarado o {@code Content-Length}, ou -1 quando não veio
     * @throws br.org.associacaofeirantes.shared.erro.NegocioException 413 acima do limite, 400 vazio
     */
    public static byte[] ler(InputStream corpo, long tamanhoDeclarado, int limite) throws IOException {
        return ler(corpo, tamanhoDeclarado, limite, ErrosDeFoto::grandeDemais, ErrosDeFoto::invalida);
    }

    /**
     * O mesmo, com as recusas de quem chama (F2-S6: o documento tem as suas).
     *
     * @param grandeDemais recusa acima do limite
     * @param vazio recusa do corpo vazio
     */
    public static byte[] ler(InputStream corpo, long tamanhoDeclarado, int limite,
            Supplier<NegocioException> grandeDemais, Supplier<NegocioException> vazio) throws IOException {
        if (tamanhoDeclarado > limite) {
            throw grandeDemais.get();
        }
        ByteArrayOutputStream saida = new ByteArrayOutputStream(
                (int) Math.min(Math.max(tamanhoDeclarado, 8192), limite));
        byte[] pedaco = new byte[8192];
        int total = 0;
        int lidos;
        while ((lidos = corpo.read(pedaco)) != -1) {
            total += lidos;
            if (total > limite) {
                throw grandeDemais.get();
            }
            saida.write(pedaco, 0, lidos);
        }
        if (total == 0) {
            throw vazio.get();
        }
        return saida.toByteArray();
    }
}
