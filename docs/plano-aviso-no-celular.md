# Aviso de reserva nova no celular do feirante

**Status:** implementado (backend, app e docs); **ainda não testado em celular de verdade**. O teste em aparelho real está no `docs/gate-de-piloto.md`.
**Decisão do dono:** antecipar o push que estava adiado em DF-14 (`docs/fase-2-plano.md`). Só o feirante recebe aviso com o app fechado; o cliente continua acompanhando pela página da reserva.

## 1. O que o feirante vê
- **App fechado:** chega uma notificação "Reserva nova" (ou "N reservas novas"). Ao tocar, abre `/reservas`. O texto **não leva nome, telefone nem item** do cliente: ele passa pelos serviços do Google, da Apple e da Mozilla.
- **App aberto:** um bipe curto de dois tons e vibração (só Android), junto da faixa "Chegou uma reserva nova". Botão "Som e vibração: ligado/desligado" na tela de reservas, guardado no aparelho. O som toca só quando chega reserva nova, nunca ao abrir a tela. O navegador só libera áudio depois de um toque na tela; antes disso só vibra.
- **Ligar:** Minha banca → "Avisos de reserva no celular" → Ativar avisos (o navegador pede permissão), "Enviar aviso de teste" e Desativar. O cartão não aparece se o aparelho não suporta ou se o servidor está sem chaves.
- **iPhone:** só recebe com o app instalado na tela inicial (iOS 16.4 ou mais novo). Fora disso o cartão explica como instalar.
- **Celular compartilhado:** "Sair" tira o aparelho da conta do feirante que saiu. Sem rede ao sair, o servidor tira o aparelho quando o serviço de push o recusar, ou quando o próximo feirante ativar os avisos neste mesmo celular (o endereço do aparelho troca de dono).

## 2. Custo
Zero. Web Push usa os serviços de push do próprio navegador (Google, Apple, Mozilla), sem conta nem cobrança. O servidor só precisa de um par de chaves (VAPID), gerado uma vez.

## 3. Como funciona
| Peça | Onde |
|---|---|
| Reserva criada → `AvisoDePush(associadoId)` | `reserva/service/AvisosDeReserva.java` |
| Envio depois do commit, junção em 10 s, sem push se o feirante tem canal ao vivo aberto, EXPIRADA apaga a inscrição | `shared/push/EnvioDePush.java` |
| Criptografia RFC 8291 (aes128gcm) e assinatura VAPID RFC 8292, **só com o JDK** | `shared/push/CifraWebPush.java` |
| POST ao serviço de push (sem redirecionamento, 5 s e 10 s de limite) | `shared/push/EnviadorWebPush.java` |
| Inscrições (tabela `inscricao_push`, V21) e lista de hosts permitidos | `shared/push/InscricoesDePush.java` |
| Endpoints `/api/v1/feirante/push` | `feirante/web/PushController.java` |
| App | `core/push/aviso-no-celular.ts`, `features/feirante/banca/avisos-de-reserva.ts`, `core/ao-vivo/som-de-aviso.ts` |

Endpoints (perfil FEIRANTE):
| Método | Caminho | Faz |
|---|---|---|
| GET | `/chave` | Chave pública VAPID (404 se o push está desligado) |
| PUT | `/inscricao` | Guarda `{endpoint, chaves:{p256dh, auth}}` do aparelho; idempotente pelo `endpoint`; no máximo 5 aparelhos por feirante (o mais antigo sai) |
| POST | `/inscricao/remocao` | Tira o aparelho `{endpoint}` do próprio feirante (POST e não DELETE porque o `fetch` com `keepalive` do "Sair" e alguns proxies não levam corpo em DELETE) |
| POST | `/teste` | Aviso de teste ao próprio feirante; 422 sem aparelho, 429 se repetir em menos de 10 s |

## 4. Decisões e desvios
- **Sem biblioteca de push.** O plano previa `nl.martijndwars:web-push`. Ela puxa dependências antigas (bcprov-jdk15on, httpasyncclient, async-http-client, jose4j) e pesaria o backend. A cifra e a assinatura são curtas e foram escritas com o JDK, **conferidas byte a byte com o vetor do Apêndice A da RFC 8291** (`CifraWebPushTest`).
- **Anti-SSRF:** o servidor faz POST no endereço que o aparelho informa. Só entra `https`, porta 443, sem usuário na URL, em até 500 caracteres e só nos hosts `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` e `*.notify.windows.com`. Redirecionamento nunca é seguido. Chave do aparelho e segredo são validados (ponto P-256 e 16 bytes).
- **Regra de arquitetura:** `ArquiteturaTest.semCanaisDeEnvioDoPin` proíbe HTTP de saída para que o PIN nunca saia por canal externo. A única exceção é `EnviadorWebPush`, que manda um texto fixo e nunca o PIN nem dado de cliente.
- **Falha do push nunca derruba a reserva:** o envio é depois do commit, em outra thread, e exceção é só registrada.
- **Sem chaves, desligado:** sem `FEIRA_PUSH_CHAVE_PUBLICA` e `FEIRA_PUSH_CHAVE_PRIVADA` nada é enviado, o `GET /chave` devolve 404 e o app esconde o cartão. Chaves que não formam um par fazem o servidor não subir.
- **Chaves:** `deploy/scripts/gerar-chaves-push.sh` (uma vez; guardar a privada como os outros segredos; trocar o par obriga a ativar de novo em todos os aparelhos).
- **LGPD:** a inscrição é dado do aparelho do feirante (endereço do serviço de push e duas chaves), apagada ao desativar, ao sair, quando o serviço a recusa e com o associado (`ON DELETE CASCADE`). A notificação não leva dado de cliente.

## 5. Fora do escopo
Aviso ao cliente (confirmada, recusada); lembrete antes de a reserva expirar (precisa de rotina agendada); push para a Diretoria; escolha de toque; dado da reserva no texto da notificação; WhatsApp automático.
