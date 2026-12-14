package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.service.AuthService;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.ratelimit.IpDoCliente;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
class AuthController {

    private final AuthService auth;
    private final FeiraProperties propriedades;

    AuthController(AuthService auth, FeiraProperties propriedades) {
        this.auth = auth;
        this.propriedades = propriedades;
    }

    /** SEG-05: de onde veio a tentativa (IPv6 pelo /64), para o bloqueio por par (login, origem). */
    private String origem(HttpServletRequest requisicao) {
        return IpDoCliente.de(requisicao, propriedades.seguranca().proxiesConfiaveis());
    }

    record LoginFeiranteResposta(String accessToken, Instant expiraEm, boolean deveTrocarPin) {
    }

    record LoginDiretoriaResposta(String accessToken, Instant expiraEm, boolean deveTrocarSenha) {
    }

    record EuResposta(Perfil perfil, String nome, boolean deveTrocarPin) {
    }

    @PostMapping("/feirante/login")
    LoginFeiranteResposta loginFeirante(@Valid @RequestBody LoginFeiranteRequisicao r,
            HttpServletRequest requisicao) {
        AuthService.LoginFeirante login = auth.loginFeirante(r.telefone(), r.pin(), origem(requisicao));
        return new LoginFeiranteResposta(login.token().accessToken(), login.token().expiraEm(),
                login.deveTrocarPin());
    }

    @PostMapping("/diretoria/login")
    LoginDiretoriaResposta loginDiretoria(@Valid @RequestBody LoginDiretoriaRequisicao r,
            HttpServletRequest requisicao) {
        AuthService.LoginDiretoria login = auth.loginDiretoria(r.email(), r.senha(), origem(requisicao));
        return new LoginDiretoriaResposta(login.token().accessToken(), login.token().expiraEm(),
                login.deveTrocarSenha());
    }

    /** US-40: 204 e o token usado deixa de valer; o app entra de novo com a senha nova (P-5). */
    @PutMapping("/senha")
    ResponseEntity<Void> trocarSenha(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody TrocaDeSenhaRequisicao r) {
        auth.trocarSenha(Long.parseLong(jwt.getSubject()), r.senhaAtual(), r.senhaNova());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/pin")
    ResponseEntity<Void> trocarPin(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody TrocaDePinRequisicao r) {
        auth.trocarPin(Long.parseLong(jwt.getSubject()), r.pinAtual(), r.pinNovo());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    EuResposta eu(@AuthenticationPrincipal Jwt jwt) {
        AuthService.Eu eu = auth.eu(Long.parseLong(jwt.getSubject()));
        return new EuResposta(eu.perfil(), eu.nome(), eu.deveTrocarPin());
    }
}
