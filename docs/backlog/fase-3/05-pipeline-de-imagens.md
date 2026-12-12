# 05 — Pipeline de imagens, deploy e rollback

**Estado:** a planejar · **Branch:** `chore/f3-05-pipeline-de-imagens` · **Depende de:** 04 · **Spec:** infra em VPS, "Desenho" item 7 e "Decisões em aberto" · **Tela:** nenhuma

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como dono do app, quero que cada merge na `main` gere as imagens e que subir ou voltar uma versão seja um comando documentado, para o deploy ser repetível e o rollback não depender da minha memória.

## Direção

- O plano da spec: **construir as imagens no GitHub Actions**, publicar no **GHCR** e a VPS apenas baixar e subir (`docker compose pull && docker compose up -d`). **Decisão final do construtor**, com a alternativa de continuar construindo na VPS no começo.
- **Rollback reproduzível por comando:** imagens com tag por versão (commit ou data), e o compose apontando para uma tag. Migrações só para frente: voltar a imagem não desfaz uma migração.
- Roteiro de deploy e rollback em `docs/operacao/`, escrito junto.
- **Segredos do CI:** só o necessário para publicar no GHCR e, se houver deploy automático, a chave SSH da VPS. Nenhum segredo da aplicação passa pelo CI.
- **Aviso do pipeline do próprio .env:** o repositório poderia avisar o app em produção com a action `notify-deploy`; ver se vale como teste de ponta a ponta (o aviso exige URL pública, que existe depois da 04).

## A ver no planejamento

- Deploy automático a cada merge, ou por comando manual (`workflow_dispatch`), ou só publicar a imagem e puxar à mão na VPS.
- Visibilidade das imagens no GHCR (o repositório é público, as imagens não precisam ser) e como a VPS se autentica para baixá-las.
- Qual tag a VPS usa por padrão (`latest`, a do commit) e como o compose guarda a última versão boa para o rollback.
- O que o `pnpm gates` e o CI precisam passar a construir (os Dockerfiles novos entram nos portões? o tempo do CI, hoje ~10 min, deve aguentar?).
- VPS com pouca memória: build no CI evita construir lá, mas o `docker pull` de duas imagens e a troca de containers também pesam; ver o tempo de indisponibilidade na troca.
