# README como apresentação do projeto

**Data:** 2026-12-01 · **Tamanho:** mudança pequena, só documentação

## Intenção
Quem abre o repositório público deve entender em uma leitura curta o que o .env resolve, ver o app e saber o que já funciona. Hoje o README é um guia de instalação com um parágrafo de estado desatualizado (diz que o board é provisório).

## Abordagens
| Abordagem | Troca |
|---|---|
| **Vitrine enxuta (escolhida)** | Leitura rápida e poucas imagens para manter; a instalação muda de arquivo. |
| Tour completo | Mostra mais, mas fica longo e desatualiza a cada mudança visual. |
| Tudo no README | Nada muda de lugar, mas o arquivo fica comprido. |

## O que muda
**`README.md`**, nesta ordem:
1. Nome, o problema e a solução em poucas frases.
2. Imagem do board.
3. O que já funciona: login com Google e troca de conta; equipe, membros e convites; projetos; configurações (serviços, ambientes e regras); board com consistência de branches e detalhes do ambiente.
4. Em breve: editar ambiente; reservar e liberar; bloquear e desbloquear; histórico; publicação. Depois da fase 1, integrações com GitHub e Jira.
5. Imagem dos detalhes de um ambiente.
6. Tecnologias e arquitetura (a tabela de pastas atual).
7. Rodar localmente: pré-requisitos em uma linha, os comandos essenciais e o link para o guia completo.
8. Documentos e o aviso de dados fictícios.

**`docs/operacao/desenvolvimento.md`** (novo): recebe a seção "Como rodar no Windows" inteira (pré-requisitos, primeira execução, variáveis, scripts e avisos), com os links ajustados.

**`docs/imagens/`** (novo): `board.png` e `ambiente.png`.

## Regras
- Nada é descrito como pronto sem existir no app. Reservar, liberar, bloquear, editar ambiente e histórico aparecem só em "Em breve".
- Os quatro status podem ser citados como o modelo do produto, deixando claro que reservado e bloqueado ainda não podem ser acionados.
- Capturas do app rodando de verdade (não dos HTMLs de design), em desktop, com o tema padrão e só com dados fictícios (Acme, Atlas, Vega, Lyra, Hydra). Nenhum e-mail ou nome real visível.
- Texto em pt-BR, com texto alternativo nas imagens.
- Comandos, variáveis, scripts e links conferidos contra o código.

## Fora de escopo
Mudanças no app, no banco ou nos testes; versão em inglês; GIFs; selos; licença.

## A cargo de quem implementar
Como gerar as capturas (por exemplo, um script temporário sobre os apoios do e2e, que não entra no repositório), largura das imagens e redação final.
