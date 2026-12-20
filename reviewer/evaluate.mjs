// Offline, single-pass evaluation. Labels and case IDs stay outside the reviewer.
import { readFileSync } from 'node:fs';
import { review } from './engine.mjs';

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const args = argv.filter(arg => arg !== '--json');
if (args.length !== 1 || !['dev', 'heldout', 'fresh-synthetic', 'fresh-public', 'challenge', 'validation'].includes(args[0]) || argv.length !== 1 + Number(json)) {
  console.error('Usage: node reviewer/evaluate.mjs <dev|heldout|fresh-synthetic|fresh-public|challenge|validation> [--json]');
  process.exit(2);
}
const split = args[0];
const labels = ['review', 'clean', 'unmatched'];
const data = JSON.parse(readFileSync(new URL('./' + split + '.json', import.meta.url), 'utf8'));
// Each public excerpt is stored once, with two independent candidate sentences.
const cases = Array.isArray(data) ? data : data.cases.map(row => {
  const src = data.references[row.source];
  if (!src?.url?.startsWith('https://')) throw Error('Missing source link ' + row.id);
  return {...row, sources: [src]};
});
if (!Array.isArray(cases) || !cases.length) throw new Error('Empty or invalid evaluation split');

const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const ids = new Set();
const predictions = [];
for (const row of cases) {
  const { id, draft, sources, lang, expected, kind } = row;
  function ensure(ok, message) {
    if (!ok) throw new Error(String(id) + ': ' + message);
  }
  ensure(nonempty(id) && !ids.has(id), 'missing or duplicated ID');
  ids.add(id);
  ensure(nonempty(draft) && ['zh', 'en'].includes(lang) && labels.includes(expected), 'invalid case');
  ensure(Array.isArray(sources) && sources.length && sources.every(s => nonempty(s?.name) && nonempty(s.text)), 'invalid sources');

  // Use a fresh allowlisted copy. A reviewer cannot mutate the cited reference text.
  const sentences = await review(draft, sources.map(({ name, text }) => ({ name, text })), lang);
  ensure(Array.isArray(sentences) && sentences.length, 'no sentence returned');
  let last = 0;
  for (const [i, s] of sentences.entries()) {
    const where = 'sentence ' + (i + 1);
    ensure(nonempty(s?.text) && Number.isInteger(s.start) && Number.isInteger(s.end)
      && s.start >= last && s.end > s.start && s.end <= draft.length
      && draft.slice(s.start, s.end) === s.text, where + ' has invalid draft offsets');
    ensure(!/[\p{L}\p{N}]/u.test(draft.slice(last, s.start)), where + ' skips draft content');
    last = s.end;
    ensure(Array.isArray(s.issues) && s.issues.every(issue => nonempty(issue?.kind) && nonempty(issue.reason)), where + ' has invalid issues');
    ensure(Array.isArray(s.evidence), where + ' lacks an evidence array');
    for (const [j, hit] of s.evidence.entries()) {
      const cite = where + ', citation ' + (j + 1);
      ensure(Number.isInteger(hit?.source) && hit.source >= 0 && hit.source < sources.length, cite + ' has invalid source');
      ensure(Number.isInteger(hit.line) && hit.line >= 1 && nonempty(hit.text), cite + ' has invalid line or empty quote');
      const line = sources[hit.source].text.split(/\r\n?|\n/)[hit.line - 1];
      ensure(line?.includes(hit.text), cite + ' is not verbatim on the declared line');
    }
  }
  ensure(!/[\p{L}\p{N}]/u.test(draft.slice(last)), 'missing trailing draft content');
  const predicted = sentences.some(s => s.issues.length) ? 'review'
    : sentences.every(s => !s.evidence.length) ? 'unmatched' : 'clean';
  predictions.push({ id, lang, expected, kind, predicted, draft, sources, sentences });
}

function summary(rows) {
  const matrix = Object.fromEntries(labels.map(actual =>
    [actual, Object.fromEntries(labels.map(predicted => [predicted, 0]))]));
  for (const { expected, predicted } of rows) matrix[expected][predicted]++;
  const sum = key => labels.reduce((total, label) => total + matrix[key][label], 0);
  const predictedReviews = labels.reduce((total, label) => total + matrix[label].review, 0);
  const rate = (hits, total) => total ? hits / total : null;
  return {
    n: rows.length,
    matrix,
    reviewPrecision: rate(matrix.review.review, predictedReviews),
    reviewRecall: rate(matrix.review.review, sum('review')),
    unmatchedRejectionRate: rate(matrix.unmatched.unmatched, sum('unmatched')),
    cleanFalsePositiveRate: rate(matrix.clean.review, sum('clean')),
    cleanRejectionRate: rate(matrix.clean.unmatched, sum('clean')),
  };
}
const overall = summary(predictions);
const byLanguage = Object.fromEntries(['zh', 'en'].map(lang =>
  [lang, summary(predictions.filter(p => p.lang === lang))]));
if (json) {
  console.log(JSON.stringify({ split, overall, byLanguage, predictions }, null, 2));
} else {
  const pct = n => n === null ? 'n/a' : (n * 100).toFixed(1) + '%';
  for (const [name, result] of Object.entries({ overall, ...byLanguage })) {
    console.log('\n' + split + ' / ' + name + ' (n=' + result.n + ')');
    console.log('Rows = expected, columns = predicted');
    console.table(result.matrix, labels);
    console.log('Review precision  ' + pct(result.reviewPrecision) + '    Review recall  ' + pct(result.reviewRecall));
    console.log('Unrelated correctly rejected  ' + pct(result.unmatchedRejectionRate));
    console.log('Clean flagged  ' + pct(result.cleanFalsePositiveRate) + '    Clean rejected  ' + pct(result.cleanRejectionRate));
  }
}
