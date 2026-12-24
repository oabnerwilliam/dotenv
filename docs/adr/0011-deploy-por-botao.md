# ADR 0011 — Deploy por botão, com chave restrita e script do `root`

**Estado:** aceita (fase 3, história 05) · **Data:** 2026-12-14 · **Spec:** [infra em VPS](../superpowers/specs/2026-12-01-infra-vps-design.md)

## Contexto

O primeiro deploy construiu as imagens na própria VPS e atualizava por uma sequência de comandos à mão. Voltar de versão dependia da memória, e a construção do front é o que mais pede memória no servidor. O repositório e os logs do Actions são públicos; o domínio entra na imagem do front durante o build ([ADR 0010](0010-imagens-de-producao.md)).

## Decisões

1. **Dois workflows só pelo botão.** O Build envia ao GHCR as três imagens do último commit da `main`, etiquetadas com o commit, se o código dele passou no CI (o da `main` ou o do PR: [ADR 0018](0018-build-aproveita-o-ci-do-pr.md)). O Deploy publica uma versão com imagens, ou volta para ela. Merge não envia nem publica nada.
2. **Chave SSH que só pede uma publicação.** O usuário `publicador` tem a chave restrita (`restrict,command=…`) e, no `sudo`, um único comando sem argumentos. O commit e o token vão pela entrada padrão.
3. **O script fica no `root`, fora do repositório.** É instalado à mão: um merge não muda o que roda com privilégio.
4. **A VPS não guarda credencial do GHCR.** Usa o `GITHUB_TOKEN` da própria execução, que expira com ela, num diretório temporário.
5. **Pacotes criados à mão, privados.** A documentação do GitHub se contradiz sobre a visibilidade de um pacote criado por workflow em repositório público, e pacote público não volta a ser privado. O Build confere, antes de enviar, que cada um existe e não abre sem login.
6. **Nada que identifique a produção sai nos logs.** O resumo e o registro do `build-push-action`, que mostrariam os argumentos do build, ficam desligados; a saída da migração fica num arquivo na VPS.

## Alternativas descartadas

- A VPS buscar sozinha as versões novas: nenhuma chave no GitHub, mas há espera, e uma falha só aparece olhando o servidor.
- Chave SSH comum com `sudo` liberado: se vazar, entrega o servidor.
- Executor do GitHub instalado na VPS: arriscado em repositório público.
- Enviar imagens ou publicar a cada merge: o usuário quer decidir quando.
- Voltar sozinho para a versão anterior quando a nova não fica saudável: esconderia a falha, e não desfaz a migração.

## Consequências

- **Quem controla a `main` controla o servidor**, porque o compose, o `Caddyfile` e as imagens vêm dela.
- Voltar a imagem não desfaz migração. A versão antiga sobe contra o banco já migrado.
- Mudar o script de deploy exige reinstalá-lo na VPS.
- A troca derruba o app por alguns segundos.
- Há um passo manual por pacote antes do primeiro Build.
