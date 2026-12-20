# ADR-004: Retry com backoff exponencial e DLQ

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-002](./ADR-002-worker-separado-em-polling.md), [ADR-003](./ADR-003-entrega-at-least-once-com-x-event-id.md)

## Contexto

Nem toda entrega funciona de primeira. A chamada HTTP do worker tem timeout de 10 segundos: cliente que não responde nesse prazo é tratado como falha e marcado para retry. A reunião definiu a política de retry: quantas tentativas, em que intervalos e o que acontece quando elas se esgotam.

## Fatores motivadores

- Um evento não pode ficar pendurado para sempre se o cliente sumiu.
- O cliente pode ficar fora do ar por horas. Diego relatou que já houve cliente com indisponibilidade de duas horas em manutenção planejada.
- A janela total de retentativa precisa ser aceitável para o negócio.
- A fila principal tem que continuar fácil de ler.

## Alternativas consideradas

**Quantas tentativas**

1. **Retry indefinido, com backoff.**
2. **3 tentativas, mais agressivo.**
3. **5 tentativas** (escolhida).

**Onde fica a falha permanente**

- **Marcar o evento como "failed" na própria outbox.**
- **DLQ em tabela separada** (escolhida).

## Decisão

O worker repete a entrega com backoff exponencial. A reunião fechou o número como "5 tentativas", com os intervalos de 1 minuto, 5 minutos, 30 minutos, 2 horas e 12 horas entre uma e outra. Somados, os cinco intervalos dão quase 15 horas entre a primeira falha e a última tentativa, sem contar o processamento e o tempo das chamadas.

A reunião não deixou claro o que conta como tentativa: são cinco chamadas no total, que usam só quatro desses intervalos, ou a primeira chamada mais cinco retentativas, que usam os cinco. A janela de quase 15 horas citada só fecha com os cinco intervalos, mas o número não foi fechado com clareza. Fica como ponto a definir no FDD.

Quando as tentativas se esgotam, o evento é considerado falha permanente e vai para a DLQ, guardada em uma tabela separada (`webhook_dead_letter`), com o payload, o motivo da falha e o timestamp.

O reprocessamento da DLQ é manual, por um endpoint admin que recoloca o evento na outbox como pendente.

## Prós e contras das opções

### Retry indefinido

- Bom: o cliente recebe, por mais tempo que fique fora.
- Ruim: o evento fica pendurado para sempre se o cliente sumiu.

### 3 tentativas

- Bom: mais agressivo, desiste mais rápido.
- Ruim: se o cliente ficou fora numa manhã, o sistema retentaria três vezes em 30 minutos e descartaria o evento.
- Ruim: segundo o relato de Diego, já houve cliente com duas horas de indisponibilidade.

### 5 tentativas com backoff 1m/5m/30m/2h/12h

- Bom: com os cinco intervalos, cobre quase 15 horas de indisponibilidade do cliente; com quatro, cerca de duas horas e meia.
- Bom: o evento não fica pendurado para sempre.
- Ruim: uma entrega pode levar até o fim dessa janela, mais o tempo de processamento e das chamadas.

### DLQ na própria outbox ou em tabela separada

- Na própria outbox: bom por não criar tabela nova; ruim porque a leitura da outbox principal fica menos limpa.
- Em tabela separada: bom porque a outbox principal continua limpa e a DLQ serve de evidência para debug e reprocessamento; ruim porque é uma tabela a mais.

## Consequências

**Positivas**

- Um cliente que fica fora do ar por algumas horas volta a receber o evento sem intervenção, desde que ainda exista uma tentativa depois de ele se recuperar.
- Evento sem entrega não fica pendurado para sempre: quando as tentativas se esgotam, ele sai do ciclo de retry.
- A DLQ separada mantém a outbox principal limpa e guarda a evidência de cada falha.
- Falha permanente pode ser reprocessada pelo endpoint de replay.

**Negativas**

- Uma entrega pode demorar até o fim da janela de retry: quase 15 horas se os cinco intervalos forem usados, mais o tempo de processamento e das chamadas.
- A janela útil depende da leitura do número de tentativas (ver Decisão).
- Cliente fora do ar por mais tempo só recebe o evento por reprocessamento manual.
- A operação precisa acompanhar a DLQ, e o replay exige papel de admin.
- O número exato de chamadas ainda depende de definição: cinco no total ou cinco retentativas após a primeira (ver Decisão).

**Trade-off:** aceita-se demorar até o fim da janela de retry para desistir em troca de não perder eventos de clientes com quedas curtas nem manter eventos órfãos para sempre.

## Referências

- `prisma/schema.prisma`: schema atual, onde entram as tabelas de outbox e de DLQ.
- `prisma/migrations/20260519182739_init/migration.sql`: migration inicial, referência para a criação das tabelas novas.
- `src/middlewares/auth.middleware.ts`: `requireRole`, reutilizado para restringir o replay a admin.
