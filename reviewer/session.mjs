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

  function validate(data) {
    const mode=data!=null&&Object.hasOwn(data,'all');
    record(data, ['lang', 'draft', 'title', 'sources', 'selected', 'done', ...(mode?['all']:[])]);
    if(mode)check(typeof data.all==='boolean');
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
    let characters = 0;
    for (const index of record(done)) {
      check(/^(0|[1-9]\d*)$/.test(index) && Number(index) < draft.length);
      const action = done[index];
      record(action, ['type', 'text']);
      check(['edit', 'extract', 'keep'].includes(action.type));
      // A kept sentence may occupy the entire draft. The editor can also
      // shorten such a sentence without first cutting it to 4,000 characters.
      const limit = action.type === 'keep' ? draft.length : Math.max(draft.length, 4000);
      check(typeof action.text === 'string' && action.text.length <= limit && action.text.trim());
      characters += action.text.length;
      check(characters <= maxSize);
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
