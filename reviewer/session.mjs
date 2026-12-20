// The UI opts in per draft and supplies sessionStorage. This module never reads
// global browser storage, merges records or persists engine results.
export function createRecovery(storage) {
  const key = 'trace.reviewer.session.v1';
  const lifetime = 12 * 60 * 60 * 1000;
  const maxSize = 1_000_000; // UTF-16 units, including escaped text and metadata

  function check(valid) {
    if (!valid) throw new Error('Invalid recovery data');
  }

  // Accept only own data fields. Reject prototypes, accessors and custom
  // serializers, including properties that JSON.stringify would otherwise skip.
  function record(value, allowed) {
    check(value !== null && typeof value === 'object');
    const proto = Object.getPrototypeOf(value);
    check(proto === Object.prototype || proto === null);
    const fields = Reflect.ownKeys(value);
    if (allowed) check(fields.length === allowed.length);
    for (const field of fields) {
      check(typeof field === 'string' && (!allowed || allowed.includes(field)));
      const descriptor = Object.getOwnPropertyDescriptor(value, field);
      check(descriptor.enumerable && Object.hasOwn(descriptor, 'value'));
    }
    return fields;
  }

  function array(values, length) {
    check(Array.isArray(values) && values.length === length);
    check(Object.getPrototypeOf(values) === Array.prototype);
    check(Reflect.ownKeys(values).length === length + 1);
    for (let i = 0; i < length; i++) {
      const entry = Object.getOwnPropertyDescriptor(values, i);
      check(entry && Object.hasOwn(entry, 'value'));
    }
  }

  function rowKeys(rows, length) {
    const keys = record(rows);
    for (const key of keys) check(/^(0|[1-9]\d*)$/.test(key) && Number(key) < length);
    return keys;
  }

  function splitsPair(text, i) {
    return /[\uD800-\uDBFF]/.test(text[i-1]) && /[\uDC00-\uDFFF]/.test(text[i]);
  }

  // Source offsets are absolute UTF-16 positions. Index each referenced
  // document at most once, even if many sentences cite the same line.
  function validatePins(pins, sources, length) {
    const starts = new Map();
    for (const key of rowKeys(pins, length)) {
      const pin = pins[key];
      record(pin, ['source', 'line', 'start', 'end']);
      const {source, line, start, end} = pin;
      check([source, line, start, end].every(Number.isSafeInteger));
      check(source >= 0 && source < sources.length && line >= 1);
      const {text} = sources[source];
      check(start >= 0 && start < end && end <= text.length);
      if (!starts.has(source)) {
        const offsets = [0];
        for (const m of text.matchAll(/\r\n?|\n/g)) offsets.push(m.index + m[0].length);
        starts.set(source, offsets);
      }
      const offsets = starts.get(source);
      check(line <= offsets.length && start >= offsets[line-1] && end <= (offsets[line] ?? text.length));
      check(!/\s/.test(text[start]) && !/\s/.test(text[end-1]));
      check(!splitsPair(text, start) && !splitsPair(text, end));
    }
  }

  function validate(data) {
    const optional = ['all', 'pins'].filter(key => data != null && Object.hasOwn(data, key));
    record(data, ['lang', 'draft', 'title', 'sources', 'selected', 'done', ...optional]);
    if (optional.includes('all')) check(typeof data.all === 'boolean');
    const {lang, draft, title, sources, selected, done} = data;
    check(lang === 'zh' || lang === 'en');
    check(typeof title === 'string' && title.length <= 256);
    check(typeof draft === 'string' && draft.length <= 12000 && draft.trim());
    // The caller checks actual sentence indices against the rebuilt review.
    check(Number.isSafeInteger(selected) && selected >= 0 && selected < draft.length);
    check(Array.isArray(sources) && sources.length > 0 && sources.length <= 10);
    array(sources, sources.length);
    let remaining = 60000;
    for (const source of sources) {
      const pdf = source != null && Object.hasOwn(source, 'pages');
      const notices=pdf&&Object.hasOwn(source,'notices');
      record(source, pdf ? ['name', 'text', 'pages', ...(notices?['notices']:[])] : ['name', 'text']);
      if(notices){
        check(Array.isArray(source.notices)&&source.notices.length<=3);
        array(source.notices,source.notices.length);
        for(const msg of source.notices)check(typeof msg==='string'&&msg.length<=1200);
      }
      check(typeof source.name === 'string' && source.name.length <= 256);
      check(typeof source.text === 'string' && source.text.length <= remaining && source.text.trim());
      if (pdf) {
        array(source.pages, source.text.split(/\r\n?|\n/).length);
        for (const page of source.pages) check(Number.isInteger(page) && page >= 1 && page <= 100);
      }
      remaining -= source.text.length;
    }
    const pins = optional.includes('pins') ? data.pins : {};
    validatePins(pins, sources, draft.length);
    let characters = 0;
    for (const index of rowKeys(done, draft.length)) {
      const action = done[index];
      record(action, ['type', 'text']);
      check(['edit', 'extract', 'keep'].includes(action.type));
      check(typeof action.text === 'string');
      characters += action.text.length;
      check(characters <= maxSize);
      if (action.type === 'extract' && Object.hasOwn(pins, index)) {
        const {source, start, end} = pins[index];
        check(action.text.length === end - start && action.text === sources[source].text.slice(start, end));
      } else {
        // Keep and edit support sentences that span the entire draft.
        const limit = action.type === 'keep' ? draft.length : Math.max(draft.length, 4000);
        check(action.text.length <= limit && action.text.trim());
      }
    }
    return data;
  }

  function clear() {
    storage.removeItem(key);
  }

  function save(snapshot) {
    const payload = JSON.stringify({savedAt: Date.now(), snapshot: validate(snapshot)});
    check(payload.length <= maxSize);
    // A single setItem preserves the previous snapshot if the quota is exceeded.
    storage.setItem(key, payload);
  }

  function load() {
    const payload = storage.getItem(key);
    if (payload === null) return null;
    check(typeof payload === 'string' && payload.length <= maxSize);
    let envelope;
    try {
      envelope = JSON.parse(payload);
    } catch {
      throw new Error('Invalid recovery data');
    }
    record(envelope, ['savedAt', 'snapshot']);
    const now = Date.now();
    check(Number.isSafeInteger(envelope.savedAt) && envelope.savedAt >= 0 && envelope.savedAt <= now);
    if (now - envelope.savedAt >= lifetime) {
      clear();
      throw new Error('Recovery expired');
    }
    return validate(envelope.snapshot);
  }

  return {load, save, clear};
}
