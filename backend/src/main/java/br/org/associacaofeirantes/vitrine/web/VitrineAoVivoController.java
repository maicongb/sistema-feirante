package br.org.associacaofeirantes.vitrine.web;

import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import br.org.associacaofeirantes.shared.aovivo.RespostaAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.ratelimit.IpDoCliente;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Vitrine ao vivo, sem login: avisa quem está com a vitrine aberta quando um produto fica disponível ou indisponível.
 * O aviso só leva o id da banca; a tela busca de novo pelos endereços de sempre. Como é anônimo, tem teto por IP e
 * teto geral; acima disso a resposta é 503 e o app volta a consultar de tempos em tempos.
 */
@RestController
@RequestMapping("/api/v1/public/vitrine")
class VitrineAoVivoController {

    static final int TETO_DA_VITRINE = 1_000;
    static final int ABAS_POR_IP = 5;

    private final CanaisAoVivo canais;
    private final FeiraProperties propriedades;

    VitrineAoVivoController(CanaisAoVivo canais, FeiraProperties propriedades) {
        this.canais = canais;
        this.propriedades = propriedades;
    }

    @GetMapping("/eventos")
    ResponseEntity<SseEmitter> eventos(HttpServletRequest requisicao) {
        String ip = IpDoCliente.de(requisicao, propriedades.seguranca().proxiesConfiaveis());
        return RespostaAoVivo.de(canais.abrirComTeto(Topicos.VITRINE, TETO_DA_VITRINE, ip, ABAS_POR_IP));
    }
}
