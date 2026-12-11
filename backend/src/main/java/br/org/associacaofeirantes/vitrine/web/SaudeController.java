package br.org.associacaofeirantes.vitrine.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** O app chama para saber se a internet voltou (faixa de conexão). Sem corpo, sem cache e fora do limite. */
@RestController
class SaudeController {

    @GetMapping("/api/v1/public/saude")
    ResponseEntity<Void> saude() {
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
}
