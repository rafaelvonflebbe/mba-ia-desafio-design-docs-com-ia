# ADR-007: Reuso dos padrões existentes do projeto

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-002](./ADR-002-worker-separado-em-polling.md), [ADR-004](./ADR-004-retry-com-backoff-e-dlq.md), [ADR-005](./ADR-005-hmac-sha256-com-secret-por-endpoint.md)

## Contexto

O projeto tem um padrão consolidado. Cada domínio é um módulo em `src/modules` com controller, service, repository, routes e schemas. Os erros seguem uma classe base, `AppError`, com classes específicas e códigos como `INSUFFICIENT_STOCK`. O logger é o Pino. O middleware de erro centralizado já trata `AppError`, Zod e Prisma.

A feature de webhooks vai tocar esses mesmos pontos. A reunião decidiu como ela se encaixa nesse padrão.

## Fatores motivadores

- O middleware de erro centralizado já trata `AppError`, Zod e Prisma, então pega os erros das rotas do webhook sem mudança.
- O logger Pino já está no projeto inteiro.
- Os erros das rotas do webhook precisam de código reconhecível, no padrão do projeto.
- O endpoint de replay da DLQ precisa de restrição por papel.

## Alternativas consideradas

1. **Estrutura própria para o módulo de webhooks**, com logger e classes de erro próprias. É uma alternativa plausível, não levantada na reunião.
2. **Reusar os padrões do projeto** (escolhida).

## Decisão

Reuso máximo do que já existe. O webhook é um módulo igual aos outros, em `src/modules/webhooks` (pasta nova), com o worker tendo um entry-point separado e a lógica de processamento dentro do módulo.

Os erros das rotas do webhook seguem a classe base e as classes existentes, com códigos no padrão do projeto e prefixo `WEBHOOK_` para todo o módulo. O logger continua sendo o Pino. O middleware de erro centralizado não muda.

Isso vale para os erros respondidos pela API. A falha de entrega acontece no worker, fora do middleware de erro, e segue a política de retry do ADR-004.

A restrição do replay ao papel de admin reutiliza o `requireRole` que já existe.

## Prós e contras das opções

### Estrutura própria

- Bom: liberdade para escolher ferramentas específicas.
- Ruim: passa a haver duas formas de tratar erro e log no mesmo projeto.
- Ruim: o middleware de erro centralizado não trataria os erros novos de graça.

### Reuso dos padrões

- Bom: os erros das rotas do webhook saem no mesmo formato de resposta, sem mexer no middleware.
- Bom: logs e validação no mesmo padrão do resto da API.
- Ruim: os limites dos padrões atuais aparecem. `NotFoundError` tem código fixo, então um código `WEBHOOK_NOT_FOUND` não sai do reuso direto.
- Ruim: o logger não mascara a secret do webhook hoje.

## Consequências

**Positivas**

- O módulo de webhooks lê como qualquer outro módulo do projeto.
- Erros e logs saem no formato que o restante da API já usa.

**Negativas**

- Dois pontos do padrão existente não cobrem a feature: `NotFoundError` tem código fixo, e o logger não mascara a secret do webhook. Como resolver cada um é escolha de implementação, a detalhar no FDD. Este ADR registra só o fato.
- O worker é outro processo, então cria a própria instância do Prisma Client em vez de dividir a da API.

**Trade-off:** aceita-se ter de resolver esses dois pontos dentro do padrão em troca de manter uma forma só de tratar erro e log no projeto.

## Referências

- `src/shared/errors/app-error.ts`: classe base dos erros da aplicação.
- `src/shared/errors/http-errors.ts`: classes de erro existentes e seus códigos.
- `src/middlewares/error.middleware.ts`: middleware de erro centralizado.
- `src/shared/logger/index.ts`: logger Pino e a lista de campos mascarados.
- `src/middlewares/auth.middleware.ts`: `requireRole`, reutilizado para restringir o replay a admin.
