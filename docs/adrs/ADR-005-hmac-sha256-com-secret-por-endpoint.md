# ADR-005: HMAC-SHA256 com secret por endpoint

- **Status:** Aceito
- **Data:** 2026-12-12
- **ADRs relacionados:** [ADR-003](./ADR-003-entrega-at-least-once-com-x-event-id.md), [ADR-007](./ADR-007-reuso-dos-padroes-existentes.md)

## Contexto

Os webhooks levam dados de pedidos para um endpoint fora da infraestrutura da plataforma. O cliente precisa ter como verificar que o envio partiu da plataforma e que ninguém adulterou o payload no caminho.

A reunião também levou um caso relatado por Diego: um cliente já teve secret vazada em log de aplicação. Por isso a secret precisa poder ser trocada.

## Fatores motivadores

- O cliente precisa autenticar a origem e a integridade de cada envio.
- O algoritmo tem que ter biblioteca disponível para qualquer cliente sério.
- O vazamento de uma secret não pode expor os demais endpoints.
- A secret tem que ser rotacionável sem quebrar a integração do cliente.

## Alternativas consideradas

1. **Uma secret global da plataforma, compartilhada por todos os endpoints.**
2. **HMAC-SHA256 com uma secret por endpoint, com rotação** (escolhida).

## Decisão

O payload de cada envio é assinado com HMAC-SHA256 sobre o corpo do request. A secret é compartilhada entre a plataforma e o cliente, e a assinatura vai no header `X-Signature`. O cliente verifica do lado dele.

Cada endpoint de webhook tem uma secret própria, gerada pela plataforma na criação do cadastro. Não existe secret global.

A secret é rotacionável: o cliente pede uma nova secret pela API, e a antiga continua válida por 24 horas em paralelo, para dar tempo de migrar os sistemas dele.

A reunião não definiu com qual secret a plataforma assina durante essas 24 horas, nem como o cliente sabe qual verificar. Fica como ponto a definir no FDD.

## Prós e contras das opções

### Secret global

- Bom: é um segredo só para gerar e guardar.
- Ruim: se vazar uma, vaza tudo.

### Secret por endpoint com rotação

- Bom: o vazamento fica contido em um endpoint.
- Bom: é o algoritmo que Sofia aponta como padrão de mercado, com biblioteca disponível.
- Bom: as 24 horas de sobreposição dão tempo para o cliente migrar, desde que ele aceite as duas secrets nesse período.
- Ruim: há mais segredos para guardar e rotacionar.
- Ruim: o cliente precisa implementar a verificação. Aceitar duas secrets durante a sobreposição é a leitura natural, mas não foi dito na reunião.

## Consequências

**Positivas**

- O cliente consegue autenticar a origem e a integridade de cada evento.
- Um vazamento não compromete os demais endpoints.
- Uma secret exposta pode ser trocada sem interromper a integração, desde que o cliente aceite as duas secrets e migre dentro das 24 horas.

**Negativas**

- A plataforma passa a guardar segredos de clientes, e eles não podem aparecer em log.
- O cliente passa a ter o trabalho de verificar a assinatura e de rotacionar.

**Trade-off:** aceita-se guardar e rotacionar uma secret por endpoint, e exigir do cliente a verificação, em troca de isolar vazamentos.

## Referências

- `src/shared/logger/index.ts`: campos que o logger mascara hoje; a secret do webhook não está nessa lista.
- `src/middlewares/validate.middleware.ts`: validação com Zod, usada para recusar URL que não seja https.
- `src/shared/errors/http-errors.ts`: classes de erro usadas para recusar o cadastro inválido.
