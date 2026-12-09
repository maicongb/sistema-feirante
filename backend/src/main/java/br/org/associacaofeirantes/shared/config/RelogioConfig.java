package br.org.associacaofeirantes.shared.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class RelogioConfig {

    /** Relógio único da aplicação. Os testes o substituem por um relógio controlável. */
    @Bean
    Clock relogio(FeiraProperties propriedades) {
        return Clock.system(ZoneId.of(propriedades.fuso()));
    }
}
