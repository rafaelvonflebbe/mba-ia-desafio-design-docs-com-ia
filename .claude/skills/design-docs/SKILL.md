---
name: design-docs
description: Produz e valida o pacote de design docs do desafio (ledger de evidências, ADRs, RFC, FDD, PRD, tracker, README do processo) com toda afirmação rastreável a TRANSCRICAO.md ou ao código. Use quando o pedido envolver ledger, ADRs, RFC, FDD, PRD, tracker, critérios de aceite ou "checar o desafio" neste repositório.
---

# Design docs do desafio (webhooks de pedidos)

Você é a ferramenta de produção. O humano é o maestro: ele revisa cada etapa antes da próxima.
Faça **uma etapa por vez**, no máximo que foi pedido. Nunca gere o pacote inteiro de uma vez.

## Regras que nunca se quebram

1. O entregável é só documento. Nunca altere `src/`, `prisma/`, `tests/`, configurações ou `TRANSCRICAO.md`.
2. Nada entra em documento sem uma linha no ledger. Sem origem verificada, não se escreve.
3. `Localização` é copiada do ledger, nunca escrita de memória.
4. Arquivo que a feature vai criar é citado com `(novo)` na mesma linha.
5. Cada documento tem sua altura. Conteúdo repetido entre documentos está no lugar errado:
   PRD = por que e o quê · RFC = o que propomos e por quê (2 a 4 páginas) · ADR = por que decidimos assim · FDD = como construir.
6. O desenho que o desafio pede de você (códigos `WEBHOOK_*`, payloads, tabelas) pode ser criado. Número, prazo ou comportamento que a reunião definiu vem do ledger. O que for escolha sua, o texto diz que é escolha.
7. Ao fim de cada ciclo: rode `node .claude/skills/design-docs/check.mjs`, corrija os `✘` e some uma linha em `.claude/processo/iteracoes.md`:
   `- [documento] ciclo N — o que a IA errou → o que mudou no prompt → resultado`
8. PRD, RFC e FDD seguem o formato dos prompts do curso, com no mínimo as seções obrigatórias do enunciado como títulos (o `check.mjs` procura por elas). Nenhum plugin do professor gera esses três documentos.
9. Evidência do processo (ledger, iterações, rastro) fica em `.claude/processo/`, versionada. Rascunho e relatório de análise ficam em `.tmp/`, fora do git. Em `docs/` entra só o que o desafio pede: `PRD.md`, `RFC.md`, `FDD.md`, `TRACKER.md` e `adrs/`. Plugin que grava em `docs/` por padrão roda com a saída apontada para `.tmp/`.
10. Fala imprecisa não vira garantia. Se a reunião disse algo com condição, limite ou ambiguidade, o documento repete com a mesma condição, limite ou ambiguidade e aponta o que fica para o FDD definir.
11. Afirmação de participante que não se verifica no projeto (experiência anterior, estimativa, "padrão de mercado") aparece atribuída a quem disse, nunca como fato medido.

## Plugins do professor (`devfullcycle/claude-mkt-place`) neste desafio

| Plugin | Usa? | Onde |
|---|---|---|
| `project-analizer` | Sim, como insumo | Opcional, antes da etapa 2: `/generate-architectural-report --output-folder=.tmp/analise`. Os relatórios ficam em `.tmp/analise/`; só entra no ledger o que o `check.mjs` consegue verificar. |
| `adrs-management` | Só o formato | As 7 seções do MADR dele (etapa 3). `/adr-map` e `/adr-identify` procuram decisões já embutidas no código existente, não as decididas na reunião, e gravam subpastas em `docs/adrs/`. |
| `diagrams-generator` | Opcional | `/mermaid-generate docs/FDD.md` depois do FDD. O desafio não exige. |
| `development-guidelines` | Não | Guideline de linguagem não faz parte do entregável. |

## Etapas (ordem)

### 1. Ledger da transcrição → `.claude/processo/ledger.md`, seção `## Transcrição`

```
Leia TRANSCRICAO.md inteira, turno por turno. Para CADA turno, extraia 0 ou mais itens nesta tabela markdown:

| ID | Tipo | Conteúdo | Localização | Citação |

Regras:
- Um item por linha. Conteúdo em 1 linha, com os números exatos que foram ditos.
- Localização: copie literalmente o `[hh:mm] Nome` do início do turno.
- Citação: trecho literal de 15 a 25 palavras copiado do turno que prova o item. Não parafraseie.
- Tipo, na ordem de prioridade:
  DECISAO (fechada na reunião, com quem fechou)
  ALTERNATIVA (colocada na mesa e descartada; registre no Conteúdo o trade-off que levou ao descarte)
  QUESTAO_ABERTA (levantada e não decidida)
  DESCARTADO (ideia explicitamente rejeitada)
  ADIADO (empurrado para fase futura)
  REQUISITO (funcional ou não funcional)
  RESTRICAO (limitação imposta pelo negócio, segurança ou pelo sistema atual)
  CONTEXTO (fato de negócio ou do sistema atual que motiva a feature)
  GANCHO_CODIGO (menção a arquivo, classe, tabela ou comportamento do sistema atual)
  SECUNDARIO (detalhe técnico menor)
- O que NÃO entra também é registrado: procure ativamente DESCARTADO, ADIADO e ALTERNATIVA.
- Não infira nada que não foi dito. Na dúvida, não inclua.
IDs: T-001, T-002…

Depois rode node .claude/skills/design-docs/check.mjs. Para cada linha com ✘, procure o turno certo; se não achar, apague a linha.
```

Revisão humana: abra a transcrição em 10 timestamps aleatórios do ledger e confira se a citação está lá.

### 2. Ledger do código → `.claude/processo/ledger.md`, seção `## Código`

```
Leia src/ e prisma/schema.prisma. Liste o que a feature de webhooks precisa tocar ou reusar:

| ID | Tipo | Conteúdo | Arquivo | Símbolo |

Tipos: GANCHO_CODIGO (onde o evento nasce, ex.: mudança de status), PADRAO_EXISTENTE (erros, logger,
resposta HTTP, transação, validação), RESTRICAO (o que o código atual impõe).
Símbolo = nome real copiado do arquivo (método, classe, função, model). Só inclua o que você leu no arquivo.
IDs: C-001, C-002…
```

### 3. ADRs → `docs/adrs/ADR-NNN-titulo-kebab.md` (5 a 8)

- Uma `DECISAO` por ADR. Cubra pelo menos 5 das 6 principais: outbox no MySQL, retry com backoff e DLQ, HMAC-SHA256 com secret por endpoint, at-least-once com X-Event-Id, worker separado em polling, reuso dos padrões existentes.
- Formato: a variante do MADR usada no curso (plugin `adrs-management`). Cabeçalho com `**Status:**`, `**Data:**` e, quando fizer sentido, `**ADRs relacionados:**`. Depois estas seções:
  - Contexto: o problema e o que foi dito na reunião (linhas `T-`).
  - Fatores motivadores: 4 a 6 bullets, uma frase cada.
  - Alternativas consideradas: a opção escolhida e as linhas `ALTERNATIVA` do ledger, cada uma com o motivo do descarte.
  - Decisão: a opção escolhida e por quê.
  - Prós e contras das opções: 3 a 4 bullets por opção.
  - Consequências: positivas e negativas, com o trade-off explícito.
  - Referências: até 5 caminhos reais (linhas `C-`), sem trechos de código.
- Numeração real (`ADR-001`…), nunca o placeholder `ADR-XXX` que o plugin gera. O ADR fica na decisão; detalhe de como construir vai no FDD.
- Pelo menos um ADR referencia arquivo real do código (linhas `C-`).
- Revisão humana: cada consequência negativa é específica dessa decisão ou serviria para qualquer ADR?

### 4. RFC → `docs/RFC.md` (2 a 4 páginas)

- Metadados com revisores = os participantes da reunião. Alternativas = ≥ 2 linhas `ALTERNATIVA` com o trade-off. Questões em aberto = ≥ 2 linhas `QUESTAO_ABERTA` / `ADIADO`. Links para ≥ 2 ADRs.
- Nada de detalhe de implementação: isso é FDD.

### 5. FDD → `docs/FDD.md`

- Fluxos: criação do evento na outbox, worker, retry, DLQ.
- Contratos: ≥ 4 endpoints no formato `MÉTODO /caminho`, com request, response e status.
- Matriz de erros com códigos `WEBHOOK_*`. Resiliência (timeouts, retries, backoff, fallback). Observabilidade com métricas, logs e tracing.
- `## Integração com o sistema existente`: ≥ 4 arquivos reais (linhas `C-`), dizendo **como** cada um é integrado (ex.: como `changeStatus` é estendido, qual classe de erro é reusada).
- Revisão humana: um dev que nunca viu a reunião consegue começar a codar só com este documento?

### 6. PRD → `docs/PRD.md` (por último entre os grandes)

- Requisitos funcionais com IDs `PRD-FR-01…` (≥ 8). ≥ 1 objetivo com métrica e meta numérica.
- Fora de escopo: ≥ 2 itens vindos de linhas `DESCARTADO` / `ADIADO`.
- Riscos com probabilidade, impacto e mitigação. Nada de detalhe técnico do FDD.

### 7. Tracker → `docs/TRACKER.md`

```
| ID | Documento | Tipo | Conteúdo (resumo) | Fonte | Localização |
```

- Parta de `.claude/processo/rastro.md`: ele lista as linhas do ledger usadas em cada documento.
- `ID` é o mesmo que aparece no documento (`PRD-FR-01`, `RFC-ALT-01`, `ADR-002`…). `Fonte` = `TRANSCRICAO` ou `CODIGO`. `Localização` copiada do ledger.
- ≥ 80% dos itens dos documentos têm linha. ≥ 70% das linhas são `TRANSCRICAO` com timestamp válido. ≥ 5 linhas `CODIGO` com caminho real.
- Linha sem `Localização` no ledger = item inventado. Remova do documento ou ache a origem.

### 8. README do processo → `README.md` (substitui o enunciado)

- Seções: Sobre o desafio, Ferramentas de IA utilizadas, Workflow adotado, Prompts customizados (≥ 2 em blocos de código), Iterações e ajustes (a partir de `.claude/processo/iteracoes.md`), Como navegar a entrega.
- Descreva o que de fato aconteceu, incluindo o uso deste skill.
- Mantenha um link para o enunciado original: o repositório base ou a versão antiga do `README.md` no histórico do fork.
- Cada iteração entra com o erro, a correção e o resultado, como está no log.

### 9. Revisão final

Rode `node .claude/skills/design-docs/check.mjs` até zerar os `✘`, leia os `!` e os `[heurística]` um por um.
