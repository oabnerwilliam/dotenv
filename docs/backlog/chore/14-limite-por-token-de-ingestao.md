# Chore 14 — Limite por token de ingestão e poda do Histórico

**Estado:** a planejar · **Branch:** `chore/f2-limite-por-token-de-ingestao` · **Depende de:** fase 2: 05 e 10 · **Spec:** fase 2, aviso do pipeline · **Tela:** a definir · **Origem:** pendência da história 05 da fase 2 (2026-12-06, atualizada em 2026-12-08); movida para cá por decisão do usuário em 2026-12-12, no planejamento da [fase 3 · 03](../fase-3/03-compose-de-producao.md)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero que um token de ingestão vazado não consiga apagar o histórico de avisos nem encher o Histórico, para um vazamento ser um incômodo e não uma perda de dados.

## Direção

- Um token vazado, com 500 chamadas, apaga o histórico legítimo de **avisos** do projeto (a poda é por fonte: as leituras da plataforma ficam).
- Também põe branches falsas nos serviços que estão no automático (o manual fica protegido), grava eventos sem limite no Histórico (que não tem poda) e sobe a `version` do ambiente a cada branch nova, o que faz edições manuais caírem em conflito durante uma rajada.
- Um limite sozinho só atrasa o estrago: ver limite por token **e** retenção.

## A ver no planejamento

- Limite de requisições por token, retenção por tempo e poda do Histórico: o que entra.
- Rota inexistente (404) e corpo recusado (400 e 413) não contam no limite de requisições da API (herança da antiga 12 da fase 1).
- O aviso por identidade do GitHub Actions ([fase 4 · 02](../fase-4/02-aviso-do-pipeline-por-oidc.md)) não tem token: o mesmo limite e a mesma retenção valem por repositório autorizado.
- Limitar na borda exigiria uma imagem própria do Caddy com complemento (descartado na fase 3 · 03).
