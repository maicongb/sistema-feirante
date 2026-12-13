package br.org.associacaofeirantes.reserva.web;

import br.org.associacaofeirantes.reserva.service.ReservasDaData;
import br.org.associacaofeirantes.reserva.service.ReservasDaData.Contagem;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Só números, sem dado de cliente: quantas reservas em aberto uma data tem (FI-S4, DI-2). */
@RestController
@RequestMapping("/api/v1/admin/reservas")
class ReservaAdminController {

    private final ReservasDaData servico;

    ReservaAdminController(ReservasDaData servico) {
        this.servico = servico;
    }

    @GetMapping("/contagem")
    Contagem contagem(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate data) {
        if (data == null) {
            throw NegocioException.campoInvalido("data", "Informe a data.");
        }
        return servico.contar(data);
    }
}
