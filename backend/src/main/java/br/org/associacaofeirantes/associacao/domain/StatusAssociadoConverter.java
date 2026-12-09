package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class StatusAssociadoConverter implements AttributeConverter<StatusAssociado, String> {

    @Override
    public String convertToDatabaseColumn(StatusAssociado status) {
        return status == null ? null : status.valor();
    }

    @Override
    public StatusAssociado convertToEntityAttribute(String valor) {
        return valor == null ? null : StatusAssociado.deValor(valor);
    }
}
