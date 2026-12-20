/*
 * Check a figure against competing slots in one sentence. Require a unique
 * match for both the printed figure and a separate contextual cue. The first
 * clause often supplies a shared subject, so a missing cue is not a mismatch.
 */
const splitSlots = /(，|,(?!\d{3}(?!\d))|[;；]|\b(?:and|whereas|while|but|versus|compared with|compared to)\b)/iu;
const periodCue = /(?:19|20)\d\d年|第?[一二三四1-4]季度|(?:星期|周|礼拜)[一二三四五六日天]|(?:\d{1,2}|[一二三四五六七八九十]{1,2})月|今年|去年|上年|本年|前年|本周|上周|本月|上月|\b(?:19\d\d|20\d\d|q[1-4]|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/giu;
const figures = /\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:%|percent\b|年|月|日|(?:万亿|千|万|亿)?(?:人次|人|件|份|项|元|家|次|名|场|台|部|辆|门|本)|万亿|万|亿|千))?/giu;
const partCue = /其中|之中|当中|包括|有[\d.,]+.{0,3}属于|\b(?:of which|of whom|of these|including|among them|out of)\b/i;
const overallCue = /总计|一共|总共|合计|总数|总量|共有|\b(?:in total|total of|overall|altogether)\b/i;
const groupCue = /全部|全体|所有|总体|\b(?:all|overall|entire|every)\b/i;
const stopWords = new Set('the and with from among these those some only over this that were are been about had has also other more than which into they their out them for its first last both our his her who most one total'.split(' '));

// Cues are ordered by specificity. In particular, "repaired" should take
// precedence over the name of the workshop that collected all the bikes.
const events = [
  /开始|启动|开通|开工|\b(?:began|begins?|started|starts?|commenced)\b/i,
  /开放|开业|开幕|开馆|\b(?:opens?|opening|opened)\b/i,
  /收到|受理|收取|接收|\b(?:received|accepted)\b/i,
  /批准|获批|通过|审批|\b(?:approved|passed)\b/i,
  /拒收|拒绝|否决|驳回|\b(?:refused|denied|rejected)\b/i,
  /成立|创办|设立|\b(?:founded|established)\b/i,
  /上线|上市|推出|\b(?:launched|released)\b/i,
  /确认|核实|\b(?:confirmed|verified)\b/i,
  /签署|签订|\bsigned\b/i,
  /提交|递交|申请了|\b(?:submitted|applied)\b/i,
  /完成|完工|竣工|\b(?:finished|completed)\b/i,
  /发布|宣布|公布|\b(?:published|announced)\b/i,
  /(?:修复|修好|维修)(?!组|队|班|部门|中心|机构|师|人员)|\b(?:restored|repaired|fixed)\b/i,
  /招生|招录|招收|录取|新入学|\b(?:admitted|new entrants)\b/i,
  /在读|在校生|在校学生|\b(?:student body|currently enrolled)\b/i,
  /毕业|结业|\b(?:graduates?|graduated)\b/i,
  /(?:登记|注册|报名)(?!表|单|费|处|材料|文件)|\b(?:registered|signed up)\b/i,
  /到场|参会|出席|\b(?:attended|attendance)\b/i,
  /交付|送达|\bdelivered\b/i,
  /售出|卖出|销售|\bsold\b/i,
  /生产|制造|\b(?:produced|manufactured)\b/i,
];

// Compare reporting bases independently of the reporting period. A rate
// can describe the same month but use a different month as its baseline.
const realTerms=/扣除(?:物价|价格|通胀)(?:变动|变化|上涨)?(?:因素|影响)?(?:之?后)?|剔除(?:物价|价格|通胀)(?:因素|影响)?(?:之?后)?|按不变价(?:格)?(?:计算)?|经通胀调整后?|\b(?:adjusted for inflation|in constant prices|in real terms|inflation[- ]adjusted)\b/i;
const monthNames='january february march april may june july august september october november december'.split(' ');
function reportingBasis(text,dates){
  const nominal=/名义|按现价|\b(?:nominal|current prices)\b/i.test(text);
  const real=realTerms.test(text)||/实际(?:增长|增速|下降|减少|收入)|\breal (?:growth|increase|decline|income)\b/i.test(text);
  const annual=/同比|比(?:上年|去年)(?:同期|同月)?|\b(?:year[- ](?:over|on)[- ]year|yoy|a year (?:earlier|ago)|same .{1,12} last year|from \w+ last year)\b/i.test(text);
  let sequential=/环比|(?:比|较|相比)上(?:一|个)?(?:个月|月|周|季(?:度)?|期)|\b(?:(?:quarter|month|week)[- ](?:over|on)[- ](?:quarter|month|week)|mom|qoq|from (?:the )?(?:previous|last) (?:month|quarter|week))\b/i.test(text);
  if(!annual&&dates.length===2){
    const [now,base]=dates.map(d=>monthNames.indexOf(d[0]));
    if(base>=0&&now===(base+1)%12&&/\bfrom\b/i.test(text))sequential=true;
  }
  return {
    prices:nominal===real?null:nominal?'nominal':'real',
    basis:annual===sequential?null:annual?'annual':'sequential',
  };
}

function roleWords(text){
  const words=new Set();
  for(const m of text.toLowerCase().matchAll(/[a-z]{3,}|[\p{Script=Han}]+/gu)){
    const w=m[0];
    if(stopWords.has(w))continue;
    if(/^[a-z]/.test(w))words.add(w.replace(/s$/,''));
    else for(let i=1;i<w.length;i++)words.add(w.slice(i-1,i+1));
  }
  return words;
}

// Attach a short leading date to the measurements it modifies. Do not
// merge event clauses (e.g. "construction in 2020, completion in 2022").
function clauses(text){
  const parts=[];
  const pieces=text.split(splitSlots);
  for(let i=0;i<pieces.length;i+=2){
    const part=pieces[i];
    if(!part.trim())continue;
    const dateOnly=/^(?:in|on|as of|during|截至|在|于)?$/i.test(part.replace(periodCue,'').trim())&&
      part.match(periodCue)?.length===1;
    const adjustmentOnly=part.replace(realTerms,'').trim()==='';
    if((dateOnly||adjustmentOnly)&&/^[,，]$/.test(pieces[i+1])){
      parts.push(part+pieces[i+1]+pieces[i+2]);
      i+=2;
    }else parts.push(part);
  }
  return parts;
}

// Local heads supplement parallel clauses with an elided verb, as in
// "sold 10 albums and 20 posters". Ambiguous phrases are left unmatched.
function nounHead(left,right){
  const en=right.match(/^\s+(?:[a-z]{3,} of )?([a-z]{3,})\s*$/i)?.[1]?.toLowerCase();
  if(en&&!stopWords.has(en))return en.replace(/s$/,'');
  return left.match(/([\p{Script=Han}]{2})\s*(?:为|为止|共计|达|达到|有|约为)\s*$/u)?.[1];
}

function slot(raw){
  const text=raw.trim().replace(/[。！？.!?]$/u,'');
  const normalized=text.replace(/[０-９％．]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));
  const dates=[...normalized.toLowerCase().matchAll(periodCue)];
  const values=[...normalized.matchAll(figures)].filter(n=>!dates.some(d=>n.index>=d.index&&n.index<d.index+d[0].length));
  const timeline=values.length===0;
  const fields=timeline?dates:values;
  if(fields.length!==1)return null;
  const [n]=fields;
  const term=text.slice(n.index,n.index+n[0].length);
  const key=timeline?n[0].replace(/年$/,''):n[0].replaceAll(',','').match(/^\d+(?:\.\d+)?/)[0];
  const periods=new Set(timeline?[]:dates.map(d=>d[0]));
  const actions=new Set(events.flatMap((re,i)=>re.test(text)?[i]:[]));
  const basis=reportingBasis(text,dates);
  const names=new Set([...text.matchAll(/\b[A-Z][a-z]{2,}\b/g)].map(m=>m[0]).filter(w=>!stopWords.has(w.toLowerCase())));
  const words=roleWords(normalized.replace(periodCue,' ').replace(figures,' '));
  const head=timeline?null:nounHead(text.slice(0,n.index),text.slice(n.index+n[0].length));
  return {text,key,term,timeline,periods,actions,names,words,head,...basis};
}

function intersects(a,b){
  for(const x of a)if(b.has(x))return true;
  return false;
}
function uniqueCue(asked,other,own){
  for(const cue of asked)if(other.has(cue)&&!own.has(cue))return true;
  return false;
}

function compareSlots(q,own,other){
  if(q.timeline!==other.timeline||other.key===q.key)return;
  for(const field of ['prices','basis']){
    if(q[field]&&own[field]&&other[field]&&own[field]!==other[field]){
      if(q[field]===other[field])return field==='prices'?'number':'time';
      return;
    }
  }
  if(q.periods.size&&own.periods.size&&other.periods.size){
    if(uniqueCue(q.periods,own.periods,other.periods))return;
    if(uniqueCue(q.periods,other.periods,own.periods))return 'time';
  }
  const kind=q.timeline?'time':'number';
  if(q.actions.size&&own.actions.size&&other.actions.size){
    if(uniqueCue(q.actions,own.actions,other.actions))return;
    if(uniqueCue(q.actions,other.actions,own.actions))return kind;
  }
  if(own.names.size&&other.names.size){
    if(uniqueCue(q.names,own.names,other.names))return;
    if(uniqueCue(q.names,other.names,own.names)&&
       [...own.names].some(w=>!other.names.has(w)))return 'scope';
  }
  if(own.head&&other.head&&own.head!==other.head&&!partCue.test(own.text)&&
     q.head===other.head&&!q.words.has(own.head))return kind;
  if(uniqueCue(q.words,own.words,other.words))return;
  if(groupCue.test(q.text)&&groupCue.test(other.text)&&!groupCue.test(own.text))return 'scope';
  if(!uniqueCue(q.words,other.words,own.words))return;
  if(partCue.test(own.text))return overallCue.test(q.text)?'number':null;
  // Further labels must belong to a parallel pair. A bare shared subject
  // alone is weak evidence when the second slot is an elliptical sentence.
  if(intersects(own.words,other.words)&&[...own.words].some(w=>!other.words.has(w)))return kind;
}

// Two labels followed by two figures in the same order. Skip longer lists,
// competing labels in the draft, repeated figures and mixed units. Use
// original source spans for the hint rather than synthesizing a quotation.
function orderedPair(draft,source,lang){
  const marker=source.match(/分别|\brespectively\b/i);
  if(!marker||source.length>240||draft.length>240)return;
  const chinese=marker[0]==='分别';
  const before=source.slice(0,marker.index);
  const values=[...(chinese?source.slice(marker.index):before).matchAll(figures)]
    .filter(m=>!/[年月日]$/u.test(m[0]));
  if(values.length!==2)return;
  const [a,b]=values;
  const strip=m=>m[0].replace(/[\d.,\s]/g,'');
  if(strip(a)&&strip(b)&&strip(a)!==strip(b))return;
  const prefix=chinese?before:before.slice(0,a.index);
  const delimiter=chinese?/、|和|及|与/g:/\band\b/gi;
  const breaks=[...prefix.matchAll(delimiter)];
  if(breaks.length!==1)return;
  const [split]=breaks;
  const left=prefix.slice(0,split.index).trimEnd().split(/[，,；;]/).at(-1);
  const right=prefix.slice(split.index+split[0].length).trimStart().split(/[，,；;]/)[0];
  const words=s=>chinese?Array.from(s):s.split(/\s+/);
  const labels=[left,right].map((phrase,i)=>{
    const units=words(phrase);
    const min=chinese?2:1;
    for(let n=Math.min(units.length,chinese?10:4);n>=min;n--){
      const label=(i?units.slice(0,n):units.slice(-n)).join(chinese?'':' ');
      if(label.length<2||!phrase.includes(label)||!draft.includes(label)||(i?left:right).includes(label))continue;
      return label;
    }
  });
  const count=s=>s.match(/\d+(?:,\d{3})*(?:\.\d+)?/)[0].replaceAll(',','')
    .replace(/^(0+)(?=\d)/,'').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
  if(labels.filter(Boolean).length!==1||count(a[0])===count(b[0]))return;
  const i=labels[0]?0:1;
  const figuresInDraft=[...draft.matchAll(figures)].filter(m=>!/[年月日]$/u.test(m[0]));
  if(figuresInDraft.length!==1||count(figuresInDraft[0][0])!==count(values[1-i][0]))return;
  const term=figuresInDraft[0][0];
  const reason=lang.startsWith('en')
    ?'The order of the source list pairs “'+labels[i]+'” with “'+values[i][0]+'”. Check “'+term+'”.'
    :'按原文的列举顺序，“'+labels[i]+'”对应“'+values[i][0]+'”。请核对“'+term+'”。';
  return {kind:'number',reason,term};
}

export function checkBindings(draft,source,lang='zh'){
  if(typeof draft!=='string'||typeof source!=='string'||draft.length>1200||source.length>1200||draft===source||
     !/[\d０-９]/u.test(source)||!/[\d０-９]/u.test(draft))return null;
  const pair=orderedPair(draft,source,lang);
  if(pair)return pair;
  const parts=clauses(source);
  if(parts.length<2||parts.length>12)return null;
  const refs=parts.map(slot).filter(Boolean);
  if(refs.length<2)return null;
  for(const part of clauses(draft)){
    const q=slot(part);
    if(!q)continue;
    const matches=refs.filter(r=>r.timeline===q.timeline&&r.key===q.key);
    if(matches.length!==1)continue;
    const [own]=matches;
    if(own.text===q.text)continue;
    const competing=refs.map(r=>({r,kind:compareSlots(q,own,r)})).filter(e=>e.kind);
    if(competing.length!==1)continue;
    const [{kind,r}]=competing;
    if(r.text.length>90)continue;
    const reason=lang.startsWith('en')
      ?'Check “'+q.term+'” against “'+r.text+'”. The passage gives separate figures or dates.'
      :'同一句原文中还有“'+r.text+'”，请核对“'+q.term+'”对应的对象或时间。';
    return {kind,reason,term:q.term};
  }
  return null;
}
