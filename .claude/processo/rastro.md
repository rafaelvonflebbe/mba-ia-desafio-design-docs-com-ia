# Rastro: linhas do ledger usadas em cada documento

Arquivo de trabalho. Alimenta o tracker (etapa 7): a `Localização` de cada linha do tracker é copiada da linha do ledger indicada aqui.

## docs/adrs/ADR-001-outbox-transacional-no-mysql.md

- Decisão: T-011, T-012, T-018, T-075, T-076, T-088, T-105
- Contexto: T-001, T-002, T-007, T-090
- Fatores motivadores: T-008, T-012, T-013, T-014
- Alternativas: síncrono T-008, T-009, T-010; fila externa T-013, T-014
- Consequências: T-017, T-019, T-023
- Código: C-001, C-002, C-004, C-005, C-012, C-022, C-024, C-030

## docs/adrs/ADR-002-worker-separado-em-polling.md

- Decisão: T-015, T-016, T-019, T-022, T-023, T-024, T-025, T-026, T-063, T-069
- Contexto: T-004, T-011
- Fatores motivadores: T-004, T-020, T-023, T-025
- Alternativas: dentro da API T-023; trigger T-020
- Consequências: T-019, T-022, T-027, T-028, T-029, T-035, T-091
- Código: C-047, C-064, C-067

## docs/adrs/ADR-003-entrega-at-least-once-com-x-event-id.md

- Decisão: T-053, T-054, T-055, T-060, T-105
- Contexto: T-053
- Fatores motivadores: T-055, T-057, T-058
- Alternativas: exactly-once T-057
- Consequências: T-056, T-059
- Código: C-052

## docs/adrs/ADR-004-retry-com-backoff-e-dlq.md

- Decisão: T-030, T-032, T-035, T-037, T-039, T-091, T-105
- Contexto: T-091
- Fatores motivadores: T-031, T-034, T-036, T-037
- Alternativas: retry indefinido T-031; 3 tentativas T-033; failed na própria outbox T-038
- Consequências: T-031, T-035, T-036, T-037, T-038, T-039, T-078, T-080
- Código: C-028, C-031, C-045

## docs/adrs/ADR-005-hmac-sha256-com-secret-por-endpoint.md

- Decisão: T-041, T-042, T-043, T-045, T-047, T-071, T-105
- Contexto: T-040, T-046
- Fatores motivadores: T-040, T-042, T-043, T-045, T-046
- Alternativas: secret global T-043
- Consequências: T-040, T-043, T-045, T-046, T-048
- Código: C-033, C-043, C-049

## docs/adrs/ADR-006-payload-pre-renderizado-na-outbox.md

- Decisão: T-054, T-102, T-103
- Contexto: T-092, T-093, T-104
- Fatores motivadores: T-093, T-103
- Alternativas: renderizar no envio T-104
- Consequências: T-037, T-093, T-103
- Código: C-007, C-018, C-022

## docs/adrs/ADR-007-reuso-dos-padroes-existentes.md

- Decisão: T-062, T-063, T-064, T-065, T-066, T-067, T-068, T-070, T-080, T-105
- Contexto: T-061, T-064, T-067, T-068
- Fatores motivadores: T-066, T-067, T-068, T-080
- Alternativas: estrutura própria T-067, T-070
- Consequências: T-011, T-023, T-068, T-069
- Código: C-032, C-033, C-034, C-035, C-038, C-039, C-040, C-045, C-048, C-049, C-064
