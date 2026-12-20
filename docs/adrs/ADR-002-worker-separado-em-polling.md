# ADR-002: Worker separado lendo a outbox por polling

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-001](./ADR-001-outbox-transacional-no-mysql.md), [ADR-003](./ADR-003-entrega-at-least-once-com-x-event-id.md), [ADR-004](./ADR-004-retry-com-backoff-e-dlq.md), [ADR-007](./ADR-007-reuso-dos-padroes-existentes.md)

## Contexto

Com o outbox (ADR-001), o evento é gravado no banco dentro da transação da mudança de status. Alguém precisa ler essa tabela e fazer a chamada HTTP para o cliente. A reunião decidiu como esse componente existe e como ele lê a outbox.

O requisito de latência vem dos clientes: para eles, qualquer coisa abaixo de 10 segundos já é tempo real.

## Fatores motivadores

- O worker não pode morrer junto com a API quando a API reinicia.
- A latência tem que ficar abaixo de 10 segundos.
- O MySQL não tem listener nativo para avisar um processo externo de que uma linha nova entrou.
- O time quer usar o mesmo banco e a mesma stack, sem tecnologia nova.

## Alternativas consideradas

1. **Worker dentro da mesma instância da API.**
2. **Trigger do banco notificando o worker.**
3. **Worker em processo separado, lendo a outbox por polling** (escolhida).

## Decisão

O worker roda como processo separado, fora da instância da API, com um entry-point próprio (`src/worker.ts`, arquivo novo) e um script `npm run worker`.

Ele lê a outbox por polling em loop: a cada 2 segundos busca os eventos pendentes mais antigos, processa e marca. Para isso a tabela de outbox tem índice no campo de status e em `created_at`, e o worker lê só os pendentes, em batch pequeno.

O worker conecta no mesmo banco, com a mesma `DATABASE_URL`, mas em uma instância própria do Prisma Client, porque cada processo Node tem a sua.

Por enquanto há um único worker. A intenção registrada na reunião é que ele processe em ordem de criação, mantendo a ordem dos eventos de um mesmo pedido. Não há garantia de ordenação global. Essa ordem por pedido é uma intenção, não um resultado demonstrado: ela depende de como o worker processa cada lote e do que acontece quando uma entrega falha. Nenhum dos dois foi discutido (ver Consequências).

## Prós e contras das opções

### Worker dentro da API

- Bom: é um processo só para subir e acompanhar.
- Ruim: se a API reinicia, o worker se perde.

### Trigger do banco notificando o worker

- Bom: seria mais reativo que polling.
- Ruim: o MySQL não tem listener nativo, como o NOTIFY/LISTEN do Postgres.
- Ruim: a trigger só executa SQL e não notifica processo externo; avisar o worker exigiria um improviso.

### Worker separado em polling

- Bom: o polling acrescenta até 2 segundos de espera, e na avaliação do Diego isso atende o requisito de "abaixo de 10 segundos". O polling sozinho não comprova a latência total, que inclui fila, processamento e chamada HTTP.
- Bom: sobrevive a reinicializações da API.
- Bom: usa só o que já existe no projeto.
- Ruim: todo evento espera até um ciclo de polling para ser coletado, e a essa espera se somam a fila de eventos anteriores e a chamada HTTP.
- Ruim: a ordem por pedido é só uma intenção. Ela não está demonstrada nem sem retry, porque depende de como o worker processa cada lote.

## Consequências

**Positivas**

- No caminho sem falha, o polling acrescenta uma espera de até 2 segundos até o evento ser coletado.
- O ciclo de vida do worker é independente do da API.
- Nenhuma tecnologia nova: mesmo banco, mesma stack.

**Negativas**

- Os 2 segundos não são garantia de entrega em 2 segundos. Além da espera de até 2 segundos pela próxima leitura, entram a fila de eventos anteriores, o processamento e a chamada HTTP, que tem timeout de 10 segundos. Se o cliente falha, valem os intervalos de retry do ADR-004.
- A ordem por pedido é uma intenção da reunião, não uma garantia demonstrada. Com um único worker, o time espera que os eventos de um mesmo pedido cheguem em ordem, mas isso depende de como o worker processa cada lote. Isso não foi discutido e fica como ponto a validar no FDD.
- Com retry, o problema é concreto: o evento em retry espera o intervalo do backoff, e um evento posterior do mesmo pedido pode ser entregue antes dele. Esse caso também não foi discutido e fica como ponto a resolver no FDD.
- Não há garantia de ordenação global.
- Escalar para vários workers no futuro exige particionar por `order_id` ou usar lock pessimista; foi deixado como problema do futuro.
- Passa a existir um segundo processo para fazer deploy e acompanhar.

**Trade-off:** aceita-se a espera de até 2 segundos imposta pelo polling e a limitação de um único worker em troca de simplicidade: sem infraestrutura de fila e sem dependência do ciclo de vida da API.

## Referências

- `src/server.ts`: entry-point da API, com bootstrap e desligamento limpo, usado como molde do entry-point do worker.
- `src/config/database.ts`: criação do Prisma Client, que o worker reutiliza para criar a própria instância.
- `package.json`: scripts da aplicação, onde entra o script do worker.
