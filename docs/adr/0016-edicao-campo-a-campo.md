# ADR 0016 — Edição campo a campo no modal do ambiente

**Estado:** proposta (história 30 da fase 2) · **Data:** 2026-12-23 · **Ajusta:** [ADR 0006](0006-edicao-de-ambiente-com-versao.md)

## Contexto
O ADR 0006 supõe um formulário: ele guarda a `version` da abertura e envia o ambiente inteiro. Na história 30, cada campo é editado e salvo sozinho, direto no modal. A `version` sobe a cada deploy e a cada leitura do gerenciador, então comparar a versão da abertura do campo recusaria salvamentos sem disputa nenhuma.

## Decisão
- A API não muda: a tela envia o ambiente inteiro ao `PATCH …/details`, com um só campo trocado, e a API continua recusando versão velha com 409.
- O corpo é montado **na hora do envio**, com o ambiente mais novo do board e a `version` dele.
- A disputa é conferida **no campo**: a tela guarda o valor que a pessoa viu ao abrir. Se o atual é outro, não envia e pergunta: "Salvar o meu" ou "Manter o atual".
- Um 409 (o board estava atrasado) faz a tela recarregar e, se o campo continua como a pessoa viu, reenviar uma vez.
- Os envios de um mesmo ambiente são feitos em fila, para o segundo campo levar o que o primeiro gravou.

## Alternativas
- **Rota que recebe só o campo (`PATCH` parcial):** dispensaria a montagem do corpo, mas exige contrato e regras novas na API para o mesmo resultado na tela.
- **Manter a `version` da abertura do campo:** simples, mas acusaria conflito a cada deploy que chegasse durante a digitação.

## Riscos e limites
- A conferência do campo é da tela. Entre ela e a gravação, a `version` cobre a janela: se algo mudar, vem o 409 e a conferência se repete.
- Cada campo salvo é um evento "Editado" no Histórico, em vez de um por formulário.
