package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.Box;
import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import br.org.associacaofeirantes.associacao.domain.Setor;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.BoxRepository;
import br.org.associacaofeirantes.associacao.repository.BoxVinculoRepository;
import br.org.associacaofeirantes.associacao.repository.SetorRepository;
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

/** Setores, boxes e o vínculo box–associado (US-08, US-09, RN-BOX). */
@Service
public class SetorBoxService {

    private final SetorRepository setores;
    private final BoxRepository boxes;
    private final BoxVinculoRepository vinculos;
    private final AssociadoRepository associados;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    SetorBoxService(SetorRepository setores, BoxRepository boxes, BoxVinculoRepository vinculos,
            AssociadoRepository associados, AuditoriaService auditoria, Clock relogio) {
        this.setores = setores;
        this.boxes = boxes;
        this.vinculos = vinculos;
        this.associados = associados;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /** Box com quem o ocupa hoje ({@code titular} nulo quando o box está livre). */
    public record BoxComTitular(Box box, Associado titular) {
    }

    // ----- Setores -----

    @Transactional(readOnly = true)
    public List<Setor> listarSetores() {
        return setores.listarEmOrdem();
    }

    @Transactional
    public Setor criarSetor(String nome, Integer ordem, long autorUsuarioId) {
        String nomeLimpo = nome.trim();
        if (setores.existsByNomeIgnoreCase(nomeLimpo)) {
            throw setorRepetido();
        }
        Setor setor = setores.saveAndFlush(Setor.novo(nomeLimpo, ordem == null ? 0 : ordem));
        auditoria.registrar("setor", setor.id(), "SETOR_CRIADO", autorUsuarioId, Map.of());
        return setor;
    }

    @Transactional
    public Setor editarSetor(long setorId, String nome, Integer ordem, long autorUsuarioId) {
        Setor setor = buscarSetor(setorId);
        String nomeLimpo = nome.trim();
        if (setores.existsByNomeIgnoreCaseAndIdNot(nomeLimpo, setor.id())) {
            throw setorRepetido();
        }
        setor.alterar(nomeLimpo, ordem == null ? setor.ordem() : ordem);
        setores.saveAndFlush(setor);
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

    @Transactional(readOnly = true)
    public List<BoxComTitular> listarBoxes() {
        Map<Long, Associado> titulares = vinculos.todosVigentes().stream()
                .collect(Collectors.toMap(v -> v.box().id(), BoxVinculo::associado, (a, b) -> a));
        return boxes.listarEmOrdem().stream()
                .map(b -> new BoxComTitular(b, titulares.get(b.id())))
                .toList();
    }

    @Transactional
    public BoxComTitular criarBox(String numero, long setorId, long autorUsuarioId) {
        String numeroLimpo = numero.trim();
        Setor setor = buscarSetor(setorId);
        if (boxes.existsByNumeroIgnoreCase(numeroLimpo)) {
            throw boxRepetido();
        }
        Box box = boxes.saveAndFlush(Box.novo(numeroLimpo, setor));
        auditoria.registrar("box", box.id(), "BOX_CRIADO", autorUsuarioId, Map.of("setorId", setor.id()));
        return new BoxComTitular(box, null);
    }

    @Transactional
    public BoxComTitular editarBox(long boxId, String numero, long setorId, long autorUsuarioId) {
        Box box = buscarBox(boxId);
        String numeroLimpo = numero.trim();
        Setor setor = buscarSetor(setorId);
        if (boxes.existsByNumeroIgnoreCaseAndIdNot(numeroLimpo, box.id())) {
            throw boxRepetido();
        }
        box.alterar(numeroLimpo, setor);
        boxes.saveAndFlush(box);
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
        auditoria.registrar("box", box.id(), "BOX_DESVINCULADO", autorUsuarioId,
                Map.of("associadoId", vinculo.associado().id(), "vinculoId", vinculo.id()));
    }

    private LocalDate hoje() {
        return LocalDate.now(relogio);
    }

    private Setor buscarSetor(long setorId) {
        return setores.findById(setorId).orElseThrow(() -> NegocioException.naoEncontrado("Setor não encontrado."));
    }

    private Box buscarBox(long boxId) {
        return boxes.findById(boxId).orElseThrow(() -> NegocioException.naoEncontrado("Box não encontrado."));
    }

    private static NegocioException setorRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "SETOR_JA_CADASTRADO", "Já existe um setor com esse nome.");
    }

    private static NegocioException boxRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "BOX_JA_CADASTRADO", "Já existe um box com esse número.");
    }
}
