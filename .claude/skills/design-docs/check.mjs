#!/usr/bin/env node
// Uso: node check.mjs [raiz-do-repo]
// 1) valida .claude/processo/ledger.md: cada linha precisa existir na transcrição (citação literal) ou no código (arquivo + símbolo)
// 2) critérios de aceite do desafio. ✘ = falhou. [heurística] = sinal baseado em palavra-chave, conferir a olho.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? process.cwd());
const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null);
const norm = (s) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const flat = (s) => norm(s).replace(/\s+/g, ' ').trim();
const uniq = (a) => [...new Set(a)];
const all = (s, re) => (s?.match(re) ?? []);
const noFence = (s) => s.replace(/```[\s\S]*?```/g, '');
const show = (a, n = 8) => (a.length > n ? `${a.slice(0, n).join(', ')}… (+${a.length - n})` : a.join(', '));

let fails = 0;
const check = (cond, okMsg, failMsg) => {
  if (!cond) fails++;
  console.log(`${cond ? '✔' : '✘'} ${cond ? okMsg : failMsg}`);
};
const H = (cond, okMsg, failMsg) => check(cond, `[heurística] ${okMsg}`, `[heurística] ${failMsg}`);
const warn = (msg) => console.log(`! ${msg}`);
const group = (name) => console.log(`\n== ${name}`);

// ---------- markdown ----------
// Seção = título + tudo abaixo dele (inclui subtítulos), ignorando o que está dentro de bloco de código.
function sections(text) {
  const secs = [];
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fence = !fence;
    const m = fence ? null : line.match(/^(#+)\s+(.*?)\s*$/);
    if (m) secs.push({ level: m[1].length, title: m[2], body: '' });
    else if (secs.length) secs.at(-1).body += `${line}\n`;
  }
  return secs.map((s, i) => {
    let j = i + 1;
    while (j < secs.length && secs[j].level > s.level) j++;
    return { ...s, body: secs.slice(i, j).map((x) => x.body).join('\n') };
  });
}
const titles = (text) => sections(text).map((s) => flat(s.title));
const sec = (text, ...kw) => sections(text).find((s) => kw.every((k) => flat(s.title).includes(k)))?.body ?? null;
const missing = (text, groups) => groups.filter((g) => !titles(text).some((t) => g.every((k) => t.includes(k))));
// Itens = linhas de tabela (sem cabeçalho) ou bullets/numerados, o maior dos dois.
const items = (body) => {
  const b = noFence(body ?? '');
  const rows = all(b, /^\s*\|.*$/gm).filter((l) => !/^\s*\|[\s:|-]+\|?\s*$/.test(l)).length - 1;
  return Math.max(rows, all(b, /^\s*(?:[-*+]|\d+[.)])\s+\S/gm).length, 0);
};
function tables(text) {
  const out = [];
  let cur = null;
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fence = !fence;
    const row = !fence && /^\s*\|/.test(line) ? line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()) : null;
    if (!row) { cur = null; continue; }
    if (cur && row.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    if (cur) cur.rows.push(row);
    else { cur = { head: row.map(norm), rows: [] }; out.push(cur); }
  }
  return out;
}

// ---------- fontes de verdade ----------
const transcript = read('TRANSCRICAO.md') ?? '';
const turns = new Map(); // "09:17 Diego" -> texto normalizado
for (const m of transcript.matchAll(/^\[(\d\d:\d\d)\] ([^\s:]+): (.*)$/gm)) {
  const k = `${m[1]} ${m[2]}`;
  turns.set(k, `${turns.get(k) ?? ''} ${flat(m[3])}`);
}
const participants = uniq([...transcript.matchAll(/^-\s+([A-Z]\w*)\s*\(/gm)].map((m) => m[1]));
const paths = (s) => uniq(all(s ?? '', /\b(?:src|prisma|tests)\/[\w./-]+\.[a-z]{2,6}\b/g));
const exists = (p) => existsSync(join(root, p));
const git = (args) => {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
};

// ---------- ledger ----------
const ledgerPath = '.claude/processo/ledger.md';
const ledger = read(ledgerPath);
const ledgerLocs = new Set();
group(`ledger (${ledgerPath})`);
if (!ledger) warn('ainda não existe — pulei a validação');
else {
  let bad = 0;
  for (const t of tables(ledger)) {
    const isT = t.head.some((x) => x.includes('citacao'));
    const li = t.head.findIndex((x) => x.includes(isT ? 'localizacao' : 'arquivo'));
    const qi = t.head.findIndex((x) => x.includes(isT ? 'citacao' : 'simbolo'));
    for (const r of t.rows) {
      const loc = r[li] ?? '';
      const q = r[qi] ?? '';
      let err = null;
      if (/^T-/.test(r[0]) !== isT) err = `linha ${r[0]} está na tabela errada`;
      else if (isT) {
        const turn = turns.get(loc.replace(/\[|\]/g, ''));
        if (!turn) err = 'turno não existe na transcrição (verifique [hh:mm] Nome)';
        else if (flat(q).length < 15 || !turn.includes(flat(q))) err = 'citação não encontrada nesse turno (copie trecho literal, 15+ caracteres)';
        else ledgerLocs.add(loc);
      } else if (!exists(loc)) err = 'arquivo não existe';
      else if (q && !(read(loc) ?? '').includes(q)) err = `símbolo "${q}" não existe no arquivo`;
      if (err) { bad++; console.log(`  ✘ ${r[0]} ${loc}: ${err}`); }
    }
  }
  check(bad === 0, 'toda linha tem origem verificada', `${bad} linha(s) sem origem verificada`);
}

// ---------- docs ----------
const doc = (path, label) => {
  const t = read(path);
  check(t, `${label}: ${path} existe`, `${label}: ${path} não existe`);
  return t ?? '';
};
const docsText = {};
for (const p of ['docs/PRD.md', 'docs/RFC.md', 'docs/FDD.md', 'docs/TRACKER.md', 'README.md']) docsText[p] = doc(p, p.split('/').pop());

group('PRD');
{
  const t = docsText['docs/PRD.md'];
  const miss = missing(t, [['resumo'], ['problema'], ['publico'], ['objetivos'], ['metricas'], ['escopo'], ['fora de escopo'],
    ['requisitos funcionais'], ['requisitos nao funcionais'], ['decisoes'], ['trade'], ['dependencias'], ['riscos'], ['mitigacao'],
    ['criterios de aceitacao'], ['testes'], ['validacao']]);
  H(!miss.length, 'todas as seções obrigatórias como títulos', `seções não achadas como título: ${miss.map((g) => g.join(' + ')).join('; ')}`);
  H(uniq(all(t, /PRD-FR-\d+/g)).length >= 8 || items(sec(t, 'requisitos funcionais')) >= 8,
    '≥ 8 requisitos funcionais', `só ${uniq(all(t, /PRD-FR-\d+/g)).length} IDs PRD-FR e ${items(sec(t, 'requisitos funcionais'))} itens na seção`);
  const obj = sec(t, 'objetivos') ?? '';
  H(/\d\s*(?:%|s\b|seg|ms|min|\bh\b|p9\d)/i.test(obj), 'objetivo com métrica e meta numérica', 'nenhum número com unidade (%) s ms min h p9x) na seção de objetivos');
  const fora = items(sec(t, 'fora de escopo'));
  check(fora >= 2, `fora de escopo: ${fora} itens`, `fora de escopo: só ${fora} item(s), precisa ≥ 2`);
  const riscos = sec(t, 'riscos') ?? '';
  H(items(riscos) >= 2 && /probab/i.test(riscos) && /impacto/i.test(riscos) && /mitiga/i.test(riscos),
    'riscos: ≥ 2 itens com probabilidade, impacto e mitigação', `riscos: ${items(riscos)} item(ns); probabilidade/impacto/mitigação presentes: ${/probab/i.test(riscos)}/${/impacto/i.test(riscos)}/${/mitiga/i.test(riscos)}`);
}

group('RFC');
{
  const t = docsText['docs/RFC.md'];
  const miss = missing(t, [['metadados'], ['resumo executivo'], ['contexto'], ['proposta'], ['alternativas'], ['questoes em aberto'],
    ['impacto'], ['riscos'], ['decisoes relacionadas']]);
  const miss2 = miss.length && titles(t).some((x) => x.includes('tldr')) ? miss.filter((g) => g[0] !== 'resumo executivo') : miss;
  H(!miss2.length, 'todas as seções obrigatórias como títulos', `seções não achadas como título: ${miss2.map((g) => g.join(' + ')).join('; ')}`);
  const reviewers = participants.filter((p) => !t.includes(p));
  check(!reviewers.length, `revisores: os ${participants.length} participantes da reunião aparecem`, `participantes ausentes do RFC: ${reviewers.join(', ')}`);
  const alts = items(sec(t, 'alternativas'));
  H(alts >= 2, `alternativas consideradas: ${alts}`, `alternativas consideradas: só ${alts}, precisa ≥ 2`);
  const abertas = items(sec(t, 'questoes em aberto'));
  H(abertas >= 2, `questões em aberto: ${abertas}`, `questões em aberto: só ${abertas}, precisa ≥ 2`);
  const linked = uniq([...t.matchAll(/adrs\/(ADR-\d{3}-[\w-]+\.md)/g)].map((m) => m[1])).filter((f) => exists(`docs/adrs/${f}`));
  check(linked.length >= 2, `links para ${linked.length} ADR(s) existentes`, `só ${linked.length} link(s) para ADR existente, precisa ≥ 2`);
}

group('FDD');
{
  const t = docsText['docs/FDD.md'];
  const miss = missing(t, [['contexto'], ['motivacao tecnica'], ['objetivos tecnicos'], ['escopo'], ['exclusoes'], ['fluxos'],
    ['contratos publicos'], ['matriz de erros'], ['resiliencia'], ['observabilidade'], ['dependencias'], ['compatibilidade'],
    ['criterios de aceite'], ['riscos'], ['mitigacao'], ['integracao com o sistema existente']]);
  H(!miss.length, 'todas as seções obrigatórias como títulos', `seções não achadas como título: ${miss.map((g) => g.join(' + ')).join('; ')}`);
  const contratos = sec(t, 'contratos') ?? t;
  const eps = uniq(all(contratos, /\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/[\w/:{}.-]+/g));
  H(eps.length >= 4, `contratos: ${eps.length} endpoints`, `contratos: só ${eps.length} endpoint(s) (formato "POST /caminho"), precisa ≥ 4`);
  const blocks = all(contratos, /^\s*```/gm).length / 2;
  H(blocks >= 2 && /\b[1-5]\d\d\b/.test(contratos), `contratos: ${blocks} blocos de payload e status codes`, `contratos: ${blocks} bloco(s) de código, status HTTP presente: ${/\b[1-5]\d\d\b/.test(contratos)} (precisa de request, response e status)`);
  const erros = all(sec(t, 'matriz') ?? t, /WEBHOOK_[A-Z0-9_]+/g);
  check(erros.length > 0, `matriz de erros: ${uniq(erros).length} código(s) WEBHOOK_*`, 'nenhum código WEBHOOK_* na matriz de erros');
  const integ = paths(sec(t, 'integracao com o sistema existente') ?? '').filter(exists);
  check(integ.length >= 4, `integração: ${integ.length} arquivo(s) real(is) do código base`, `integração: só ${integ.length} arquivo(s) real(is), precisa ≥ 4`);
  const obs = flat(sec(t, 'observabilidade'));
  check(/metric/i.test(obs) && /log/i.test(obs) && /trac/i.test(obs), 'observabilidade: métricas, logs e tracing',
    `observabilidade ausente/incompleta: métricas ${/metric/i.test(obs)}, logs ${/log/i.test(obs)}, tracing ${/trac/i.test(obs)}`);
}

group('ADRs');
const adrDir = join(root, 'docs/adrs');
const adrAll = existsSync(adrDir) ? readdirSync(adrDir).filter((f) => f.endsWith('.md')) : [];
const adrs = adrAll.filter((f) => /^ADR-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(f));
check(adrs.length >= 5 && adrs.length <= 8, `${adrs.length} ADR(s) no padrão ADR-NNN-kebab-case.md`, `${adrs.length} ADR(s) no padrão, precisa entre 5 e 8`);
if (adrAll.filter((f) => f !== 'README.md' && !adrs.includes(f)).length) warn(`fora do padrão de nome: ${adrAll.filter((f) => f !== 'README.md' && !adrs.includes(f)).join(', ')}`);
if (adrs.length) {
  // Cada seção aceita o nome do enunciado ou o do MADR usado no plugin adrs-management do curso (Status lá é campo do cabeçalho).
  const required = [['status'], ['context'], ['decisao', 'decision outcome'], ['alternativas', 'considerada', 'considered options'], ['consequen']];
  const has = (alts, hs, text) => alts.some((k) => hs.some((t) => t.includes(k))) || (alts[0] === 'status' && /\*\*\s*status/i.test(text));
  const incomplete = adrs.filter((f) => {
    const text = read(`docs/adrs/${f}`) ?? '';
    return required.some((alts) => !has(alts, titles(text), text));
  });
  check(!incomplete.length, 'todos têm Status, Contexto, Decisão, Alternativas e Consequências', `seções faltando em: ${incomplete.join(', ')}`);
  const xxx = adrs.filter((f) => /ADR-XXX/i.test(read(`docs/adrs/${f}`) ?? ''));
  check(!xxx.length, 'numeração real, sem placeholder ADR-XXX', `placeholder ADR-XXX em: ${xxx.join(', ')}`);
  const corpus = adrs.map((f) => read(`docs/adrs/${f}`) ?? '').join('\n');
  const decisoes = [
    ['Outbox no MySQL', /outbox/i],
    ['Retry com backoff e DLQ', /retr|tentativa/i, /dlq|dead.?letter/i],
    ['HMAC-SHA256 com secret por endpoint', /hmac/i, /sha-?256/i],
    ['At-least-once com X-Event-Id', /at.least.once/i, /x-event-id/i],
    ['Worker em processo separado (polling)', /worker/i, /polling/i],
    ['Reuso dos padrões existentes', /re[úu]so|aproveit|padr(?:o|oes|ão) existente/i, /\bsrc\/|prisma\//],
  ];
  const covered = decisoes.filter(([, ...res]) => res.every((r) => r.test(corpus)));
  H(covered.length >= 5, `cobre ${covered.length} de 6 decisões principais`, `cobre só ${covered.length} de 6: falta ${decisoes.filter((d) => !covered.includes(d)).map((d) => d[0]).join('; ')}`);
  check(adrs.some((f) => paths(read(`docs/adrs/${f}`)).some(exists)), '≥ 1 ADR referencia arquivo real do código base', 'nenhum ADR referencia arquivo real do código base');
}

group('Tracker');
let trackerIds = new Set();
{
  const t = docsText['docs/TRACKER.md'];
  const table = tables(t).find((x) => x.head.includes('localizacao'));
  if (!table) check(false, 'tabela com as 6 colunas obrigatórias', 'tabela não encontrada (precisa de cabeçalho com Localização)');
  else {
    const expected = ['id', 'documento', 'tipo', 'conteudo', 'fonte', 'localizacao'];
    check(expected.every((e, i) => t && table.head[i]?.startsWith(e)), 'tabela com as 6 colunas obrigatórias', `cabeçalho fora do esperado: ${table.head.join(' | ')}`);
    const rows = table.rows.filter((r) => r.length >= 6);
    trackerIds = new Set(rows.map((r) => r[0]));
    const badFonte = rows.filter((r) => !/^(TRANSCRICAO|CODIGO)$/.test(r[4].toUpperCase()));
    check(!badFonte.length, `fonte válida em todas as ${rows.length} linhas`, `${badFonte.length} linha(s) com Fonte diferente de TRANSCRICAO/CODIGO: ${show(badFonte.map((r) => r[0]))}`);
    const tr = rows.filter((r) => r[4].toUpperCase() === 'TRANSCRICAO');
    const trOk = tr.filter((r) => turns.has(r[5].replace(/\[|\]/g, '')));
    const badLoc = tr.filter((r) => !turns.has(r[5].replace(/\[|\]/g, '')));
    check(!badLoc.length, `localização válida nas ${tr.length} linha(s) TRANSCRICAO`, `${badLoc.length} linha(s) com [hh:mm] Nome que não existe na transcrição: ${show(badLoc.map((r) => `${r[0]}=${r[5]}`))}`);
    const co = rows.filter((r) => r[4].toUpperCase() === 'CODIGO');
    const coOk = co.filter((r) => exists(r[5]));
    check(co.length === coOk.length && coOk.length > 0, `caminho real nas ${co.length} linha(s) CODIGO`, `${co.length - coOk.length} linha(s) com caminho inexistente: ${show(co.filter((r) => !exists(r[5])).map((r) => `${r[0]}=${r[5]}`))}`);
    check(coOk.length >= 5, `CODIGO: ${coOk.length} linha(s), precisa ≥ 5`, `CODIGO: só ${coOk.length} linha(s), precisa ≥ 5`);
    check(rows.length && trOk.length / rows.length >= 0.7, `${rows.length ? Math.round((trOk.length / rows.length) * 100) : 0}% TRANSCRICAO`, `${rows.length ? Math.round((trOk.length / rows.length) * 100) : 0}% TRANSCRICAO, precisa ≥ 70%`);
    const badDoc = rows.filter((r) => !exists(r[1]));
    check(!badDoc.length, `documento válido em todas as linhas`, `Documento inexistente: ${show(badDoc.map((r) => `${r[0]}=${r[1]}`))}`);
    if (ledgerLocs.size) {
      const outside = trOk.filter((r) => !ledgerLocs.has(r[5]));
      if (outside.length) warn(`fora do ledger (origem não verificada por citação): ${show(outside.map((r) => r[0]))}`);
    }
  }
    const ids = uniq(all(Object.entries(docsText).filter(([p]) => /PRD|RFC|FDD/.test(p)).map(([, v]) => noFence(v)).join('\n') + '\n' + adrs.map((f) => noFence(read(`docs/adrs/${f}`) ?? '')).join('\n'),
      /\b(?!(?:SHA|UTF|BASE|HTTP|ASCII|ISO)-)[A-Z]{3,5}(?:-[A-Z]{2,8})?-\d{2,3}\b/g));
    const uncovered = ids.filter((id) => !trackerIds.has(id));
    H(!ids.length || uncovered.length / ids.length <= 0.2, `cobertura: ${ids.length - uncovered.length}/${ids.length} IDs dos documentos no tracker`, `IDs nos documentos sem linha no tracker (${uncovered.length}/${ids.length}): ${show(uncovered, 15)}`);
}

group('README');
{
  const t = docsText['README.md'];
  const miss = missing(t, [['sobre o desafio'], ['ferramentas de ia'], ['workflow'], ['prompts customizados'], ['iteracoes'], ['navegar']]);
  H(!miss.length, 'todas as seções obrigatórias como títulos', `seções ausentes: ${miss.map((g) => g.join(' + ')).join('; ')}`);
  H(items(sec(t, 'ferramentas')) >= 1, 'lista ≥ 1 ferramenta de IA', 'lista nenhuma ferramenta de IA');
  const prompts = all(sec(t, 'prompts customizados') ?? '', /^\s*```/gm).length / 2;
  check(prompts >= 2, `prompts customizados: ${prompts} bloco(s) de código`, `prompts customizados: ${prompts} bloco(s) de código, precisa ≥ 2`);
  const it = items(sec(t, 'iteracoes'));
  H(it >= 2, `iterações: ${it} item(ns)`, `iterações: só ${it}, precisa ≥ 2`);
  if (all(t, /☐/g).length) warn(`README ainda tem ${all(t, /☐/g).length} checkboxes do enunciado original`);
}

group('Consistência');
{
  // docs/ só recebe o que o desafio pede
  const entregaveis = new Set(['PRD.md', 'RFC.md', 'FDD.md', 'TRACKER.md', 'adrs']);
  const extras = (existsSync(join(root, 'docs')) ? readdirSync(join(root, 'docs')) : []).filter((f) => !entregaveis.has(f));
  if (extras.length) warn(`entradas em docs/ fora da estrutura pedida (mova para fora de docs/): ${extras.join(', ')}`);
  // Arquivo que a feature vai criar só pode ser citado com "(novo)" na mesma linha.
  const corpus = Object.entries(docsText).concat(adrs.map((f) => [`docs/adrs/${f}`, read(`docs/adrs/${f}`) ?? '']));
  const ghost = [];
  for (const [file, text] of corpus) {
    noFence(text).split('\n').forEach((line, i) => {
      for (const p of paths(line)) if (!exists(p) && !/novo/i.test(line)) ghost.push(`${file}:${i + 1} ${p}`);
    });
  }
  check(!ghost.length, 'todo caminho de código citado existe', `arquivo(s) inexistente(s) citado(s) sem marca "(novo)": ${show(ghost, 10)}`);
}

group('Código intacto');
{
  // ponytail: base = commit raiz do fork; troque por uma tag do upstream se o histórico for reescrito
  const base = git(['rev-list', '--max-parents=0', 'HEAD'])?.split('\n')[0];
  if (!base) warn('git indisponível, pulei');
  else {
    const changed = [
      // fase-2/ foi removido pelo próprio repositório base, não conta como alteração do aluno
      // fase-2/ foi removido pelo próprio repositório base e .claude/ guarda esta skill: nenhum dos dois é código da aplicação
      ...(git(['diff', '--name-only', base, '--', '.', ':(exclude)README.md', ':(exclude).gitignore', ':(exclude)docs', ':(exclude)fase-2', ':(exclude).claude']) ?? '').split('\n').filter(Boolean),
      ...(git(['status', '--porcelain', '--untracked-files=all', '--', 'src', 'prisma', 'tests']) ?? '').split('\n').filter(Boolean).map((l) => l.slice(3).trim()),
    ];
    check(!changed.length, 'src/, prisma/, tests/, configurações e TRANSCRICAO.md iguais ao commit raiz', `alterados: ${show(changed)}`);
  }
}

console.log(fails ? `\n${fails} falha(s)` : '\nTudo ok');
process.exit(fails ? 1 : 0);

