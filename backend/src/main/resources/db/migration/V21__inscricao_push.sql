-- Aviso de reserva nova no celular do feirante (Web Push). Uma linha por aparelho que o feirante autorizou.
-- É dado do aparelho, não do cliente: some quando o feirante sai da conta, desativa os avisos ou o serviço de push
-- avisa que o aparelho não existe mais. O texto do aviso não leva nome nem telefone de cliente.
CREATE TABLE inscricao_push (
    id            bigserial PRIMARY KEY,
    associado_id  bigint       NOT NULL REFERENCES associado (id) ON DELETE CASCADE,
    endpoint      varchar(500) NOT NULL,
    p256dh        varchar(130) NOT NULL,
    auth          varchar(40)  NOT NULL,
    criado_em     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uk_inscricao_push_endpoint UNIQUE (endpoint)
);

CREATE INDEX ix_inscricao_push_associado ON inscricao_push (associado_id);
