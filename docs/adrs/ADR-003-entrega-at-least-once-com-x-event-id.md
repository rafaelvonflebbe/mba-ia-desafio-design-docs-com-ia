# ADR-003: Entrega at-least-once com X-Event-Id

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-001](./ADR-001-outbox-transacional-no-mysql.md), [ADR-004](./ADR-004-retry-com-backoff-e-dlq.md), [ADR-005](./ADR-005-hmac-sha256-com-secret-por-endpoint.md)

## Contexto

O worker entrega os eventos por HTTP e repete a entrega quando o cliente falha (ADR-004). Sempre que há repetição, o cliente pode receber o mesmo evento mais de uma vez. A reunião precisou definir como a plataforma trata a entrega e como o cliente distingue uma repetição de um evento novo.

## Fatores motivadores

- O cliente precisa ter como reconhecer um evento que já recebeu.
- O mecanismo tem que ser simples de implementar nos dois lados.
- Na avaliação de Diego, é o padrão de mercado: Stripe e GitHub entregam assim.

## Alternativas consideradas

1. **Entrega exactly-once.**
2. **Entrega at-least-once com identificador de evento para deduplicação no cliente** (escolhida).

## Decisão

A reunião usou o termo at-least-once para a entrega. O comportamento decidido, descrito de forma concreta, é este:

- O sistema tenta entregar um número limitado de vezes (ADR-004).
- O sistema pode repetir uma entrega, então o cliente pode receber o mesmo evento mais de uma vez e precisa estar preparado para isso.
- Se todas as tentativas falham, o evento vai para a DLQ, e o cliente pode ter recebido zero vezes até um replay manual bem-sucedido.

Não há entrega assegurada: há tentativa limitada, com possibilidade de duplicata.

Cada envio leva um identificador único no header `X-Event-Id`: um UUID gerado quando o evento entra na outbox. Se o cliente recebeu o mesmo evento duas vezes, ele deduplica pelo `event_id` do lado dele.

## Prós e contras das opções

### Entrega exactly-once

- Bom: o cliente nunca receberia duplicata.
- Ruim: exigiria coordenação dos dois lados e fica muito mais complexa.

### At-least-once com X-Event-Id

- Bom: na avaliação de Diego, é o padrão de mercado (Stripe e GitHub entregam assim) e resolve 99% dos casos. Nenhuma das duas afirmações foi medida ou verificada no projeto.
- Ruim: joga a responsabilidade de deduplicar para o cliente.
- Ruim: o cliente precisa saber que deve deduplicar e implementar isso.
- Ruim: a entrega não é assegurada até o fim. Depois das tentativas, o evento depende de replay manual (ADR-004).

## Consequências

**Positivas**

- Implementação simples, sem coordenação entre os dois lados.
- O cliente tem um identificador estável para deduplicar.

**Negativas**

- A responsabilidade de deduplicar é do cliente.
- A plataforma precisa documentar isso com destaque no portal de desenvolvedor.
- O termo at-least-once descreve a possibilidade de duplicata, não uma entrega assegurada. Todas as tentativas podem falhar; nesse caso o evento fica na DLQ e o cliente pode ter recebido zero vezes até um replay bem-sucedido (ADR-004).

**Trade-off:** aceita-se que o cliente receba duplicatas e precise deduplicar, e que um evento não entregue nas tentativas dependa de replay manual, em troca de um mecanismo simples, avaliado na reunião como o padrão de mercado.

## Referências

- `package.json`: biblioteca `uuid` já usada no projeto, que serve para gerar o identificador do evento.
- `src/middlewares/request-logger.middleware.ts`: uso atual da biblioteca `uuid` para gerar identificadores.
