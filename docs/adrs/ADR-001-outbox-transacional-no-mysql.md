# ADR-001: Outbox transacional no MySQL

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-002](./ADR-002-worker-separado-em-polling.md), [ADR-003](./ADR-003-entrega-at-least-once-com-x-event-id.md), [ADR-006](./ADR-006-payload-pre-renderizado-na-outbox.md)

## Contexto

Os clientes B2B da plataforma pediram para ser avisados quando o status dos pedidos muda. Hoje eles descobrem consultando a listagem de pedidos de tempos em tempos, o que deixa a integração lenta e cara. A feature de webhooks resolve isso notificando o cliente a cada mudança de status.

No sistema atual, a mudança de status já acontece dentro de uma transação: ela atualiza o pedido, grava o histórico e movimenta o estoque. O requisito levantado na reunião é que o status nunca mude sem que o evento correspondente seja registrado.

A decisão foi tomada na reunião técnica da feature e fechada pela tech lead.

## Fatores motivadores

- A mudança de status e o registro do evento têm que acontecer juntos, ou os dois ou nenhum.
- Um cliente lento ou fora do ar não pode travar a mudança de status.
- O time é pequeno e não quer operar infraestrutura nova.
- O sistema já roda sobre MySQL, e é nele que a transação da mudança de status executa.

## Alternativas consideradas

1. **Envio síncrono do webhook dentro da transação de mudança de status.**
2. **Publicação em fila externa (Redis Streams ou Redis Cluster).**
3. **Outbox transacional no MySQL** (escolhida).

## Decisão

Adotar o padrão outbox no MySQL. Dentro da mesma transação SQL que atualiza o pedido e grava o histórico, o sistema insere também uma linha na tabela `webhook_outbox` com o evento. Um worker separado lê essa tabela e dispara as chamadas HTTP para os clientes.

Se a transação principal commitou, o evento foi registrado; se ela deu rollback, o evento some junto. A inserção na outbox é feita dentro do método de mudança de status do serviço de pedidos e, se falhar, a transação inteira sofre rollback.

Essa atomicidade vale para os eventos elegíveis: os que têm pelo menos um webhook do cliente interessado naquele status. A reunião decidiu que, quando nenhum webhook do cliente quer o status, nada é inserido na outbox. Nesse caso a mudança de status acontece sem evento, por decisão, e não por falha.

## Prós e contras das opções

### Envio síncrono dentro da transação

- Bom: não exige tabela nova nem processo adicional.
- Ruim: uma chamada HTTP no meio de uma transação que já é pesada faz um cliente lento travar a mudança de status de outros pedidos.
- Ruim: com o cliente fora do ar, não há o que fazer além de desfazer a mudança de status, o que não é aceitável.

### Publicação em fila externa (Redis)

- Bom: usa um mecanismo de fila dedicado.
- Ruim: exigiria subir mais infraestrutura.
- Ruim: para um time pequeno, é overengineering.

### Outbox transacional no MySQL

- Bom: dá atomicidade entre a mudança de status e o registro dos eventos elegíveis.
- Bom: roda na infraestrutura que já existe.
- Ruim: a entrega deixa de ser imediata e passa a depender de um worker.
- Ruim: cria uma tabela que cresce com o uso.

## Consequências

**Positivas**

- Para os eventos elegíveis, mudança de status e registro do evento são atômicos: ou os dois acontecem, ou nenhum.
- Nenhuma infraestrutura nova para subir e operar.
- O cliente fica fora da transação: a resposta dele, boa ou ruim, não afeta a mudança de status.

**Negativas**

- A entrega passa a ter a latência do worker, e não a da própria transação.
- A tabela de outbox cresce, e a política de arquivamento das linhas entregues (cerca de 30 dias) ficou fora desta entrega.
- O projeto passa a ter um segundo processo para rodar e acompanhar (ver ADR-002).
- A garantia não cobre status que nenhum webhook do cliente escuta: nesses casos, por decisão da reunião, nada entra na outbox.

**Trade-off:** aceita-se uma entrega não imediata e uma tabela a mais em troca da garantia de que nenhuma mudança de status com webhook interessado acontece sem que o evento seja registrado.

## Referências

- `src/modules/orders/order.service.ts`: método `changeStatus`, onde a transação da mudança de status executa.
- `src/modules/orders/order.status.ts`: transições de status válidas.
- `prisma/schema.prisma`: modelos `Order` e `OrderStatusHistory`.
- `docker-compose.yml`: MySQL 8.0 usado pela aplicação.
