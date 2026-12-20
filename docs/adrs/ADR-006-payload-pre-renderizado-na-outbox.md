# ADR-006: Payload pré-renderizado na outbox

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-001](./ADR-001-outbox-transacional-no-mysql.md), [ADR-004](./ADR-004-retry-com-backoff-e-dlq.md)

## Contexto

No padrão outbox (ADR-001), o evento é gravado na outbox no momento da mudança de status e enviado depois, pelo worker. A reunião levantou a dúvida sobre o que a outbox guarda, se o payload já montado ou só a referência ao pedido para montar na hora do envio, e a fechou no final, a favor do payload montado.

O evento é um JSON com identificador, tipo, timestamp, os status de origem e destino e os campos básicos do pedido. Ele não leva os items, para não inflar.

## Fatores motivadores

- O evento tem que refletir o estado do pedido no momento em que o status mudou.
- O payload já foi definido como enxuto, sem os items do pedido.

## Alternativas consideradas

1. **Guardar só o `order_id` e renderizar o payload na hora do envio.**
2. **Guardar o payload renderizado no momento da inserção** (escolhida).

## Decisão

A outbox guarda o payload já renderizado, no momento da inserção. É um snapshot: se o pedido mudar depois, o evento continua refletindo o estado de quando o status mudou.

O identificador do evento é um UUID, gerado quando o evento entra na outbox, e o id da outbox segue o padrão do projeto, que é UUID.

## Prós e contras das opções

### Renderizar na hora do envio

- Bom: a linha da outbox fica menor, porque guarda só a referência.
- Ruim: se o pedido mudar entre a inserção e o envio, o evento deixa de refletir o momento da mudança de status.

### Snapshot na inserção

- Bom: o evento é fiel ao momento da mudança de status, aconteça o que acontecer com o pedido depois.
- Bom: o worker não precisa reler o pedido para montar o envio.
- Ruim: correções posteriores do pedido não aparecem no evento.
- Ruim: cada linha da outbox carrega o payload e fica maior.

## Consequências

**Positivas**

- O evento é imutável: o que o cliente recebe é o estado do pedido no momento da mudança.
- O envio não depende de consultar o pedido.

**Negativas**

- O payload ocupa espaço na outbox e na DLQ.
- O evento pode ficar desatualizado em relação ao pedido; para detalhes atuais, o cliente consulta o pedido.

**Trade-off:** aceita-se gastar mais espaço por linha e conviver com um evento que não muda em troca de um evento fiel ao momento da mudança de status.

## Referências

- `src/modules/orders/order.service.ts`: dados disponíveis na transação da mudança de status, usados para montar o payload.
- `prisma/schema.prisma`: modelo `Order`, origem dos campos básicos do pedido.
- `src/modules/orders/order.routes.ts`: consulta de pedido que o cliente usa para obter detalhes.
