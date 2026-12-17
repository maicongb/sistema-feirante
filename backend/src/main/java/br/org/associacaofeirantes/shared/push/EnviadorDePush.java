package br.org.associacaofeirantes.shared.push;

/** Entrega uma mensagem ao serviço de push do aparelho. Nos testes, um falso toma o lugar do verdadeiro. */
public interface EnviadorDePush {

    enum Resultado {
        ENVIADO,
        /** O serviço de push disse que o aparelho não existe mais (404 ou 410): a inscrição deve sair. */
        EXPIRADA,
        /** Falha passageira (rede, serviço fora do ar). O aviso é só um aviso: não tenta de novo. */
        FALHOU
    }

    Resultado enviar(InscricaoDePush inscricao, byte[] mensagem);
}
