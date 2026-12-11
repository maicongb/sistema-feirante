package br.org.associacaofeirantes.shared.util;

import java.util.List;
import java.util.function.Function;

/** Página de resultados no formato que as listas da API já usam. */
public record Pagina<T>(List<T> content, int page, int size, long totalElements) {

    public <R> Pagina<R> mapear(Function<T, R> f) {
        return new Pagina<>(content.stream().map(f).toList(), page, size, totalElements);
    }
}
