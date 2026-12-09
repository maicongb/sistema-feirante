@'
# AGENTS.md — Sistema da Associação de Feirantes

## 1. Contexto e Objetivo
Sistema para auxiliar uma associação de feirantes com múltiplos segmentos (alimentos, hortifrúti, cosméticos, roupas, utilidades e outros).
Deve equilibrar **gestão administrativa da associação** com **ferramentas práticas de visibilidade e rotina para o feirante** e **descoberta/reserva para o cliente**.

## 2. Perfis de Usuário
- **Diretoria / Administração:** Gerencia associados, boxes/setores, avisos, ocorrências e cobranças/mensalidades.
- **Feirante (Associado):** Mantém seu perfil/banca, produtos/disponibilidade, reservas/encomendas simples e consulta sua situação na associação.
- **Cliente Final:** Consulta a vitrine da feira, localiza bancas/produtos e faz reservas ou solicitações simples de retirada/contato.

## 3. Premissas Críticas de Uso na Feira
- O feirante opera frequentemente no celular, com pressa e com uma mão.
- A conexão móvel (4G) pode oscilar ou cair durante o expediente.
- A interface deve priorizar clareza, botões grandes, textos diretos e bom contraste para leitura ao ar livre.
- Simplicidade operacional supera complexidade técnica no MVP.

## 4. Stack e Diretrizes Técnicas (MVP Fase 1)
- **Backend:** Java + Spring Boot (API REST bem estruturada, validação consistente, separação clara de camadas).
- **Frontend:** Angular (arquitetura responsiva/mobile-first e preparada para evolução como PWA).
- **Banco de Dados:** Banco relacional (SQL Server ou PostgreSQL — manter consistência de tipos, chaves e migrations).
- **Princípio:** Começar com arquitetura modular simples (monolito modular bem organizado), evitando microserviços prematuros no MVP.

## 5. Escopo do MVP Fase 1 (Foco)
- Cadastro e gestão de associados e bancas/setores.
- Vitrine/catálogo de produtos e busca por categoria/banca.
- Fluxo simples de reserva/encomenda ou contato rápido com o feirante.
- Gestão básica de taxas/mensalidades e comunicados da associação.
- **Não antecipar** funcionalidades de fases futuras sem solicitação explícita.

## 6. Regras para Agentes e Skills (BMAD / Desenvolvimento)
- **Fonte da verdade:** Leia este arquivo e os artefatos aprovados do projeto antes de gerar especificações ou código.
- **Sem suposições silenciosas:** Se houver ambiguidade de regra de negócio, explicite as premissas assumidas e pergunte/aponte o ponto de atenção em vez de inventar comportamentos complexos.
- **Foco no passo atual:** Durante a descoberta e arquitetura, gere artefatos claros e revisáveis antes de criar código de aplicação.
- **Anti-bloat:** Não adicione bibliotecas, padrões rebuscados ou camadas extras sem justificativa direta para o MVP.
- **Rastreabilidade:** Mantenha consistência de nomes de entidades, endpoints e regras entre *Project Brief*, *PRD*, *Arquitetura* e código.
'@ | Set-Content -Path .\AGENTS.md -Encoding UTF8
