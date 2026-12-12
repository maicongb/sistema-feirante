package br.org.associacaofeirantes.arquivo.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.ErrosDeDocumento;
import br.org.associacaofeirantes.arquivo.api.ErrosDeFoto;
import br.org.associacaofeirantes.arquivo.api.Finalidade;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Arquivos no próprio PostgreSQL (DF-5 a). Entra na transação de quem chama. */
@Service
class ArquivosJdbc implements Arquivos {

    private final JdbcClient jdbc;
    private final Clock relogio;

    ArquivosJdbc(JdbcClient jdbc, Clock relogio) {
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    @Override
    @Transactional
    public UUID guardarFoto(Finalidade finalidade, byte[] conteudo, long usuarioId) {
        RegravadorDeImagem.Regravada foto = RegravadorDeImagem.regravar(conteudo)
                .orElseThrow(ErrosDeFoto::invalida);
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo, miniatura,
                                     enviado_por_usuario_id, criado_em)
                VALUES (:id, :finalidade, 'image/jpeg', :tamanho, :sha256, :conteudo, :miniatura, :usuario, :agora)
                """)
                .param("id", id)
                .param("finalidade", finalidade.name())
                .param("tamanho", foto.grande().length)
                .param("sha256", sha256(foto.grande()))
                .param("conteudo", foto.grande())
                // O comprovante não precisa de miniatura: uma cópia a menos de dado bancário (F2-S4, C-7).
                .param("miniatura", finalidade == Finalidade.COMPROVANTE ? null : foto.miniatura())
                .param("usuario", usuarioId)
                .param("agora", Timestamp.from(relogio.instant()))
                .update();
        return id;
    }

    @Override
    @Transactional
    public UUID guardarPdf(Finalidade finalidade, byte[] conteudo, long usuarioId) {
        if (conteudo.length > LIMITE_DO_ENVIO_DE_DOCUMENTO) {
            throw ErrosDeDocumento.grandeDemais();
        }
        if (!ConferenciaDePdf.ehPdf(conteudo)) {
            throw ErrosDeDocumento.invalido();
        }
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO arquivo (id, finalidade, tipo_conteudo, tamanho_bytes, sha256, conteudo, miniatura,
                                     enviado_por_usuario_id, criado_em)
                VALUES (:id, :finalidade, 'application/pdf', :tamanho, :sha256, :conteudo, NULL, :usuario, :agora)
                """)
                .param("id", id)
                .param("finalidade", finalidade.name())
                .param("tamanho", conteudo.length)
                .param("sha256", sha256(conteudo))
                .param("conteudo", conteudo)
                .param("usuario", usuarioId)
                .param("agora", Timestamp.from(relogio.instant()))
                .update();
        return id;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<byte[]> pdf(UUID id) {
        return jdbc.sql("SELECT conteudo FROM arquivo WHERE id = :id AND tipo_conteudo = 'application/pdf'")
                .param("id", id)
                .query(byte[].class)
                .optional();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<byte[]> imagem(UUID id, Tamanho tamanho) {
        String coluna = tamanho == Tamanho.MINIATURA ? "coalesce(miniatura, conteudo)" : "conteudo";
        return jdbc.sql("SELECT " + coluna + " FROM arquivo WHERE id = :id AND tipo_conteudo = 'image/jpeg'")
                .param("id", id)
                .query(byte[].class)
                .optional();
    }

    @Override
    @Transactional
    public void apagar(UUID id) {
        jdbc.sql("DELETE FROM arquivo WHERE id = :id").param("id", id).update();
    }

    private static String sha256(byte[] conteudo) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(conteudo));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
