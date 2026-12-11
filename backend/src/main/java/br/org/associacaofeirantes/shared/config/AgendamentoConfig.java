package br.org.associacaofeirantes.shared.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Liga o agendamento das rotinas (S5). Cada rotina decide sozinha se roda, conforme `feira.rotinas.habilitadas`. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class AgendamentoConfig {
}
