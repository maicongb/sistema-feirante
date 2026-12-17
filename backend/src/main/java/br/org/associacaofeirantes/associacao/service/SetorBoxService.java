package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.Box;
import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.domain.Setor;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.BoxRepository;
import br.org.associacaofeirantes.associacao.repository.BoxVinculoRepository;
import br.org.associacaofeirantes.associacao.repository.LocalFeiraRepository;
import br.org.associacaofeirantes.associacao.repository.SetorRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Setores, boxes e o vínculo box–associado (US-08, US-09, RN-BOX), cada setor e box dentro de um lugar (FI-S2). */
@Service
public class SetorBoxService {

    private final SetorRepository setores;
    private final BoxRepository boxes;
    private final BoxVinculoRepository vinculos;
    private final AssociadoRepository associados;
    private final LocalFeiraRepository lugares;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    SetorBoxService(SetorRepository setores, BoxRepository boxes, BoxVinculoRepository vinculos,
            AssociadoRepository associados, LocalFeiraRepository lugares, AuditoriaService auditoria, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.setores = setores;
        this.boxes = boxes;
        this.vinculos = vinculos;
        this.associados = associados;
        this.lugares = lugares;
        this.auditoria = auditoria;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    /** Box com quem o ocupa hoje ({@code titular} nulo quando o box está livre). */
    public record BoxComTitular(Box box, Associado titular) {
    }

    // ----- Setores -----

    /** Sem {@code localId}, os setores de todos os lugares; com ele, só os daquele lugar. */
    @Transactional(readOnly = true)
    public List<Setor> listarSetores(Long localId) {
        return localId == null ? setores.listarEmOrdem() : setores.listarDoLugar(localId);
    }

    /**
     * Cria o setor no lugar pedido. Sem {@code localId}, vai para o primeiro lugar ativo, para não quebrar quem
     * já usava a tela antes dos lugares (FI-S2).
     */
    @Transactional
    public Setor criarSetor(String nome, Integer ordem, Long localId, long autorUsuarioId) {
        String nomeLimpo = nome.trim();
        LocalFeira local = lugarDoNovoSetor(localId);
        if (setores.existsByLocalIdAndNomeIgnoreCase(local.id(), nomeLimpo)) {
            throw setorRepetido();
        }
        Setor setor = setores.saveAndFlush(Setor.novo(nomeLimpo, ordem == null ? 0 : ordem, local));
        auditoria.registrar("setor", setor.id(), "SETOR_CRIADO", autorUsuarioId, Map.of("localId", local.id()));
        return setor;
    }

    private LocalFeira lugarDoNovoSetor(Long localId) {
        if (localId == null) {
            return lugares.findFirstByAtivoTrueOrderByIdAsc()
                    .orElseThrow(() -> new NegocioException(HttpStatus.CONFLICT, "SEM_LUGAR",
                            "Cadastre um lugar da feira antes de criar setores."));
        }
        return lugares.findById(localId).filter(LocalFeira::ativo)
                .orElseThrow(() -> NegocioException.campoInvalido("localId", "Escolha um lugar ativo."));
    }

    @Transactional
    public Setor editarSetor(long setorId, String nome, Integer ordem, long autorUsuarioId) {
        Setor setor = buscarSetor(setorId);
        String nomeLimpo = nome.trim();
        if (setores.existsByLocalIdAndNomeIgnoreCaseAndIdNot(setor.local().id(), nomeLimpo, setor.id())) {
            throw setorRepetido();
        }
        setor.alterar(nomeLimpo, ordem == null ? setor.ordem() : ordem);
        setores.saveAndFlush(setor);
        vitrine.mudouParaTodas();
        auditoria.registrar("setor", setor.id(), "SETOR_EDITADO", autorUsuarioId, Map.of());
        return setor;
    }

    /** Setor com box não pode sair: os boxes ficariam sem setor (RN-BOX-01). */
    @Transactional
    public void removerSetor(long setorId, long autorUsuarioId) {
        Setor setor = buscarSetor(setorId);
        if (boxes.existsBySetorId(setor.id())) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "SETOR_COM_BOXES",
                    "Este setor ainda tem boxes. Mude os boxes de setor antes de remover.");
        }
        setores.delete(setor);
        setores.flush();
        auditoria.registrar("setor", setorId, "SETOR_REMOVIDO", autorUsuarioId, Map.of());
    }

    // ----- Boxes -----

    /** Sem {@code localId}, os boxes de todos os lugares; com ele, só os daquele lugar. */
    @Transactional(readOnly = true)
    public List<BoxComTitular> listarBoxes(Long localId) {
        Map<Long, Associado> titulares = vinculos.todosVigentes().stream()
                .collect(Collectors.toMap(v -> v.box().id(), BoxVinculo::associado, (a, b) -> a));
        return boxes.listarEmOrdem().stream()
                .filter(b -> localId == null || localId.equals(b.localId()))
                .map(b -> new BoxComTitular(b, titulares.get(b.id())))
                .toList();
    }

    @Transactional
    public BoxComTitular criarBox(String numero, long setorId, long autorUsuarioId) {
        String numeroLimpo = numero.trim();
        Setor setor = buscarSetor(setorId);
        if (boxes.existsByLocalIdAndNumeroIgnoreCase(setor.local().id(), numeroLimpo)) {
            throw boxRepetido();
        }
        Box box = boxes.saveAndFlush(Box.novo(numeroLimpo, setor));
        auditoria.registrar("box", box.id(), "BOX_CRIADO", autorUsuarioId,
                Map.of("setorId", setor.id(), "localId", box.localId()));
        return new BoxComTitular(box, null);
    }

    /** O box pode trocar de setor dentro do mesmo lugar; de lugar, não (FI-S2). */
    @Transactional
    public BoxComTitular editarBox(long boxId, String numero, long setorId, long autorUsuarioId) {
        Box box = buscarBox(boxId);
        String numeroLimpo = numero.trim();
        Setor setor = buscarSetor(setorId);
        if (!setor.local().id().equals(box.localId())) {
            throw NegocioException.campoInvalido("setorId",
                    "Escolha um setor deste mesmo lugar. O box não muda de lugar.");
        }
        if (boxes.existsByLocalIdAndNumeroIgnoreCaseAndIdNot(box.localId(), numeroLimpo, box.id())) {
            throw boxRepetido();
        }
        box.alterar(numeroLimpo, setor);
        boxes.saveAndFlush(box);
        vitrine.mudouParaTodas();
        auditoria.registrar("box", box.id(), "BOX_EDITADO", autorUsuarioId, Map.of("setorId", setor.id()));
        return new BoxComTitular(box, vinculos.vigenteDoBox(box.id()).map(BoxVinculo::associado).orElse(null));
    }

    /** Valor individual do box (US-12). Nulo volta ao padrão; zero isenta. Vale também para box sem titular. */
    @Transactional
    public BoxComTitular alterarValor(long boxId, BigDecimal valorIndividual, long autorUsuarioId) {
        Box box = boxes.buscarParaAtualizar(boxId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Box não encontrado."));
        BigDecimal novo = valorIndividual == null ? null : valorIndividual.setScale(2);
        BigDecimal anterior = box.valorIndividual();
        boolean mudou = anterior == null ? novo != null : novo == null || anterior.compareTo(novo) != 0;
        if (mudou) {
            box.alterarValor(novo);
            boxes.saveAndFlush(box);
            Map<String, Object> detalhe = new java.util.LinkedHashMap<>();
            detalhe.put("de", anterior == null ? null : anterior.toPlainString());
            detalhe.put("para", novo == null ? null : novo.toPlainString());
            auditoria.registrar("box", box.id(), "BOX_VALOR_ALTERADO", autorUsuarioId, detalhe);
        }
        return new BoxComTitular(box, vinculos.vigenteDoBox(box.id()).map(BoxVinculo::associado).orElse(null));
    }

    // ----- Posição no mapa -----

    /** Os boxes que o associado tem hoje, na ordem da feira, para ele marcar a posição de cada um. */
    @Transactional(readOnly = true)
    public List<Box> boxesDoAssociado(long associadoId) {
        return vinculos.vigentesDoAssociado(associadoId).stream().map(BoxVinculo::box).toList();
    }

    /**
     * Posição do box no mapa (latitude e longitude juntas; as duas nulas apagam). A Diretoria mexe em qualquer box;
     * o feirante ({@code associadoId} diferente de nulo) só no que está vinculado a ele agora, e qualquer outro
     * responde "não encontrado", sem dizer que o box existe. A posição fica no box: se ele trocar de dono, continua.
     */
    @Transactional
    public BoxComTitular posicionar(long boxId, BigDecimal latitude, BigDecimal longitude, Long associadoId,
            long autorUsuarioId) {
        Box box = buscarBox(boxId);
        if (associadoId != null && vinculos.vigenteDoBox(box.id())
                .filter(v -> v.associado().id().equals(associadoId)).isEmpty()) {
            throw NegocioException.naoEncontrado("Box não encontrado.");
        }
        BigDecimal lat = latitude == null ? null : latitude.setScale(6, java.math.RoundingMode.HALF_UP);
        BigDecimal lon = longitude == null ? null : longitude.setScale(6, java.math.RoundingMode.HALF_UP);
        if ((lat == null) != (lon == null)) {
            throw NegocioException.campoInvalido("latitude", "Informe latitude e longitude juntas.");
        }
        if (lat != null && (lat.abs().compareTo(BigDecimal.valueOf(90)) > 0
                || lon.abs().compareTo(BigDecimal.valueOf(180)) > 0)) {
            throw NegocioException.campoInvalido("latitude",
                    "Posição fora do mapa. Latitude vai de -90 a 90 e longitude, de -180 a 180.");
        }
        box.posicionar(lat, lon);
        boxes.saveAndFlush(box);
        Map<String, Object> detalhe = new java.util.LinkedHashMap<>();
        detalhe.put("latitude", lat == null ? null : lat.toPlainString());
        detalhe.put("longitude", lon == null ? null : lon.toPlainString());
        vitrine.mudouParaTodas();
        auditoria.registrar("box", box.id(), "BOX_POSICIONADO", autorUsuarioId, detalhe);
        return new BoxComTitular(box, vinculos.vigenteDoBox(box.id()).map(BoxVinculo::associado).orElse(null));
    }

    // ----- Vínculo -----

    /** Um box tem no máximo um titular (RN-BOX-02). Para trocar, a Diretoria desvincula antes (RN-BOX-03). */
    @Transactional
    public BoxComTitular vincular(long boxId, long associadoId, long autorUsuarioId) {
        Box box = boxes.buscarParaAtualizar(boxId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Box não encontrado."));
        Associado associado = associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
        vinculos.vigenteDoBox(box.id()).ifPresent(atual -> {
            String quem = atual.associado().id().equals(associado.id()) ? "a este associado"
                    : "a " + atual.associado().nome();
            throw new NegocioException(HttpStatus.CONFLICT, "BOX_JA_VINCULADO",
                    "O box " + box.numero() + " já está vinculado " + quem
                            + ". Desvincule o box antes de vincular de novo.");
        });
        BoxVinculo vinculo = vinculos.saveAndFlush(BoxVinculo.novo(box, associado, hoje()));
        vitrine.mudouParaTodas();
        auditoria.registrar("box", box.id(), "BOX_VINCULADO", autorUsuarioId,
                Map.of("associadoId", associado.id(), "vinculoId", vinculo.id()));
        return new BoxComTitular(box, associado);
    }

    /** Fecha o vínculo com a data de hoje. A linha fica como histórico (RN-BOX-03). */
    @Transactional
    public void desvincular(long boxId, long autorUsuarioId) {
        Box box = boxes.buscarParaAtualizar(boxId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Box não encontrado."));
        BoxVinculo vinculo = vinculos.vigenteDoBox(box.id())
                .orElseThrow(() -> NegocioException.naoEncontrado("Este box não está vinculado a ninguém."));
        vinculo.encerrar(hoje());
        vinculos.saveAndFlush(vinculo);
        vitrine.mudouParaTodas();
        auditoria.registrar("box", box.id(), "BOX_DESVINCULADO", autorUsuarioId,
                Map.of("associadoId", vinculo.associado().id(), "vinculoId", vinculo.id()));
    }

    private LocalDate hoje() {
        return LocalDate.now(relogio);
    }

    private Setor buscarSetor(long setorId) {
        return setores.buscar(setorId).orElseThrow(() -> NegocioException.naoEncontrado("Setor não encontrado."));
    }

    private Box buscarBox(long boxId) {
        return boxes.buscarParaAtualizar(boxId).orElseThrow(() -> NegocioException.naoEncontrado("Box não encontrado."));
    }

    private static NegocioException setorRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "SETOR_JA_CADASTRADO", "Já existe um setor com esse nome neste lugar.");
    }

    private static NegocioException boxRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "BOX_JA_CADASTRADO", "Já existe um box com esse número neste lugar.");
    }
}
