// Evaluate passage availability, not whether a reader picked or trusted it.
// Paired case suffixes .1 and .2 follow draft order in the original fixture.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {review} from '../engine.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const report = read('source.txt');
function pairs(file, split) {
  return JSON.parse(read(file)).flatMap(({id, lang, source, line, drafts}) =>
    drafts.map(({text}, i) => ({
      id: id+'.'+(i+1), split, lang, draft:text,
      sources:[{name:'source.txt', text:source ?? report}], target:{source:0, line}
    })));
}

function evaluate({id, split, lang, draft, sources, target}) {
  const docs = sources.map(({name, text}) => ({name, text}));
  const rows = review(draft, docs, lang);
  const finder = review.finder(docs);
  const choices = finder.candidates(draft);
  assert.equal(rows.length, 1, id);
  assert.equal(rows[0].text, draft, id);
  assert.ok(choices.length <= 5, id);
  const auto = rows[0].evidence;

  // Validate the physical line independently, even when a sentence repeats.
  const lines = docs.map(({text}) => text.split(/\r\n?|\n/));
  const starts = docs.map(({text}) => [0, ...Array.from(text.matchAll(/\r\n?|\n/g), m => m.index+m[0].length)]);
  function lineAt({source, line}) {
    assert.ok(Number.isInteger(source) && Number.isInteger(line) && lines[source]?.[line-1]?.trim(), id);
    return lines[source][line-1];
  }
  lineAt(target);
  for (const hit of auto) assert.ok(hit.text.trim() && lineAt(hit).includes(hit.text), id);
  const seen = new Set();
  for (const hit of choices) {
    const {source, line, start, end, text} = hit;
    const raw = lineAt(hit);
    const offset = starts[source][line-1];
    assert.ok(Number.isInteger(start) && Number.isInteger(end) && start >= offset && end <= offset+raw.length, id);
    assert.ok(text.trim() && docs[source].text.slice(start, end) === text, id);
    assert.deepEqual(finder.select(rows[0], hit, lang).evidence, [hit], id);
    const key = source+':'+start;
    assert.ok(!seen.has(key), id);
    seen.add(key);
  }
  const matches = hit => hit.source === target.source && hit.line === target.line;
  return {id, split, first:auto.findIndex(matches) === 0, any:auto.some(matches), rank:choices.findIndex(matches)+1};
}

function summarize(rows) {
  const ids = predicate => rows.filter(predicate).map(row => row.id);
  const added = ids(r => !r.any && r.rank);
  return {
    cases:rows.length,
    automatic_first:ids(r => r.first).length, automatic_any:ids(r => r.any).length,
    top1:ids(r => r.rank === 1).length, top2:ids(r => r.rank > 0 && r.rank <= 2).length,
    top5:ids(r => r.rank).length, additional:added.length, additional_ids:added,
    misses:{
      automatic_first:ids(r => !r.first), automatic_any:ids(r => !r.any),
      top5:ids(r => !r.rank), both:ids(r => !r.any && !r.rank)
    }
  };
}

const rows = [
  ...pairs('content.json', 'creator'), ...pairs('cases.json', 'report'),
  ...JSON.parse(read('retrieval.json')).map(r => ({...r, split:'new'}))
].map(evaluate);
assert.equal(new Set(rows.map(r => r.id)).size, rows.length, 'Duplicate case IDs');
const results = {all:summarize(rows)};
for (const split of ['creator', 'report', 'new']) results[split] = summarize(rows.filter(r => r.split === split));
console.log(JSON.stringify(results, null, 2));
