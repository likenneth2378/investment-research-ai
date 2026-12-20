import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRecovery} from './session.mjs';

function session() {
  const map = new Map();
  const storage = {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k),
  };
  const api = createRecovery(storage);
  return {api, storage, map};
}
const draft = () => ({
  lang: 'zh', title: '', draft: '记录一。记录二。记录三。', selected: 1,
  sources: [{name: 'a.md', text: '原始材料'}, {name: 'b.txt', text: 'More context'}],
  done: {
    0: {type: 'keep', text: '记录一。'},
    1: {type: 'edit', text: '<article>😀'},
    2: {type: 'extract', text: 'More context'},
  },
});

test('opt-in session, single draft replacement and scoped removal', () => {
  const {api, map, storage} = session();
  assert.equal(api.load(), null);
  const data = draft();
  api.save(data);
  data.done[1].text = 'changed after save';
  assert.deepEqual(createRecovery(storage).load(), draft());
  const next = {...data, lang:'en', done:{}};
  api.save(next);
  assert.equal(map.size, 1);
  assert.deepEqual(api.load(), next);
  map.set('unrelated', 'preserved');
  api.clear();
  assert.equal(api.load(), null);
  assert.equal(map.get('unrelated'), 'preserved');
});

test('expiry starts at the last save, never at read, and clears the key', () => {
  const {api, map} = session();
  api.save(draft());
  const [[key, payload]] = map;
  const record = JSON.parse(payload);
  record.savedAt -= 11 * 3600_000;
  map.set(key, JSON.stringify(record));
  assert.deepEqual(api.load(), draft());
  assert.equal(JSON.parse(map.get(key)).savedAt, record.savedAt);
  record.savedAt -= 3600_000;
  map.set(key, JSON.stringify(record));
  assert.throws(api.load, /Recovery expired/);
  assert.equal(api.load(), null);
});

test('UTF-16 bounds include all references and edited sentences', () => {
  const {api} = session();
  const full = draft();
  full.draft = '😀'.repeat(6000);
  full.sources = Array.from({length:10}, () => ({name:'file', text:'字'.repeat(6000)}));
  full.done[1].text = 'x'.repeat(4000);
  api.save(full);
  assert.deepEqual(api.load(), full);
  assert.throws(() => api.save({...full, draft:full.draft + 'x'}));
  assert.throws(() => api.save({...full, sources:[...full.sources, {name:'', text:'x'}]}));
  full.sources[9].text += 'x';
  assert.throws(() => api.save(full));
  full.sources.pop();
  full.done[1].text = 'x'.repeat(12001);
  assert.throws(() => api.save(full));
});

test('schema checks on both save and restore reject extra fields and unsafe keys', () => {
  const {api, map} = session();
  api.save(draft());
  const [[key, payload]] = map;
  for (const change of [
    d => d.lang = 'fr',
    d => d.selected = -1,
    d => d.selected = 0.5,
    d => d.title = null,
    d => d.draft = ' ',
    d => d.draft = 'x'.repeat(12001),
    d => d.sources = [],
    d => d.sources[0].text = '',
    d => d.sources[0].text = 'x'.repeat(60000),
    d => d.sources[1].locations = ['private'],
    d => d.done = [],
    d => d.done = JSON.parse('{"__proto__":{"polluted":true}}'),
    d => d.done.constructor = d.done[0],
    d => d.done['01'] = d.done[1],
    d => d.done[1].type = 'verified',
    d => d.done[1].text = 'x'.repeat(4001),
    d => d.done[0].evidence = [],
    d => d.undo = [],
  ]) {
    const data = draft();
    change(data);
    assert.throws(() => api.save(data), /Invalid recovery data/);
    assert.equal(map.get(key), payload);
    map.set(key, JSON.stringify({...JSON.parse(payload), snapshot:data}));
    assert.throws(api.load, /Invalid recovery data/);
    map.set(key, payload);
  }
  assert.equal({}.polluted, undefined);
});

test('prototype overrides, serialization hooks, getters and sparse arrays fail closed', () => {
  const {api, map} = session();
  for (const change of [
    d => Object.setPrototypeOf(d, {hidden: 1}),
    d => Object.defineProperty(d, 'toJSON', {value: () => 'leak'}),
    d => Object.defineProperty(d.done[1], 'text', {get() { throw new Error('getter'); }}),
    d => d.sources.toJSON = () => 'leak',
    d => delete d.sources[0],
  ]) {
    const data = draft();
    change(data);
    assert.throws(() => api.save(data), /Invalid recovery data/);
  }
  assert.equal(map.size, 0);
});

test('invalid envelope, excessive size, corrupted JSON and future dates throw', () => {
  const {api, map} = session();
  api.save(draft());
  const [key] = map.keys();
  for (const value of ['null', '{}', '{', ' '.repeat(1_000_001),
    JSON.stringify({savedAt:Date.now()+86400000, snapshot:draft()}),
    JSON.stringify({savedAt:Date.now(), snapshot:draft(), extra:'x'})]) {
    map.set(key, value);
    assert.throws(api.load, /Invalid recovery data/);
  }
  const done = Object.fromEntries(Array.from({length:250}, (_,i) => [i, {type:'edit', text:'x'.repeat(4000)}]));
  assert.throws(() => api.save({...draft(), draft:'x'.repeat(300), done}), /Invalid recovery data/);
});

test('storage failures propagate without reporting a successful save or removal', () => {
  const {api, storage} = session();
  api.save(draft());
  storage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => api.save({...draft(), lang:'en'}), /quota/);
  assert.deepEqual(api.load(), draft());
  storage.getItem = () => { throw new Error('denied'); };
  storage.removeItem = storage.getItem;
  assert.throws(api.load, /denied/);
  assert.throws(api.clear, /denied/);
});

test('PDF page numbers cover each physical line, including blank lines', () => {
  const {api, map} = session();
  const data = draft();
  data.sources = [{name:'report.pdf', text:'first\r\n\nlast\r', pages:[1, 1, 3, 100]}];
  api.save(data);
  assert.deepEqual(api.load(), data);
  const [[key, raw]] = map;
  for (const pages of [null, [], [1,2,3], [1,2,3,4,5], [1,1.5,2,4], [0,1,2,3],
    [1,1,2,101], [1,'1',2,3], [1,1,{},3]]) {
    data.sources[0].pages = pages;
    assert.throws(() => api.save(data), /Invalid recovery data/);
    map.set(key, JSON.stringify({...JSON.parse(raw), snapshot:data}));
    assert.throws(api.load, /Invalid recovery data/);
  }
});
test('retain all-sentence mode and local page caveats without accepting extra metadata',()=>{
  const {api}=session();
  const data={...draft(),all:true};
  data.sources[0]={name:'survey.pdf',text:'A\nB',pages:[1,3],notices:['No text on page 2.']};
  api.save(data);
  assert.deepEqual(api.load(),data);
  assert.throws(()=>api.save({...data,all:'yes'}));
  data.sources[0].notices=[{}];
  assert.throws(()=>api.save(data));
});

test('a kept long sentence fits, an invalid replacement keeps the last good copy', () => {
  const {api} = session();
  const text = '字'.repeat(11999) + '。';
  const full = {...draft(), draft:text, selected:0, done:{0:{type:'keep',text}}};
  api.save(full);
  assert.deepEqual(api.load(), full);
  assert.throws(() => api.save({...full, done:{0:{type:'keep',text:text+'字'}}}));
  assert.deepEqual(api.load(), full);
});

function pinned() {
  const data = draft();
  const prefix = '首行。\r\n\r  同行。 ';
  const text = '😀手选原句。';
  data.sources[1] = {name:'book.pdf', text:prefix + text + '\n后文。', pages:[1,1,4,5]};
  data.pins = {2:{source:1, line:3, start:prefix.length, end:prefix.length + text.length}};
  data.done[2].text = text;
  return data;
}

test('manual citations survive reload with PDF breaks, multiple sentences and optional decisions', () => {
  const {api} = session();
  const data = pinned();
  api.save(data);
  assert.deepEqual(api.load(), data);
  data.all = true;
  data.pins[0] = {source:0, line:1, start:0, end:4};
  delete data.done[2];
  api.save(data);
  assert.deepEqual(api.load(), data);
  api.save(draft());
  assert.deepEqual(api.load(), draft());
});

test('invalid citations and mismatched extracts fail before replacing or restoring a snapshot', () => {
  const {api, map} = session();
  api.save(pinned());
  const [[key, payload]] = map;
  for (const change of [
    d => d.pins = null,
    d => d.pins = [],
    d => d.pins = {['__proto__']:d.pins[2]},
    d => d.pins['01'] = d.pins[2],
    d => d.pins[d.draft.length] = d.pins[2],
    d => d.done[2] = {type:'extract', text:'😀手选原文。'},
    d => { d.done[2] = pinned().done[2]; d.sources[1].text = d.sources[1].text.replace('手选', '更改'); },
    d => d.pins[2].text = 'extra',
    d => delete d.pins[2].line,
    d => d.pins[2].source = 2,
    d => d.pins[2].source = -1,
    d => d.pins[2].source = '1',
    d => d.pins[2].line = 0,
    d => d.pins[2].line = 2,
    d => d.pins[2].line = 4,
    d => d.pins[2].line = 5,
    d => d.pins[2].start = -1,
    d => d.pins[2].start -= 1, // leading space
    d => d.pins[2].start += 1, // low surrogate
    d => d.pins[2].end = d.pins[2].start,
    d => d.pins[2].end = d.pins[2].start + 1, // high surrogate
    d => d.pins[2].end += 0.5,
    d => d.pins[2].end += 1, // newline
    d => d.pins[2].end = d.sources[1].text.length, // spans lines
    d => d.pins[2].end = d.sources[1].text.length + 1,
  ]) {
    const data = pinned();
    // Check anchor boundaries independently of the extract equality guard.
    delete data.done[2];
    change(data);
    assert.throws(() => api.save(data), /Invalid recovery data/, change.toString());
    assert.equal(map.get(key), payload);
    map.set(key, JSON.stringify({...JSON.parse(payload), snapshot:data}));
    assert.throws(api.load, /Invalid recovery data/, change.toString());
    map.set(key, payload);
  }
});

test('citation fields never invoke a getter or accept hidden metadata', () => {
  const {api} = session();
  for (const change of [
    d => Object.setPrototypeOf(d.pins, {hidden:true}),
    d => Object.defineProperty(d, 'pins', {get() { throw new Error('getter'); }}),
    d => Object.defineProperty(d.pins[2], 'source', {get() { throw new Error('getter'); }}),
    d => Object.defineProperty(d.pins[2], 'extra', {value:42}),
  ]) {
    const data = pinned();
    change(data);
    assert.throws(() => api.save(data), /Invalid recovery data/);
  }
});

test('only a literal pinned extract can exceed ordinary editing bounds', () => {
  const {api} = session();
  const data = pinned();
  const text = '字'.repeat(12000) + '。';
  data.sources[1] = {name:'long.txt', text};
  data.pins[2] = {source:1, line:1, start:0, end:text.length};
  data.done[2].text = text;
  api.save(data);
  const saved = api.load();
  assert.deepEqual(saved, data);
  assert.throws(() => api.save({...data, pins:{}}));
  data.done[2].type = 'edit';
  assert.throws(() => api.save(data));
  data.done[2] = {type:'extract', text:'x'.repeat(text.length)};
  assert.throws(() => api.save(data));
  assert.deepEqual(api.load(), saved);
});
