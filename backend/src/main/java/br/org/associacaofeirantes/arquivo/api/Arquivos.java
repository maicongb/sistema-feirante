package br.org.associacaofeirantes.arquivo.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Plataforma de arquivos (F2-S3, ADR-16): guarda no PostgreSQL só o que já foi regravado no servidor. Não sabe de
 * banca nem de vitrine; quem é dono do arquivo decide quem pode vê-lo.
 */
public interface Arquivos {

    /** Maior corpo aceito no envio de uma foto (RN-ARQ-02). O proxy e o nginx usam o mesmo limite. */
    int LIMITE_DO_ENVIO_DE_FOTO = 1_048_576;

    /** Maior PDF aceito no documento do mural (DF-10, RN-ARQ-03): 5 MB, o mesmo do {@code CHECK} da V7. */
    int LIMITE_DO_ENVIO_DE_DOCUMENTO = 5_242_880;

    enum Tamanho {
        /** Lado maior até 1280 px. */
        GRANDE,
        /** Lado maior até 320 px, para as listas. */
        MINIATURA
    }

    /**
     * Regrava a imagem (JPEG sem metadados, grande e miniatura) e guarda. Recusa o que não é JPEG nem PNG com
     * {@link ErrosDeFoto#invalida()}.
     */
    UUID guardarFoto(Finalidade finalidade, byte[] conteudo, long usuarioId);

    /** A imagem em JPEG, ou vazio se o id não existe ou não é imagem. */
    Optional<byte[]> imagem(UUID id, Tamanho tamanho);

    /**
     * Guarda um PDF como veio (um PDF não se regrava como a foto), depois de conferir o conteúdo: começa com
     * {@code %PDF-} e termina com {@code %%EOF}. A extensão e o tipo declarado no envio não contam. Recusa com
     * {@link ErrosDeDocumento#invalido()}.
     */
    UUID guardarPdf(Finalidade finalidade, byte[] conteudo, long usuarioId);

    /** O PDF, ou vazio se o id não existe ou não é PDF. */
    Optional<byte[]> pdf(UUID id);

    /** Apaga o arquivo. Quem chama já tirou a referência dele. Sem erro se o id não existe. */
    void apagar(UUID id);
}
