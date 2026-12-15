# 01a — Isolamento entre equipes e spec da fase 4

**Estado:** concluída · **Branch:** `feat/f4-01a-isolamento-e-spec` · **Depende de:** nada · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nenhuma · **Parte da:** [01](01-entrar-ou-criar-equipe.md)

Como dono do app, quero saber, antes de abrir a entrada, se uma equipe pode alcançar dados de outra e ter a spec da fase 4 escrita, para decidir a abertura com segurança.

Sem mudança de comportamento do produto.

## Entregas

- [x] Auditoria de todas as consultas da API, dos tokens de ingestão, das conexões, dos sincronizadores e da unicidade de endereços (resultado na spec, "Auditoria de isolamento").
- [x] Testes de isolamento para as lacunas que valem hoje: ingestão com duas equipes de mesmos nomes, token de equipe diferente da dona do projeto, conexão de código de outra equipe no projeto.
- [x] Spec da fase 4 e ADR 0013.
- [x] Esqueleto das histórias 01b e 01c; a 01 vira o índice das três.
- [x] Pendências novas registradas (sincronizadores em fila única; limite de requisições por IP).

## Destino das lacunas que ficam

As cinco lacunas de teste listadas na spec são da **01b**, antes de ligar a chave `OPEN_TEAMS`.
