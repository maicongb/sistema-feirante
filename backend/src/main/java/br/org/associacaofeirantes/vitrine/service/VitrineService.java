package br.org.associacaofeirantes.vitrine.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.associacao.api.AgendaDasBancas.FeiraNaData;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.associacao.api.ProximoDiaDeFeira;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.BancaDetalhada;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.CategoriaPublica;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoPublico;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Pagina;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Vitrine pública (US-23, US-28, US-29). A associação diz quem pode aparecer; o catálogo devolve as bancas desses
 * associados que têm produto ativo. Nome e telefone do associado nunca saem daqui (Arquitetura 4.6).
 */
@Service
public class VitrineService {

    static final int TAMANHO_PADRAO = 20;
    static final int TAMANHO_MAXIMO = 50;

    private final DiretorioPublico diretorio;
    private final CatalogoPublico catalogo;
    private final AgendaDasBancas agenda;
    private final Arquivos arquivos;

    VitrineService(DiretorioPublico diretorio, CatalogoPublico catalogo, AgendaDasBancas agenda, Arquivos arquivos) {
        this.diretorio = diretorio;
        this.catalogo = catalogo;
        this.agenda = agenda;
        this.arquivos = arquivos;
    }

    public record BancaResumo(long id, String nome, String descricao, List<BoxPublico> boxes, UUID fotoId) {
    }

    /**
     * {@code onde}: em quais dias da semana a banca vai, com o lugar e os boxes de lá (FI-S4). Vazio quando a banca
     * não tem dia marcado. {@code proximaData}: a próxima data dela na feira, vazia sem feira aberta.
     */
    public record BancaCompleta(long id, String nome, String descricao, List<BoxPublico> boxes,
            String whatsappComercial, List<CatalogoPublico.ProdutoDaBanca> produtos, boolean aceitaReserva,
            UUID fotoId, List<Onde> onde, Optional<ProximoDiaDeFeira.Dia> proximaData) {
    }

    /** Um dia da banca: o lugar de costume daquele dia e os boxes da banca nesse lugar. */
    public record Onde(AgendaDasBancas.DiaDaBanca dia, List<BoxPublico> boxes) {
    }

    public List<CategoriaPublica> categorias() {
        return catalogo.categoriasAtivas();
    }

    /**
     * Com {@code data} (FI-S4), só as bancas que estão na feira nessa data, e só os boxes do lugar dela (sem box
     * quando a feira foi para outro lugar, DI-8). Data sem feira: nenhuma banca.
     */
    public Pagina<BancaResumo> bancas(String q, Long categoriaId, LocalDate data, int page, int size) {
        String termo = termoValido(q);
        validarPagina(page, size);
        Map<Long, List<BoxPublico>> visiveis = naData(diretorio.visiveis(), data);
        return catalogo.bancas(visiveis.keySet(), termo, categoriaId, page, size)
                .mapear(b -> new BancaResumo(b.id(), b.nome(), b.descricao(), visiveis.get(b.associadoId()),
                        b.fotoId()));
    }

    private Map<Long, List<BoxPublico>> naData(Map<Long, List<BoxPublico>> visiveis, LocalDate data) {
        if (data == null) {
            return visiveis;
        }
        Optional<FeiraNaData> feiraNaData = agenda.feira(data);
        if (feiraNaData.isEmpty()) {
            return Map.of();
        }
        FeiraNaData f = feiraNaData.get();
        Map<Long, List<BoxPublico>> resultado = new LinkedHashMap<>();
        for (Long id : agenda.naData(visiveis.keySet(), data)) {
            resultado.put(id, f.outroLugar() ? List.of() : doLugar(visiveis.get(id), f.dia().localNome()));
        }
        return resultado;
    }

    private static List<BoxPublico> doLugar(List<BoxPublico> boxes, String lugar) {
        if (boxes == null || lugar == null) {
            return List.of();
        }
        return boxes.stream().filter(b -> lugar.equalsIgnoreCase(b.local())).toList();
    }

    /** Banca oculta, suspensa ou sem produto responde igual a uma que não existe (RN-STA-05). */
    public BancaCompleta banca(long bancaId) {
        Map<Long, List<BoxPublico>> visiveis = diretorio.visiveis();
        BancaDetalhada b = catalogo.banca(bancaId, visiveis.keySet())
                .orElseThrow(() -> new NegocioException(HttpStatus.NOT_FOUND, "BANCA_NAO_ENCONTRADA",
                        "Banca não encontrada."));
        // US-31: sem produto disponível ou sem data da banca na feira, o botão "Reservar" nem é oferecido.
        Optional<ProximoDiaDeFeira.Dia> proxima = agenda.proximaData(b.associadoId());
        boolean aceitaReserva = b.produtos().stream().anyMatch(CatalogoPublico.ProdutoDaBanca::disponivel)
                && proxima.isPresent();
        List<BoxPublico> boxes = visiveis.get(b.associadoId());
        List<Onde> onde = agenda.dias(b.associadoId()).stream().map(d -> new Onde(d, doLugar(boxes, d.localNome())))
                .toList();
        return new BancaCompleta(b.id(), b.nome(), b.descricao(), boxes, b.whatsappComercial(), b.produtos(),
                aceitaReserva, b.fotoId(), onde, proxima);
    }

    /** Com {@code data} (FI-S4), só os produtos das bancas que estão na feira nessa data. */
    public Pagina<ProdutoPublico> produtos(String q, Long categoriaId, LocalDate data, int page, int size) {
        String termo = termoValido(q);
        validarPagina(page, size);
        return catalogo.produtos(naData(diretorio.visiveis(), data).keySet(), termo, categoriaId, page, size);
    }

    /**
     * Foto da vitrine (F2-S3): só a de banca visível com produto ativo ou de produto ativo dela (RN-ARQ-04). Fora
     * disso, 404 igual ao de um id que não existe.
     */
    public byte[] imagem(UUID id, Arquivos.Tamanho tamanho) {
        if (!catalogo.fotoPublica(id, diretorio.visiveis().keySet())) {
            throw fotoNaoEncontrada();
        }
        return arquivos.imagem(id, tamanho).orElseThrow(VitrineService::fotoNaoEncontrada);
    }

    private static NegocioException fotoNaoEncontrada() {
        return NegocioException.naoEncontrado("Foto não encontrada.");
    }

    private static String termoValido(String q) {
        if (q == null || q.isBlank()) {
            return null;
        }
        String termo = q.trim();
        if (termo.length() < 2 || termo.length() > 60) {
            throw NegocioException.campoInvalido("q", "Digite de 2 a 60 letras para buscar.");
        }
        return termo;
    }

    private static void validarPagina(int page, int size) {
        if (page < 0) {
            throw NegocioException.campoInvalido("page", "Página inválida.");
        }
        if (size < 1 || size > TAMANHO_MAXIMO) {
            throw NegocioException.campoInvalido("size", "Use de 1 a " + TAMANHO_MAXIMO + " por página.");
        }
    }
}
