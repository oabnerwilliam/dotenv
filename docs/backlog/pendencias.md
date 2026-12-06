# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

Na revisão de 2026-12-01, as anteriores viraram as histórias 18 a 21.

| Origem | Pendência | Onde |
|---|---|---|
| História 03 da fase 2, 2026-12-04 | Teste de integração que force a corrida entre escolher a conexão no projeto e removê-la (a FK decide; hoje só o caminho feliz e a checagem prévia são testados). | `apps/api/test/project-connections.int-spec.ts`, na próxima história que mexer nas conexões |
| História 06 da fase 2, 2026-12-06 | Avisar quando o token da conexão de código tem permissão de escrita (spec §11). O GitHub só informa os escopos dos tokens clássicos (`x-oauth-scopes`); os de escopo fino não dizem. | História de leitura de deploys (07), que já chama a plataforma |
| História 06 da fase 2, 2026-12-06 | Rota e tela para listar os ambientes (`environments`) de um repositório: o método `listEnvironments` do adaptador já existe e é testado, falta a rota e o uso. | História de importação |
| História 06 da fase 2, 2026-12-06 | O seletor "Escolher da conexão" lista até 500 repositórios sem busca; o cache da lista é por instância da API (mais de uma instância repete a chamada, no máximo a cada minuto). | Se uma equipe passar de ~100 repositórios, ou ao escalar a API |
| História 06 da fase 2, 2026-12-06 | Deduplicar chamadas simultâneas à lista de repositórios e guardar a falha por alguns segundos (um token inválido hoje bate na plataforma a cada abertura do painel). | Ao escalar, ou na história de leitura de deploys |
| História 06 da fase 2, 2026-12-06 | Testar com teclado para onde vai o foco depois de escolher no seletor "Escolher da conexão". | Próxima mexida no modal de serviço |
| História 05 da fase 2, 2026-12-06 | Dois admins com a tela aberta: se o admin B gera o token e o A (tela antiga, sem token) clica em "Gerar token", o token do B é trocado sem o aviso do modal. Corrigir pedindo à API que recuse gerar quando já existe token (ou refazer a consulta antes). | Próxima história que mexer no painel Aviso do pipeline |
| História 05 da fase 2, 2026-12-06 | Sem `PUBLIC_API_URL`, o endereço dos trechos vem do cabeçalho `Host` (errado atrás de proxy). Tornar a variável obrigatória em produção e documentá-la no README de publicação. | História 12 (publicação) |
| História 05 da fase 2, 2026-12-06 | Um token de ingestão vazado, com 500 chamadas, apaga o histórico legítimo de avisos do projeto (a poda mantém só os 500 mais recentes). Considerar limite de requisições por token e retenção por tempo. | História que aplicar os avisos ao ambiente (regras e sync) |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| Decisão do usuário, 2026-12-04 | Dar regras aos tipos de ambiente (interno, externo, base), hoje só rótulos. Candidata natural: avisar quando um ambiente **base** tem serviço fora da branch principal (a fase 2 já sabe a branch base de cada serviço). Só vira história quando o usuário decidir quais regras quer. | Spec da fase 1, §6 ("Tipo do ambiente") |

## Descartadas das revisões antigas (PRs #3 a #11)

Para consulta; reabrir se incomodar.

| Origem | Sugestão | Motivo |
|---|---|---|
| #5 | `EnvName` poucos pixels mais alto que nas telas | cosmético |
| #5 | Corpo do modal pequeno em tela muito baixa; duplo clique abre e fecha a camada | caso raro |
| #5 | CSS de produção com classes usadas só na vitrine | sem efeito para quem usa |
| #9 | Novas tentativas atrasam a faixa de erro em alguns segundos | comportamento intencional |
| #10 | Corrida ao arquivar leva a "não encontrado"; lista até 30 s desatualizada entre abas | caso raro, se corrige sozinho |
| #10 | "Voltar" do navegador muda a página por trás de "Novo projeto" | caso raro |
| #10 | Menu continua aberto depois de navegar em tela estreita | decisão D3 da história 05 |
| #11 | Enter duas vezes no botão principal fecha o modal | caso raro |
| #11 | Pessoa removida vê o board em cache até a próxima chamada | a API recusa as ações; o board da 07 atualiza a cada 30 s |
