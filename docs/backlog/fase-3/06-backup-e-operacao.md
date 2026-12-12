# 06 — Backup, restauração testada e operação

**Estado:** a planejar · **Branch:** `chore/f3-06-backup-e-operacao` · **Depende de:** 04 (pode andar junto da 05) · **Spec:** infra em VPS, "Desenho" item 9 e "Anti-objetivos" · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero um backup do banco agendado e copiado para fora da VPS, com a restauração **testada**, para não perder dados e poder dar a produção como pronta.

## Direção

- **Backup:** `pg_dump` agendado (cron na VPS ou um container próprio) e copiado para **fora da VPS**. O dump cobre o schema `public` do app e o `auth` do login (sem as contas, ninguém entra).
- **Restauração testada** antes de dar a produção como pronta: restaurar o dump num Postgres limpo e subir a API contra ele. Backup nunca testado não conta.
- **Documento de operação** em `docs/operacao/` (junto do roteiro da 05): subir, atualizar, voltar versão, ler logs (`docker compose logs`), renovar certificados (o Caddy faz sozinho; saber conferir), rotacionar segredos e restaurar o backup. Nada de domínio real, IP ou segredo: usar `seudominio.example`.
- **Monitoramento mínimo:** só logs do Docker e, se o usuário quiser, um verificador externo simples de disponibilidade. Métricas e alertas sofisticados estão fora de escopo.

## Decisões em aberto

- **Onde guardar os dumps** (outra máquina do usuário ou armazenamento de objetos barato): **decide o usuário** neste planejamento.
- Frequência e retenção dos dumps, e se são cifrados antes de sair da VPS (o repositório é público, o dump não é: tem e-mails e os tokens das conexões já cifrados com `CONNECTION_ENCRYPTION_KEY`, que é guardada à parte).

## A ver no planejamento

- A chave `CONNECTION_ENCRYPTION_KEY` precisa estar no mesmo lugar seguro dos dumps: sem ela, a restauração devolve as conexões inutilizadas. Documentar.
- A pendência do 409 `CONFLICT` do aviso do pipeline (história 10 da fase 2): dizer no guia que o 409 pede nova tentativa e conferir se a action já tenta de novo.
- Política de rotação de logs do Docker (deixada para quem constrói na spec).
- Como lembrar a pessoa de testar a restauração de tempos em tempos (um item no guia, não um alerta).
- Do teste da 01 ([ADR 0009](../../adr/0009-gotrue-isolado.md)): o papel `supabase_auth_admin` é do servidor Postgres e **não vai no `pg_dump`** de um banco; a restauração precisa criá-lo antes. A chave de assinatura e a chave de serviço do login são guardadas com os segredos, como a `CONNECTION_ENCRYPTION_KEY`; a troca da chave de serviço, que vence, entra no guia.
