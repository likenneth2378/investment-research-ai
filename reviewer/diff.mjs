// Render a literal comparison. Never normalize, escape, or synthesize text here.
const graphemes = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('en', {granularity:'grapheme'}) : null;
const latin = /^\p{Script=Latin}/u;
const digit = /^\p{Nd}$/u;
const maxLength = 16384;
const maxCells = 250000;

function tokenize(text) {
  // On older browsers only split the simple scripts we can do safely.
  if (!graphemes && /[^\x00-\x7f\u3000-\u3029\u3400-\u9fff\uff01-\uff60]/u.test(text)) return [text];
  const parts = graphemes ? Array.from(graphemes.segment(text), s => s.segment)
    : text.match(/\r\n|[\s\S]/g) || [];
  const isDigit = i => i<parts.length && digit.test(parts[i]);
  const out = [];
  for (let i=0; i<parts.length;) {
    const start = i++;
    if (latin.test(parts[start])) {
      while (i<parts.length && latin.test(parts[i])) i++;
    } else if (isDigit(start)) {
      // Keep a numeric value together. Leave the sign, currency and unit
      // separate so a changed unit alone does not highlight the value.
      while (isDigit(i)) i++;
      while (parts[i]===',' && isDigit(i+1) && isDigit(i+2)
        && isDigit(i+3) && !isDigit(i+4)) i+=4;
      if ((parts[i]==='.' || parts[i]==='．') && isDigit(i+1)) {
        i++;
        while (isDigit(i)) i++;
      }
    }
    out.push(parts.slice(start,i).join(''));
  }
  return out;
}

function append(runs, text, changed) {
  if (!text) return;
  const last = runs.at(-1);
  if (last?.changed === changed) last.text += text;
  else runs.push({text,changed});
}

// Prefer matching words over incidental punctuation and repeated spaces.
function weight(text) {
  if (/^\s/u.test(text)) return 1;
  if (/^[\p{L}\p{N}]/u.test(text)) return 5+Math.min(text.length,8);
  return 2;
}

export function diffText(before, after) {
  const left = [], right = [];
  const result = {before:left, after:right};
  if (before===after || !before || !after || Math.max(before.length,after.length)>maxLength) {
    append(left,before,before!==after);
    append(right,after,before!==after);
    return result;
  }
  const a = tokenize(before), b = tokenize(after);
  let start = 0, endA = a.length, endB = b.length;
  while (start<endA && start<endB && a[start]===b[start]) start++;
  while (endA>start && endB>start && a[endA-1]===b[endB-1]) { endA--; endB--; }
  const prefix = a.slice(0,start).join(''), suffix = a.slice(endA).join('');
  append(left,prefix,false);
  append(right,prefix,false);

  // Weighted longest common subsequence of the interior. Cap the matrix
  // below 1 MB. For large rewrites show the entire differing middle.
  const width = endB-start+1;
  const cells = (endA-start+1)*width;
  let i = start, j = start;
  if (i<endA && j<endB && cells<=maxCells) {
    const score = new Uint32Array(cells);
    for (let x=endA-1; x>=start; x--) {
      const value = weight(a[x]);
      for (let y=endB-1; y>=start; y--) {
        const k = (x-start)*width+y-start;
        score[k] = a[x]===b[y] ? value+score[k+width+1] : Math.max(score[k+width],score[k+1]);
      }
    }
    while (i<endA && j<endB) {
      const k = (i-start)*width+j-start;
      if (a[i]===b[j]) {
        append(left,a[i++],false);
        append(right,b[j++],false);
      } else if (score[k+width]>=score[k+1]) append(left,a[i++],true);
      else append(right,b[j++],true);
    }
  }
  append(left,a.slice(i,endA).join(''),true);
  append(right,b.slice(j,endB).join(''),true);
  append(left,suffix,false);
  append(right,suffix,false);
  return result;
}
