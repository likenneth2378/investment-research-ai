import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

test('retrieval counts distinct draft cases, including true additions and misses', () => {
  const script = fileURLToPath(new URL('./trial/retrieval.mjs', import.meta.url));
  const data = JSON.parse(execFileSync(process.execPath, [script], {encoding:'utf8', timeout:15000}));
  const splits = [data.creator, data.report, data.new];
  assert.deepEqual(splits.map(r => r.cases), [48, 20, 20]);
  for (const key of ['cases', 'automatic_first', 'automatic_any', 'top1', 'top2', 'top5', 'additional']) {
    assert.equal(data.all[key], splits.reduce((sum, r) => sum + r[key], 0));
  }
  for (const r of [...splits, data.all]) {
    assert.ok(r.top1 <= r.top2 && r.top2 <= r.top5 && r.top5 <= r.cases);
    assert.ok(r.automatic_first <= r.automatic_any);
    for (const key of ['automatic_first', 'automatic_any', 'top5']) {
      assert.equal(new Set(r.misses[key]).size, r.cases - r[key]);
    }
    const absent = new Set(r.misses.top5);
    assert.deepEqual(r.misses.both, r.misses.automatic_any.filter(id => absent.has(id)));
    assert.deepEqual(r.additional_ids, r.misses.automatic_any.filter(id => !absent.has(id)));
    assert.equal(r.automatic_any + r.additional + r.misses.both.length, r.cases);
  }
});
