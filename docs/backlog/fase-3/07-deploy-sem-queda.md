# 07 — Deploy sem queda

**Estado:** a planejar · **Branch:** `chore/f3-07-deploy-sem-queda` · **Depende de:** 05 (com a queda medida na tarefa 5 dela) · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), que não pede isto · **Tela:** nenhuma

Registrada em 2026-12-14, a pedido do usuário, a partir de uma pergunta sobre a queda no deploy.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

## História

Como dono do app, quero publicar uma versão sem o app sair do ar, para que quem está usando não veja erro.

## Direção

- **Hoje** ([05](05-pipeline-de-imagens.md)): o Deploy recria `api` e `web` e força a recriação do `caddy`, e o app fica fora por alguns segundos. A duração ainda não foi medida.
- **Não fazer agora** (2026-12-14): primeiro medir a queda. Se ela incomodar, tentar o meio-termo antes do blue-green.

| Opção | O que é | Troca |
|---|---|---|
| Meio-termo (tentar primeiro) | Uma cópia só. O `caddy` deixa de ser recriado e segura os pedidos enquanto a API reinicia (`lb_try_duration`) | Simples. Quem usa vê lentidão em vez de erro, mas uma versão que não sobe continua derrubando o app |
| Blue-green | Duas cópias de `api` e `web`. A nova sobe ao lado, e o `caddy` só passa a ela quando está saudável | Sem queda e sem versão quebrada no ar. Mais memória, script maior e migrações compatíveis com as duas versões |

O banco e o login continuam com uma cópia só.

## A ver no planejamento

- Quanto o app fica fora hoje, pela medição da 05. Vale a pena fazer?
- `lb_try_duration` cobre o tempo em que o contêiner nem existe na rede do Docker? Testar.
- O compose não percebe mudança no `Caddyfile`, por isso o script recria o `caddy` sempre. Como recarregar a configuração sem recriar, sabendo que o `checkout` troca o arquivo montado?
- Atualizar a imagem do `caddy`, do banco ou do login ainda derruba: aceitar?
- No blue-green: onde o script guarda a cor ativa, e como ela sobrevive a um `dc up` manual e ao reinício da VPS?
- No blue-green: a versão antiga atende com o banco já migrado, então apagar ou renomear coluna passa a pedir dois deploys. Registrar em ADR.
- No blue-green: a memória da VPS aguenta duas APIs e dois fronts durante a troca?
- Front antigo aberto no navegador falando com a API nova.
- O script da VPS é instalado à mão: a mudança pede reinstalá-lo.
