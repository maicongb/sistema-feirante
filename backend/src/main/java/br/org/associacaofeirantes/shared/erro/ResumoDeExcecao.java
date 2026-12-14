package br.org.associacaofeirantes.shared.erro;

import java.sql.SQLException;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

/**
 * SEG-12: descreve uma exceção para o log SEM nenhuma mensagem. Mensagens de exceção podem carregar dado pessoal
 * (o banco repete o valor que violou a regra, por exemplo um telefone), então o log guarda só os tipos da cadeia
 * de causas, o SQLState quando houver e onde o erro nasceu (classe, método e linha). É o bastante para achar o
 * problema no código sem copiar dado de ninguém.
 */
public final class ResumoDeExcecao {

    static final int MAX_CAUSAS = 6;
    static final int MAX_LINHAS_DA_PILHA = 10;
    private static final String PACOTE_DO_SISTEMA = "br.org.associacaofeirantes.";

    private ResumoDeExcecao() {
    }

    /** Uma linha com a cadeia de tipos, seguida das linhas da pilha da causa raiz (sem mensagens). */
    public static String de(Throwable e) {
        if (e == null) {
            return "(sem exceção)";
        }
        StringBuilder texto = new StringBuilder();
        Set<Throwable> vistas = Collections.newSetFromMap(new IdentityHashMap<>());
        Throwable atual = e;
        Throwable raiz = e;
        int causas = 0;
        while (atual != null && causas < MAX_CAUSAS && vistas.add(atual)) {
            if (causas > 0) {
                texto.append(" <- ");
            }
            texto.append(atual.getClass().getName());
            if (atual instanceof SQLException sql && sql.getSQLState() != null) {
                texto.append(" [SQLState ").append(sql.getSQLState()).append(']');
            }
            raiz = atual;
            atual = atual.getCause();
            causas++;
        }
        StackTraceElement[] pilha = raiz.getStackTrace();
        int escritas = 0;
        for (int i = 0; i < pilha.length && escritas < MAX_LINHAS_DA_PILHA; i++) {
            // A primeira linha mostra onde a exceção nasceu; as outras, só o caminho pelo código do sistema.
            if (i == 0 || pilha[i].getClassName().startsWith(PACOTE_DO_SISTEMA)) {
                texto.append(System.lineSeparator()).append("\tem ").append(pilha[i]);
                escritas++;
            }
        }
        return texto.toString();
    }
}
