package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.service.AuthService;
import br.org.associacaofeirantes.auth.service.JwtService;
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

    AuthController(AuthService auth) {
        this.auth = auth;
    }

    record LoginFeiranteResposta(String accessToken, Instant expiraEm, boolean deveTrocarPin) {
    }

    record LoginDiretoriaResposta(String accessToken, Instant expiraEm) {
    }

    record EuResposta(Perfil perfil, String nome, boolean deveTrocarPin) {
    }

    @PostMapping("/feirante/login")
    LoginFeiranteResposta loginFeirante(@Valid @RequestBody LoginFeiranteRequisicao r) {
        AuthService.LoginFeirante login = auth.loginFeirante(r.telefone(), r.pin());
        return new LoginFeiranteResposta(login.token().accessToken(), login.token().expiraEm(),
                login.deveTrocarPin());
    }

    @PostMapping("/diretoria/login")
    LoginDiretoriaResposta loginDiretoria(@Valid @RequestBody LoginDiretoriaRequisicao r) {
        JwtService.TokenEmitido token = auth.loginDiretoria(r.email(), r.senha());
        return new LoginDiretoriaResposta(token.accessToken(), token.expiraEm());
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
