// Autorreflexão do check.mjs: monta um repo de brinquedo que passa em tudo, depois quebra de propósito.
// Uso: node selftest.mjs
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const here = dirname(import.meta.filename);
const repo = resolve(here, '../../..');
const dir = mkdtempSync(join(tmpdir(), 'design-docs-'));
const w = (p, c) => (mkdirSync(dirname(join(dir, p)), { recursive: true }), writeFileSync(join(dir, p), c));
const r = (p) => readFileSync(join(dir, p), 'utf8');
const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
const run = () => spawnSync('node', [join(here, 'check.mjs'), dir], { encoding: 'utf8' });
const failed = (out, frag, prefix = '✘') => out.split('\n').some((l) => l.trim().startsWith(prefix) && l.includes(frag));
const expect = (label, res, ok) => {
  const good = ok ? res.status === 0 && res.stdout.includes('Tudo ok')
    : res.status === 1 && !res.stdout.includes('Tudo ok') && !res.stderr.includes('TypeError');
  console.log(`${good ? '✔' : '✘'} ${label}`);
  if (!good) { console.log(res.stdout, res.stderr); process.exitCode = 1; }
};

const CODIGO = ['src/app.ts', 'src/modules/orders/order.service.ts', 'src/shared/errors/http-errors.ts', 'src/shared/logger/index.ts', 'src/shared/http/response.ts'];
const h = (titles) => titles.map((t) => `## ${t}\n`).join('\n');
const json = '```json\n{}\n```';
const row = (id, doc, tipo, conteudo, fonte, loc) => `| ${id} | ${doc} | ${tipo} | ${conteudo} | ${fonte} | ${loc} |`;

try {
  w('TRANSCRICAO.md', readFileSync(join(repo, 'TRANSCRICAO.md')));
  for (const f of CODIGO) w(f, readFileSync(join(repo, f)));
  w('README.md', '# enunciado ☐');
  w('docs/PRD.md', '# x');
  w('.claude/skills/design-docs/SKILL.md', '# v1');
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base');
  expect('repo com docs vazios falha sem quebrar', run(), false);

  w('docs/PRD.md', `# PRD\n${h(['Resumo e contexto da feature', 'Problema e motivação', 'Público-alvo e cenários de uso'])}
## Objetivos e métricas de sucesso
- Entregar em até 10 s em 99% dos casos
${h(['Escopo', 'Requisitos não funcionais', 'Decisões e trade-offs principais', 'Dependências', 'Critérios de aceitação', 'Estratégia de testes e validação'])}
### Fora de escopo
- item 1
- item 2
## Requisitos funcionais
${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `- PRD-FR-0${i} requisito ${i}`).join('\n')}
## Riscos e mitigação
| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| a | alta | alto | x |
| b | baixa | alto | y |
`);
  const adr = (n, corpo, madrDoCurso = false) => w(`docs/adrs/ADR-00${n}-tema.md`, madrDoCurso
    ? `# ADR-00${n}: Tema\n**Status:** Aceito\n**Data:** 2026-12-06\n\n## Contexto e Declaração do Problema\nx\n## Fatores Motivadores\n- y\n## Opções Consideradas\n- a\n## Resultado da Decisão\n${corpo}\n## Prós e Contras das Opções\n- bom\n- ruim\n## Consequências\n- bom\n- ruim\n## Referências\n- \`src/app.ts\`\n`
    : `# A\n## Status\nAceito\n## Contexto\nx\n## Decisão\n${corpo}\n## Alternativas Consideradas\n- a\n## Consequências\n- bom\n- ruim\n`);
  adr(1, 'Outbox no MySQL, com reuso de `src/shared/logger/index.ts`');
  adr(2, 'Retry com backoff e DLQ (dead letter)', true);
  adr(3, 'HMAC-SHA256 com secret por endpoint', true);
  adr(4, 'At-least-once com X-Event-Id');
  adr(5, 'Worker em processo separado, polling');
  w('docs/RFC.md', `# RFC\n${h(['Metadados', 'Resumo executivo (TL;DR)', 'Contexto e problema', 'Proposta técnica', 'Impacto e riscos'])}
- Autor: eu. Revisores: Larissa, Marcos, Bruno, Diego, Sofia
## Alternativas consideradas
- alternativa 1, trade-off
- alternativa 2, trade-off
## Questões em aberto
- questão 1
- questão 2
## Decisões relacionadas
[ADR-001](adrs/ADR-001-tema.md), [ADR-002](adrs/ADR-002-tema.md)
`);
  w('docs/FDD.md', `# FDD\n${h(['Contexto e motivação técnica', 'Objetivos técnicos', 'Escopo e exclusões', 'Fluxos detalhados', 'Estratégias de resiliência',
    'Dependências e compatibilidade', 'Critérios de aceite técnicos', 'Riscos e mitigação'])}
## Contratos públicos
POST /webhooks → 201
${json}
GET /webhooks/{id} → 200
${json}
PATCH /webhooks/{id} → 204
DELETE /webhooks/{id}/secret → 204
## Matriz de erros
| Código | Significado |
|---|---|
| WEBHOOK_FALHA | x |
## Observabilidade
métricas, logs, tracing
## Integração com o sistema existente
${CODIGO.slice(1).map((f) => `- \`${f}\``).join('\n')}
`);
  const locs = ['[09:02] Marcos', '[09:03] Sofia', '[09:04] Bruno', '[09:04] Larissa', '[09:00] Marcos', '[09:01] Bruno', '[09:03] Sofia', '[09:03] Larissa'];
  w('docs/TRACKER.md', `# Tracker\n\n| ID | Documento | Tipo | Conteúdo (resumo) | Fonte | Localização |\n|---|---|---|---|---|---|\n${[
    ...locs.map((l, i) => row(`PRD-FR-0${i + 1}`, 'docs/PRD.md', 'Requisito Funcional', `requisito ${i + 1}`, 'TRANSCRICAO', l)),
    row('ADR-001', 'docs/adrs/ADR-001-tema.md', 'Decisão', 'outbox', 'TRANSCRICAO', '[09:03] Larissa'),
    row('ADR-002', 'docs/adrs/ADR-002-tema.md', 'Decisão', 'retry', 'TRANSCRICAO', '[09:17] Larissa'),
    row('RFC-ALT-01', 'docs/RFC.md', 'Trade-off', 'alternativa 1', 'TRANSCRICAO', '[09:00] Larissa'),
    row('RFC-QA-01', 'docs/RFC.md', 'Questão em aberto', 'questão 1', 'TRANSCRICAO', '[09:01] Bruno'),
    ...CODIGO.map((f, i) => row(`FDD-INT-0${i + 1}`, 'docs/FDD.md', 'Decisão', `gancho ${i + 1}`, 'CODIGO', f)),
  ].join('\n')}\n`);
  w('README.md', `# README\n${h(['Sobre o desafio', 'Workflow adotado', 'Como navegar a entrega'])}
## Ferramentas de IA utilizadas
- Claude Code
## Prompts customizados
\`\`\`
prompt 1
\`\`\`
\`\`\`
prompt 2
\`\`\`
## Iterações e ajustes
- iteração 1
- iteração 2
`);
  w('.claude/processo/ledger.md', `# Ledger\n## Transcrição\n\n| ID | Tipo | Conteúdo | Localização | Citação |\n|---|---|---|---|---|\n| T-001 | REQUISITO | x | [09:02] Marcos | qualquer coisa abaixo de 10 segundos |\n
## Código\n\n| ID | Tipo | Conteúdo | Arquivo | Símbolo |\n|---|---|---|---|---|\n| C-001 | GANCHO | x | src/modules/orders/order.service.ts | changeStatus |\n`);

  w('.claude/skills/design-docs/SKILL.md', '# v2'); // skill versionada e editada depois: não é código da aplicação
  expect('repo completo passa em tudo', run(), true);

  w('docs/TRACKER.md', r('docs/TRACKER.md').replace('[09:17] Larissa', '[23:59] Diego').replace('CODIGO | src/app.ts', 'CODIGO | src/app/controller.ts'));
  appendFileSync(join(dir, 'docs/FDD.md'), '\n- `src/modules/webhooks/webhook.module.ts`\n');
  appendFileSync(join(dir, 'src/app.ts'), '\n// mexeram\n');
  appendFileSync(join(dir, 'docs/adrs/ADR-005-tema.md'), '\nRelacionado: ADR-XXX\n');
  w('docs/agents/relatorio.md', '# x');
  let out = run();
  expect('timestamp inventado, caminho inexistente e código alterado falham', out, false);
  for (const [frag, esperado, prefix] of [['não existe na transcrição', 'timestamp inventado'], ['caminho inexistente', 'caminho de código inexistente no tracker'],
    ['sem marca "(novo)"', 'arquivo novo citado sem marca'], ['alterados:', 'código da aplicação alterado'], ['placeholder ADR-XXX', 'numeração placeholder de ADR'],
    ['fora da estrutura pedida', 'arquivo estranho em docs/', '!']]) {
    console.log(`${failed(out.stdout, frag, prefix) ? '✔' : '✘'} reportou: ${esperado}`);
    if (!failed(out.stdout, frag, prefix)) process.exitCode = 1;
  }

  w('.claude/processo/ledger.md', r('.claude/processo/ledger.md')
    .replace('qualquer coisa abaixo de 10 segundos', 'frase que ninguém disse nesta reuniao')
    .replace('| changeStatus |', '| metodoInexistente |')
    .concat('| T-002 | DECISAO | linha na tabela errada | [09:02] Marcos | qualquer coisa abaixo de 10 segundos |\n'));
  out = run();
  expect('citação inventada, símbolo inexistente e linha na tabela errada falham', out, false);
  for (const frag of ['citação não encontrada nesse turno', 'não existe no arquivo', 'tabela errada']) {
    console.log(`${failed(out.stdout, frag) ? '✔' : '✘'} reportou no ledger: ${frag}`);
    if (!failed(out.stdout, frag)) process.exitCode = 1;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
