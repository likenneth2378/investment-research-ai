import {checkBindings} from './bindings.mjs';
import {semanticChanges} from './semantics.mjs';
/**
 * Browser-local evidence retrieval. Statement offsets are UTF-16 offsets, exactly
 * as for String.slice. All scores are private retrieval weights, never verdicts.
 * No network, storage, interpolation of user text as markup or example branches.
 */
const rx = (s, re) => s.match(re)?.[0] || '';
const norm = s => s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const plain = s => norm(s).replace(/[\s。！？!?,，、"“”]+/gu,'').replace(/\.$/,'');
const uniq = xs => Array.from(new Set(xs));
const isZh = s => /\p{Script=Han}/u.test(s);
const stopped = new Set(('a an and for to the are be been as at by in of us that we is or was but on with they their it has have had any this our you its from them these those among would than only there about who year years percent people some over more than s').split(' '));

/** Newlines delimit independent passages. Respect English initials and decimals. */
function passages(text) {
  const out=[];
  let line=1;
  for(const part of text.matchAll(/[^\r\n]+|\r\n|[\r\n]/g)){
    const raw=part[0];
    if(/^[\r\n]/.test(raw)){line++;continue}
    let prev=0;
    function emit(stop) {
      const cut=raw.slice(prev,stop), s=cut.trim();
      if(s) {
        const start=part.index+prev+cut.length-cut.trimStart().length;
        out.push({start,end:start+s.length,text:s,line});
      }
      prev=stop;
    }
    for(const m of raw.matchAll(/[。！？!?；;]+[”’」』"']*|\.+["”’']*(?=\s|$)/gu)){
      const p=m.index;
      if(m[0][0]==='.' && /(?:\b[a-z]|\b(?:dr|mrs?|ms|fig|prof|vs|no|st|e\.g|i\.e|inc|ltd))$/i.test(raw.slice(Math.max(0,p-10),p)))continue;
      emit(p+m[0].length);
    }
    emit(raw.length);
  }
  return out;
}

const metrics=[
  ['attendance',/参会人数|与会者|到场人数|attendance|attendees?|attended/i],
  ['questionnaire',/问卷|questionnaires?/i],
  ['sample',/样本|受试者|参与者|访问了?\d|调查了?\d|受访人数|participants?|sample|surveyed|respondent count/i],
  ['patent',/专利|\bpatents?\b/i],
  ['revenue',/营收|营业收入|revenue/i],['profit',/利润|profits?/i],
  ['staff',/员工|雇员|职工|职员|headcount|employees?|staff/i],
  ['user',/用户|users?|subscribers?/i],['sales',/销量|销售额|\bsales\b/i],
  ['market',/市场规模|market size/i],['share',/市场份额|market share/i],
  ['project',/项目|projects?/i],['customer',/客户|clients?|customers?/i],
  ['growth',/增速|增长率|增长了?|growth|increase[ds]?/i],
  ['study',/研究|调查|survey|research|stud(y|ies)/i],
  ['rate',/比例|百分比|\brate\b|proportion|share/i]
];
const attr=/[各该本]?(?:主办方|参展商|运营方|供应商|当事人|校长|市长|总裁|公司|企业|集团|机构|管理层|高管|董事会|员工代表|团队|项目方|研究人员|作者|厂商|校方|实验室|发言人|负责人|受访者|研究者|专家|品牌方|投资方|官方|教授|学者|研究院)(?:曾|方面|公开|自己)?(?:称|自称|宣称|声称|表明|表示|指出|介绍|认为|预计|透露|披露|宣布)|据.{0,15}?(?:报道|消息|披露|透露|说法|表示|称)|据悉|声称|自称|宣称|坦言|\b(?:according to|reportedly|claim(?:s|ed)?|said|say(?:s)?|believe[sd]?|assert(?:s|ed)?|announce(?:s|d)?|reported that)\b/i;
const attrAlt=/推测|估计|主张|声称|表示|声称|认为|称|披露|指出|宣布|报道|转述|据|提到|提及|写道|报告显示|报告中|所述|预计|介绍|采访|透露|消息|来自|\b(?:reports?|reported|suggested|notes?|mentions?|states?|believes?|said|says?|claims?|according|announced|disclosed|expects?|estimates?)\b/i;
const possibility=/或将|有望|预计|预估|计划|目标|预定|拟于|拟在|拟将|预测|可能|有意向|或可|或有|据估计|尚在规划|希望|打算|准备|力争|或许|意向|将于|\b(?:may(?!\s+\d|\s+(?:to|through|and)\s+)|due to (?:open|reopen|begin|start)|scheduled to|set to|suggests?|might|could|would|plans?|intends?|proposed|estimates?|predict(?:s|ed)?|will|targets?|expects?|forecasts?|expected|planned|estimated|projected|potential(?:ly)?|possible|possibly|intend(?:s|ed)?|aims?|hopes?|likely)\b/i;
const achieved=/已(?:经|正式|确定|达成|实现|完成|达到|达|推出|发布|取得|成为)|实现了|实际(?:值|收入|完成)|确认完成|正式发布|\b(?:already|guaranteed|opened|earned|achieved|realized|completed|launched|fulfilled|reached|has become)\b/i;
const neg=/尚未|没有|并未|未曾|未增长|未下降|未提升|未提高|未能|未获|未达|并非|不会|否认|不能|无法|未实现|未完成|不存在|不支持|未发现|未证实|未批准|不意味着|不代表|未正式|不接受|不在.{0,6}范围|未找到|未取得|未通过|不包含|不包括|禁止|不允许|未见|不得|不含|不具备|未公布|未披露|未授权|未经批准|\b(?:not|never|no|unavailable|ineligible|fell short|failed|without|denie[sd]|failed to|cannot|hasn't|isn't|wasn't|didn't)\b/i;
const restricted=/仅限(?:于)?[^，。；,.;\n]{1,20}|只覆盖[^，。；,.;]{1,18}|城市居民|城镇居民|农村居民|在校学生|受访(?:者|居民|学生|人群)|样本中|样本内|调查对象|受试者|参与调查|特定(?:实验|测试)|测试环境|实验条件|实验室条件|测试条件|未经审计|内部测试|小范围|部分受访|\b(?:urban residents|rural residents|respondents?|survey participants|restricted to|limited to|sampled|interviewees?|test environment|laboratory conditions|unaudited|only among)\b/i;
const broad=/全国|全体|全民|所有|全部|全球|全平台|每个人|一切|普遍|人人|人均|整个|任何|\b(?:nationally|nationwide|all|every(?:one|body)?(?!\s+(?:day|week|month|year|hour|minute)\b)|worldwide|entire|general population|whole country)\b/i;
const age=/(?:\d{1,3}\s*(?:至|到|[-–—~～]|to)\s*\d{1,3}\s*[- ]?(?:周?岁|years?(?:[- ]olds?)?)|\d{1,3}\s*岁(?:及以上|以上|以下|以内|以下人群)?|(?:aged?|ages?|under|over)\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?)/i;
const audience=/未成年人|成年人|中学生|小学生|大学生|女性|男性|老年人|青少年|青年人|儿童|学生|毕业生|一线城市|非一线城市|成年人|老年群体|(?:城市|城镇|农村)居民|\b(?:adults?|students?|children|women|men|girls?|boys?|teens?|graduates?|teenagers?|seniors?|urban residents?|rural residents?)\b/i;
const ageKey=s=>s.replace(/(?:至|到|[-–—~～]|to)/gi,'-').replace(/[\s岁]/g,'');
const sharedAge=(a,b)=>ageKey(a)===ageKey(b);
const constraints=/未经审计|在[^，。]{1,14}(?:环境下|条件下|范围内)|[^，。]{1,8}(?:环境下|条件下)|安静环境|嘈杂环境|初步(?:结果|测试|发现|研究)|(?:特定|限定|实验室)(?:模型|场景|条件|环境)|仅限(?:于)?[^，。]{1,12}|限定于[^，。]{1,12}|\b(?:unaudited|preliminary|(?:in|under|during) (?:an? |the )?(?:[a-z-]{2,22} ){1,4}(?:conditions|settings?|environments?|tests?)|test conditions|laboratory conditions|quiet conditions|limited to|restricted to|controlled environment)\b/i;
const month=/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i;
const timing=/\bQ[1-4]\b|\d{1,2}月/i;
const relativeDate=/昨日|今日|明日|昨天|今天|明天|去年|今年|明年|上月|本月|下月|\b(?:yesterday|today|tomorrow|(?:last|this|next) (?:month|year|week))\b/i;
const entity=/^(?:[\u4e00-\u9fff]{2,10}?(?:公司|集团|大学|研究院|研究所)|(?:[A-Z][a-zA-Z]* ){1,3}(?:Inc|Corp|Labs|Ltd|University|Laboratory)\b)/;
const yearly=/(?<!\d)(?:19|20)\d{2}(?!\d|人|名|家|件|条|人次|本|份|元|吨)(?:年(?:\d{1,2}月(?:\d{1,2}日)?)?|\s*Q[1-4])?/i;
const ownership=/拥有|持有|享有|取得.{0,8}著作权|独家.{1,4}权|独有|自有|获授权|已授权|已获批|独立开发|自主研发|取得.{0,6}专利|\b(?:owns?|owned|ownership|holds?|granted|approved|independently developed)\b/i;
const association=/涉及|展示许可|非独家|许可使用|合作开发|共同研发|申请中|联合研发|正在申请|处于申请|尚未授权|关联|专利申请|参与开发|\b(?:involves?|licensed|licensing|included|jointly|pending|applied for|related to|co-developed|associated with)\b/i;
const independent=/独立(?:的)?(?:证据|来源|报道|研究|调查|验证|证实|数据)|相互印证|独立核实|独立测量|独立采集|独立收集|独立抽样|交叉验证|一致证实|分别证实|共同证实|\b(?:independent(?:ly)?|separately collected|corroborat(?:e|ed|es|ion))\b/i;
const cause=/必然使|证明|证实|能够延长|导致|引发|造成|促使|带来|使得|归因于|源于|因而|原因是|是.{1,12}的原因|提高了|降低了|\b(?:demonstrated|proved|made|causes?|caused|causation|led to|drives?|results? in|improve[sd]?|increase[sd]?|lower[sd]?|decrease[sd]?|responsible for|because)\b/i;
const correlation=/越多|越少|观察到|相关|关联|关系|相关性|伴随|同时上升|\b(?:correlat\w*|association|associated|linked|links?)\b/i;
const preference=/最喜欢|更?喜欢|偏好|最爱|首选|最常用|优先选择|更青睐|最受欢迎|\b(?:like[sd]?|prefer\w*|favo[u]?rites?|first choice|most popular|most often)\b/i;
const frequency=[
  /每个工作日|每个周末|每天|每日|天天|一天[一两三四五六七八九十\d]次|\b(?:daily|nightly|every night|each night|every day|each day|per day|once a day)\b/i,
  /每周(?![一二三四五六日天])|每星期|每个星期|每礼拜|一周[一两三四五六七八九十\d]次|\b(?:weekly|every week|each week|per week|once a week)\b/i,
  /每月|每个月|\b(?:monthly|every month|each month|per month|once a month)\b/i,
  /每年|每年度|年费|\b(?:annually|every year|each year|per year|once a year)\b/i,
  /经常|定期|常常|频繁|习惯性|\b(?:often|regularly|frequently|habitually)\b/i
];
const partial=/其中|当中|包括|包含|其余|仅有|共有.{0,8}之中|\b(?:including|of which|of whom|among them|out of)\b/i;
const currencies=[['usd',/美元|美金|US\$|USD|\$/i],['eur',/欧元|EUR|€/i],['gbp',/英镑|GBP|£/i],['cny',/人民币|元|RMB|CNY|¥/i]];
const units=[['ms',/毫秒|milliseconds?\b|\bms\b/i],['sec',/秒|seconds?\b/i],['minute',/分钟|minutes?\b/i],['hours',/小时|hours?\b/i],['pp',/个百分点|percentage points?\b|\bpp\b/i],['%',/%|percent\b/i],
  ['people',/人|名|位|participants?|respondents?|people|persons?|users?|employees?|customers?/i],
  ['cases',/例|cases?\b/i],['items',/项|patents?|projects?/i],['instances',/个|家|台|本|份/i],
  ['litres',/升|lit(?:er|re)s?\b/i],['gal',/加仑|gallons?\b/i],['tonnes',/吨|tonnes?\b/i],
  ['cm',/厘米|centimet(?:er|re)s?\b|\bcm\b/i],['km',/千米|公里|kilomet(?:er|re)s?\b|\bkm\b/i],['miles',/英里|miles?\b/i],['m',/米|met(?:er|re)s?\b/i],
  ['kg',/公斤|千克|\bkg\b/i],['years',/岁|\byears? old\b/i]];
const unitName=s=>[...currencies,...units].find(([,r])=>r.test(s))?.[0]||'';
const amountPattern=/(?:USD|RMB|CNY|EUR|GBP|US\$|[$¥€£]|人民币|美元|欧元|英镑)?[ \t]{0,5}[+-]?\d+(?:,\d{3})*(?:\.\d+)?[ \t]{0,5}(?:万亿|亿|万|千(?!米|克)|billion\b|million\b|thousand\b|trillion\b)?[ \t]{0,5}(?:milliseconds?\b|seconds?\b|minutes?\b|hours?\b|毫秒|秒|分钟|小时|个百分点|percentage points?\b|pp\b|percent\b|%|美元|人民币|欧元|英镑|人|名|项|位|例|个|家|台|本|份|公斤|千克|岁|元|年|月|日|kg\b|升|吨|加仑|公里|千米|英里|厘米|米|kilomet(?:er|re)s?\b|centimet(?:er|re)s?\b|cm\b|lit(?:er|re)s?\b|gallons?\b|tonnes?\b|km\b|met(?:er|re)s?\b|miles?\b|years? old\b|participants?\b|respondents?\b|people\b|persons?\b|users?\b|projects?\b|employees?\b|customers?\b|cases?\b|patents?\b|USD|EUR|GBP|CNY|RMB)?/gi;
const scales={'万亿':12,'亿':8,'万':4,'千':3,trillion:12,billion:9,million:6,thousand:3};
function decimal(n,k) {
  const raw=n.replace(/[+,-]/g,'').split('.');
  const digits=raw.join('').replace(/^0+/,'');
  if(!digits)return '0';
  const sig=digits.replace(/0+$/,'');
  return (n.startsWith('-')?'-':'')+sig+'e'+(k-(raw[1]?.length||0)+digits.length-sig.length);
}
function amounts(raw) {
  const s=raw.replace(/[０-９％．，]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));
  const out=[];
  for(const m of s.matchAll(amountPattern)){
    const q=m[0].trim(), n=rx(q,/[+-]?\d+(?:,\d{3})*(?:\.\d+)?/);
    if(/Q$/i.test(s.slice(Math.max(m.index-1,0),m.index))&&/^\d$/.test(q))continue;
    if(/^[0-9]{1,2}$/.test(q)&&new RegExp('^\\s*'+month.source,'i').test(s.slice(m.index+m[0].length,m.index+m[0].length+15)))continue;
    if(/[年月日岁]$/.test(q)||/^(?:19|20)\d{2}$/.test(q))continue;
    const pos=m.index+m[0].indexOf(q);
    if(/^[+-]?\d{1,3}$/.test(q)&&(/^\s*(?:至|到|[-–—~]|to)\s*\d{1,3}\s*(?:岁|years? old)/i.test(s.slice(pos+q.length,pos+q.length+24))||/(?:ages?|aged|under|over|[-–—~])\s*$/i.test(s.slice(Math.max(0,pos-12),pos))))continue;
    const scale=rx(q,/万亿|亿|万|千(?!米|克)|billion|million|trillion|thousand/i).toLowerCase();
    out.push({raw:raw.slice(pos,pos+q.length),pos,value:decimal(n,scales[scale]||0),unit:unitName(q),partial:partial.test(s.slice(Math.max(0,pos-19),pos).split(/[，,;；]/).at(-1))});
  }
  return out;
}
function tokens(s) {
  const set=new Set();
  for (const m of s.matchAll(/[\p{Script=Han}]+|[a-z]+(?:-[a-z]+)?|\d+(?:\.\d+)?%?/gu)){
    const w=m[0];
    if(month.test(w)||w==='one'||w==='year'||/^(?:每[周月日年]|[一二三四五六七八九十]次)$/.test(w))continue;
    if(isZh(w)){
      for(let i=0;i<w.length-1;i++){const gram=w.slice(i,i+2);if(!/^(?:每[周月日年]|[一二三四五六七八九十]次)$/.test(gram))set.add(gram)};
    } else if(/^\d/.test(w))set.add('#'+w);
    else if(w.length>=2&&!stopped.has(w))set.add(w.length>4?w.replace(/(?:es|ed|s)$/,''):w);
  }
  return set;
}
function info(seg) {
  const s=norm(seg.text);
  const nums=amounts(seg.text);
  const kinds=metrics.filter(([,r])=>r.test(s)).map(([k])=>k);
  const terms=tokens(s);
  for(const k of kinds)terms.add(':'+k);
  return {...seg,s,terms,nums,kinds,year:rx(s,yearly),age:rx(s,age),group:rx(s,audience)};
}
function indexSources(sources) {
  const all=[],byToken=new Map();
  for(let i=0;i<sources.length;i++){
    const rows=passages(sources[i].text);
    const replaces=rows.some(p=>/明确取代|以本通知为准|原通知作废|替代此前|\bsupersedes? (?:the |all )?(?:previous|original|earlier|prior|[a-z]+ (?:notice|prospectus|edition|policy))\b/i.test(p.text));
    for(const segment of rows) {
      const r=info({...segment,source:i,id:all.length,replaces});
      all.push(r);
      for(const tok of r.terms) {
        if(!byToken.has(tok))byToken.set(tok,[]);
        byToken.get(tok).push(r.id);
      }
    }
  }
  return {all,byToken};
}
const concept=x=>x.startsWith(':');
const number=x=>x.startsWith('#');
function rank(query,index) {
  const {all,byToken}=index;
  const keys=Array.from(query.terms,k=>[k,byToken.get(k)]).filter(x=>x[1]);
  keys.sort((a,b)=>a[1].length-b[1].length);
  const pool=new Map();
  for (const [k,bucket] of keys.slice(0,96)){
    const wt=(1+Math.log((all.length+1)/(bucket.length+1)))*(number(k) ? .66 : concept(k) ? 1.25 : 1);
    // Limit fan-out of repetitive terms, but still score rarer candidates.
    for(const id of bucket){
      if(bucket.length>2000&&pool.size>=2000&&!pool.has(id))break;
      let v=pool.get(id);
      if(!v){v={r:all[id],hit:0,numeric:0,tag:0,score:0};pool.set(id,v)}
      if(number(k))v.numeric++;else if(concept(k))v.tag++;else v.hit++;
      v.score+=wt;
    }
  }
  const candidates=[];
  for(const {r,hit,numeric,tag,score} of pool.values()){
    if(!hit&&!tag&&r.s!==query.s)continue;
    // Two or three adjacent bigrams on a shared proper noun alone are weak.
    if (!numeric&&!tag&&hit<=3&&query.s!==r.s&&isZh(query.s)&&isZh(r.s)
      &&query.terms.size>=10&&r.terms.size>=9&&hit/Math.min(query.terms.size,r.terms.size)<.31)continue;
    if(hit<2&&!numeric&&!tag&&r.s!==query.s)continue;
    if(!hit&&tag===1&&!numeric&&query.s!==r.s)continue;
    if(!tag&&!numeric&&hit<=4&&query.terms.size>=11&&r.terms.size>=10&&isZh(query.s)){
      const common=[...query.terms].filter(k=>r.terms.has(k));
      if(common.length && common.every((term,i)=>i===0||term[0]===common[i-1].at(-1)))continue;
    }
    if(r.s!==query.s&&hit<=1&&numeric===0&&tag===1&&query.kinds.length===1&&query.kinds[0]==='study')continue;
    let v=score/Math.sqrt(5+r.terms.size);
    if(r.age&&!sharedAge(query.age,r.age))v*=.58;
    if(query.age&&sharedAge(r.age,query.age))v*=1.7;
    if(query.group&&r.group&&query.group!==r.group)v*=.69;
    if(query.year&&r.year&&query.year!==r.year)v*=.83;
    if(query.nums.some(n=>n.unit&&r.nums.some(x=>x.unit===n.unit)))v*=1.18;
    if(query.nums.length&&broad.test(query.s)&&restricted.test(r.s)){
      const follow=neighbor(index,r,1);
      if(follow&&constraints.test(follow.s))v*=1.5;
    }
    if(rx(query.s,attrAlt)&&rx(r.s,attrAlt)&&/报道|reports?/i.test(query.s))v*=1.15;
    for(const cue of [/桌面版|desktop/i,/移动版|mobile/i,/正式版|最终|final/i,/草案|draft/i,/测试集|test set/i,/验证集|validation set/i])if(cue.test(query.s)&&cue.test(r.s))v*=2;
    // An exact date can point to the old version of a notice. Only boost an
    // explicitly superseding document when the draft requests a revision.
    if(r.replaces&&/修订|更正|新版|更新后|\b(?:revised|updated|amended|corrected)\b/i.test(query.s)&&hit>=2)v*=2.5;
    if(query.s===r.s)v+=20;
    candidates.push({r,v});
  }
  candidates.sort((x,y)=>y.v-x.v||x.r.id-y.r.id);
  return candidates.slice(0,8).map(x=>x.r);
}
function neighbor(index,r,delta){
  const n=index.all[r.id+delta];
  return n&&n.source===r.source&&Math.abs(r.line-n.line)<=1?n:null;
}
function isBreakdown(r){
  return Boolean(r?.age||/^(?:其中|而|相比之下|在.{1,12}中|of (?:those|these|whom)|among|for those|by comparison)/i.test(r?.s||'')||/这一比例|这一数字|该比例|this (?:figure|share|rate)/i.test(r?.s||''));
}
function sameMeasure(a,b){
  return a.value===b.value&&(!a.unit||!b.unit||a.unit===b.unit);
}
function basis(r){
  return r.s.replace(/[+-]?\d+(?:,\d{3})*(?:\.\d+)?/g,'#').replace(/[\s，。.,!]+/g,'');
}
function findConflict(q,main,ranks) {
  if(main.nums.length!==1||!q.nums.length)return;
  const [a]=main.nums;

  return ranks.find(r=>r!==main&&r.source!==main.source&&
    r.nums.length===1&&r.nums[0].unit===a.unit&&r.nums[0].value!==a.value&&
    r.year===main.year&&r.age===main.age&&rx(r.s,timing)===rx(main.s,timing)&&
    (basis(r)===basis(main)||(a.unit&&main.kinds.some(k=>['attendance','sample','questionnaire'].includes(k)&&r.kinds.includes(k))&&[...r.terms].filter(token=>!number(token)&&!concept(token)&&main.terms.has(token)).length>=2)));
}
function chooseNumber(row,y) {
  const nums=row.nums;
  if(!nums.length)return;
  const unitCandidates=nums.filter(x=>x.unit===y.unit);
  const pool=unitCandidates.length?unitCandidates:nums;
  const roles=pool.filter(x=>x.partial===y.partial);
  const best=roles.length?roles:pool;
  return best.find(x=>x.value===y.value)||best[0];
}
// Compare simple two-value deltas without floating point subtraction.
// Reject unrelated measurements and unbounded numeric inputs.
function derived(q,peers,y){
  if(q.nums.length!==1||!/(?:从|提升|提高|增长|下降|上升|降低|减少|相对|相差|增加|比.{0,20}[高低多少]|回收率|变化率|下降率|\b(?:fell|rose|increased|decreased|dropped|improved|changed|more|fewer|relative|rate)\b)/i.test(q.s))return;
  const values=peers.slice(0,4).flatMap(r=>r.nums.slice(0,4).map(x=>({x,r})));
  const abs=n=>n<0n?-n:n;
  const valid=(v)=>v.value.length<=48;
  if(!valid(y))return;
  let mismatch;
  for(const a of values)for(const b of values){
    if(a===b||!valid(a.x)||!valid(b.x)||a.x.unit!==b.x.unit||a.x.value===b.x.value)continue;
    if(a.r===b.r&&a.x.pos>b.x.pos)continue;
    if(a.r!==b.r&&!a.r.kinds.some(k=>b.r.kinds.includes(k)))continue;
    const parsed=[a.x,b.x,y].map(n=>n.value.split('e'));
    const power=Math.min(...parsed.map(([,e])=>Number(e||0)),0);
    if(power < -48)continue;
    const [x1,x2,z]=parsed.map(([n,e])=>BigInt(n)*10n**BigInt(Number(e||0)-power));
    const scale=10n**BigInt(-power);
    const delta=abs(x2-x1);
    let ok=false;
    if(y.unit==='%'){
      if(/回收率|response rate/i.test(q.s))ok=x2*100n*scale===x1*z;
      else ok=delta*100n*scale===x1*abs(z);
      if(!ok&&delta===abs(z)&&a.x.unit==='%')mismatch={a,b,unit:true};
    }else if(y.unit==='pp')ok=a.x.unit==='%'&&delta===abs(z);
    else ok=delta===abs(z)&&(!a.x.unit||!y.unit||a.x.unit===y.unit);
    if(ok)return {a,b,unit:false};
  }
  return mismatch;
}
function issueFactory(record) {
  return (kind,reason,term='',sourceTerm='')=>{
    if(record.issues.some(f=>f.kind===kind))return;
    const issue={kind,reason};
    if(term&&record.text.includes(term))issue.term=term;
    if(sourceTerm&&record.evidence.some(e=>e.text.includes(sourceTerm)))issue.sourceTerm=sourceTerm;
    record.issues.push(issue);
  };
}
function preservesLimit(d,s,qualifier){
  const size=s.match(/(?:fewer|more|less) than [\w-]+ [\w-]+/i)?.[0];
  if(size&&norm(d).includes(norm(size)))return true;
  const limit=(qualifier||s).match(/(?:仅限于?|只覆盖|限定于)([^，。,.;；\n]{2,24})/);
  if(limit&&d.includes(limit[1]))return true;
  const condition=s.match(/(?:在|^)([^，。]{2,10})(?:环境|条件)下/);
  if(condition&&d.includes(condition[1]+'时'))return true;
  if(/limited to|restricted to/i.test(s)&&/\bonly\b/i.test(d)){
    const group=s.split(/(?:limited|restricted) to /i)[1]?.split(/[.,;]/)[0];
    if(group&&norm(d).includes(norm(group)))return true;
  }
  return false;
}
function compare(q,ranks,index,lang,prev) {
  const t=(z,e)=>lang.startsWith('en')?e:z;
  const {text,start,end}=q;
  const rec={start,end,text,evidence:[],issues:[]};
  const add=issueFactory(rec);
  const used=new Set();
  function cite(r) {
    if(!r||used.has(r.id)||rec.evidence.length>=4)return;
    used.add(r.id);
    rec.evidence.push({source:r.source,line:r.line,text:r.text});
  }
  const d=q.text;
  const main=ranks[0];
  if(independent.test(d)&&!ranks.some(r=>independent.test(r.s))&&index.all.length){
    add('independence',t('不同材料可能沿用同一份数据，现有片段未交代独立来源。','Different documents may share an origin. Check whether their evidence is independent.'),rx(d,independent));
  }
  if(!main){
    if(rec.issues.length){
      for(const r of prev.slice(0,2))cite(r);
      for(const r of prev.slice(0,2)){
        const other=index.all.find(o=>o.source!==r.source&&r.nums.some(x=>o.nums.some(y=>sameMeasure(x,y)))&&[...r.terms].filter(k=>!number(k)&&o.terms.has(k)).length>=2);
        cite(other);
      }
    }
    return rec;
  }
  cite(main);
  const prior=neighbor(index,main,-1),next=neighbor(index,main,1);
  const child=[next,prior,...ranks.slice(1)].find(r=>r&&isBreakdown(r)&&r.source===main.source&&
      (Math.abs(main.id-r.id)<=1||r.age)&&q.nums.some(y=>r.nums.some(x=>sameMeasure(x,y))))||null;
  const limiting=next&&/^(?:本(?:次|项|调|研)|调查|研究|样本|数据|这些|仅|该|但|注意|结果|the |this |these |only |however|sample|note|we )/i.test(next.s)&&
    /仅限|限于|只覆盖|不代表|局限|排除|受限|调查范围|限定|限于|实验条件|未能|尚未|restricted to|limited to|only|not representative|not yet/i.test(next.s)?next:null;
  const lead=prior&&(/[:：]$/.test(prior.s)||isBreakdown(main)||/^(?:该|上述|其|这一|this |the result|of (?:these|those))/i.test(main.s))?prior:null;
  const conflict=findConflict(q,main,ranks);
  if(conflict){
    cite(conflict);
    const a=main.nums[0].raw,b=conflict.nums[0].raw;
    if(/漏算|更正|误报|corrected|typo/i.test(d)||![main,conflict].every(r=>q.nums.some(n=>sameMeasure(n,r.nums[0]))))
      add('conflict',t('两份材料分别写了 '+a+' 和 '+b+'，请核对版本和统计口径。','Sources report '+a+' and '+b+'. Check the versions and definitions.'),q.nums.find(n=>[main,conflict].some(r=>sameMeasure(n,r.nums[0])))?.raw);
  }
  cite(lead);cite(limiting);
  if(independent.test(d))for(const r of prev)cite(r);
  const s=main.text, qualifier=limiting?.text||'';
  const exact=plain(s)===plain(d);
  if(exact)return rec;

  const scoped=rx(qualifier,restricted)||rx(s,constraints)||rx(s,restricted);
  const group=main.age||main.group;
  const subset=child&&q.nums.find(y=>child.nums.some(x=>sameMeasure(x,y))&&!main.nums.some(x=>sameMeasure(x,y)));
  const draftAge=q.age;
  const wide=rx(d,broad);
  const wrongSubset=subset&&!draftAge&&(child.age||child.group||/这一比例|该比例|this (?:figure|share)/i.test(child.s))&&(!q.group||q.group!==child.group||child.age);
  if(wrongSubset) {
    cite(child);
    const who=child.age||child.group;
    add('scope',who?t(subset.raw+' 对应“'+who+'”这一组，请核对适用人群。',subset.raw+' applies to the “'+who+'” group. Check who is covered.'):t('这个数值出现在分组说明中，请核对能否代表整体。','This number occurs in a subgroup description. Check the population.'),subset.raw);
  } else if(!neg.test(d)&&!preservesLimit(d,s,qualifier)&&((wide&&scoped&&!s.includes(wide))||
      (main.age&&!sharedAge(main.age,draftAge)&&!q.s.includes(main.age)&&!(main.nums.filter(n=>n.unit==='%').length>1&&q.nums.some(n=>sameMeasure(main.nums.find(a=>a.unit==='%'),n))))||
      (!draftAge&&q.group&&main.group&&q.group!==main.group&&q.nums.length)||
      (/仅限|只覆盖|restricted to|limited to/i.test(s+' '+qualifier)&&q.nums.length&&!restricted.test(d)&&!/(?:此次|这次|本次)调查中|in (?:this|the) survey/i.test(d)))){
    const basis=rx(qualifier,/(?:restricted|limited) to [^.,;\n]{1,45}/i)||rx(qualifier,restricted)||rx(s,constraints)||group||scoped;
    add('scope',t('原文写的是“'+basis+'”，请核对适用范围。','The source specifies “'+basis+'”. Check the population or conditions.'),wide||rx(d,age)||rx(d,audience)||q.nums[0]?.raw);
  }
  if(!preservesLimit(d,s,qualifier)&&constraints.test(s)&&!constraints.test(d)&&!restricted.test(d)&&!/(城市|农村|受访)/.test(d))
    add('scope',t('请保留原文的适用条件“'+rx(s,constraints)+'”。','Check the limiting condition “'+rx(s,constraints)+'”.'));
  const name=rx(d,entity),owner=rx(s,entity);
  if(name&&owner&&name!==owner&&!/^(?:该|本|据|截至|目前|上述|下属|旗下|全资)/.test(name)&&!s.includes(name)&&!d.includes(owner))
    add('other',t('原句的主体为“'+owner+'”，请核对归属对象。','The source names “'+owner+'”. Check the entity.'),name);
  const measures=['revenue','profit','share','market','staff','customer','user'];
  const mSource=main.kinds.filter(k=>measures.includes(k)),mDraft=q.kinds.filter(k=>measures.includes(k));
  if(mSource.length===1&&mDraft.length===1&&mSource[0]!==mDraft[0]&&q.nums.length&&main.nums.length)
    add('other',t('材料与稿件中的指标名称不同，相同数字未必对应同一事项。','Metric names differ. Check whether the same number measures the same thing.'),rx(d,metrics.find(([k])=>k===mDraft[0])[1]));
  if(relativeDate.test(d)&&relativeDate.test(s)&&!norm(s).includes(norm(rx(d,relativeDate))))
    add('time',t('原文使用“'+rx(s,relativeDate)+'”，请核对时间。','The passage uses “'+rx(s,relativeDate)+'”. Check the period.'),rx(d,relativeDate));
  const oppositeNoise=(/安静|静音|quiet|silent/i.test(d)&&/嘈杂|噪声|noisy/i.test(s))||(/安静|静音|quiet|silent/i.test(s)&&/嘈杂|噪声|noisy/i.test(d));
  if(oppositeNoise)add('scope',t('测试环境发生变化，指标可能不再适用。','Check the change in acoustic conditions.'),rx(d,/安静|静音|嘈杂|噪声|quiet|silent|noisy/i));
  if(!neg.test(s)&&/未增长|未下降|未提升|尚未完成|未提高|never|did not/i.test(d)&&!possibility.test(s))
    add('negation',t('稿件新增否定表述，请对照原句确认。','The draft introduces a negation. Check the passage.'),rx(d,neg));
  if(prior&&/^\s*(?:in those|of those|these|those|其中|在此|这些)/i.test(s)&&
      /单一|仅在|\b(?:single|one|only|limited to)\b/i.test(prior.text)&&/全国|全球|\b(?:across the country|nationwide|worldwide)\b/i.test(d)){
    cite(prior);add('scope',t('上一句限定了调查范围，请核对样本。','Check the sampling restriction in the preceding sentence.'),rx(d,/全国|全球|across the country|nationwide|worldwide/i));
  }
  if(next&&q.nums.length===1&&main.nums.length===1&&sameMeasure(q.nums[0],main.nums[0])&&
      !next.nums.some(x=>sameMeasure(q.nums[0],x))){
    const setting=d.match(/(?:\b(?:in|at|under|on) (?:the )?(?:[a-z-]+ ){1,2}(?:mode|brightness|temperature|setting|speed|load|soil|power|pressure|resolution)\b|(?:在|处于)[^，。]{2,12}(?:模式|亮度|温度|压力|分辨率|速度))/i)?.[0];
    if(setting&&next.s.includes(norm(setting))&&!main.s.includes(norm(setting))){
      cite(next);add('scope',t('稿件里的条件出现在下一句，请核对它对应的数值。','The draft uses a condition from the next sentence. Check its measurement.'),setting);
    }
  }
  if(!neg.test(d)&&next&&neg.test(next.text)&&/(?:does not include|不包括|不支持|未公布|未披露|未发布|未测量|not measured)/i.test(next.text)){
    const blocked=next.text.split(/(?:does not include|不包括|不支持|未公布|未披露|未发布|未测量|not measured)/i);
    const matches=(v)=>[...tokens(norm(v))].filter(k=>q.terms.has(k)&&!main.terms.has(k)).length;
    const added=/(?:包括|支持|公布|发布|披露|测量|\b(?:includes?|reported|measured)\b)/i;
    if(added.test(d)&&(matches(blocked[1])>=2||matches(blocked[0])>=2)){
      cite(next);add('negation',t('下一句含有否定或例外，请核对具体对象。','The following sentence contains a denial or exception. Check which object it concerns.'),rx(d,added));
    }
  }
  const peers=Array.from(new Set([main,...ranks.slice(1,4),prior,next].filter(Boolean)));
  function cue(kind,re,opposite,z,en){
    if(opposite.test(d))return;
    const r=peers.find(x=>opposite.test(x.s));
    if(r&&re.test(d)){cite(r);add(kind,t(z,en),rx(d,re))}
  }
  cue('scope',/全平台|所有平台|all platforms/i,/桌面版|移动版|desktop only|mobile only/i,'材料按平台区分了功能，请逐个平台核对。','Check differences between platforms.');
  cue('scope',/测试集|test set/i,/验证集|validation set/i,'测试集与验证集的指标不可混用。','Check whether the value refers to validation or testing.');
  if(!/(?:新增|新签|增加|new subscribers|added)/i.test(s)&&!/截至|累计|期末|年底|at the end of|as of/i.test(s))
    cue('scope',/新增|当期新增|new subscribers|added/i,/累计|at the end of/i,'期末总数不等于当期新增量。','A closing total need not equal new additions.');
  cue('time',/当月|单月|monthly/i,/累计|cumulative/i,'请区分累计值与本月新增。','Distinguish a cumulative figure from a monthly figure.');
  cue('negation',/开启|打开|turned on|enabled/i,/关闭|turned off|disabled/i,'请复核功能开启和关闭时的条件。','Check whether the feature was enabled or disabled.');
  cue('negation',/无须|无需|不需|without reservation/i,/(?<!无)须.{0,4}预约|requires? booking/i,'请确认预约要求是否已经取消。','Check whether a reservation is still required.');
  cue('negation',/绝不|永不|never/i,/默认|by default/i,'默认设置未必适用于所有设置。','A default setting need not apply to every configuration.');
  cue('ownership',/拥有|独家|取得.{0,18}权|acquired ownership/i,/非独家|许可|licensed/i,'请核对使用许可与所有权、独家权的区别。','Check the difference between a licence and ownership.');
  cue('preference',/主动要求|主动提出|independently requested/i,/提示后|when prompted/i,'请区分主动提出需求与经提示后愿意试用。','Distinguish spontaneous requests from prompted interest.');
  cue('unit',/每分钟|per minute/i,/每秒|per second/i,'请区分每秒与每分钟。','Check the rate per minute versus per second.');
  if(/全部用于|全用于|all used for/i.test(d)&&next&&partial.test(next.s)){
    cite(next);add('number',t('原文列出了不同用途的子集，请复核总数。','The source breaks the total down by use.'),rx(d,/全部|全用|all/i));
  }
  if(/有效|valid/i.test(d)&&main.nums.length>1&&/有效|valid/i.test(s)&&q.nums.length===1&&
     main.nums.some(x=>!x.partial&&sameMeasure(x,q.nums[0]))&&/(?:其中|including).{0,8}(?:有效|valid)/i.test(s))
    add('scope',t('请区分回收总量和其中的有效数量。','Check the valid subset against the total.'),q.nums[0].raw);
  if(wide){
    const limited=peers.find(r=>/仅限|限制|restricted to|limited to|limits? .{0,50} to|volunteers|interviewed/i.test(r.s));
    if(limited&&!broad.test(limited.s)){cite(limited);add('scope',t('请核对材料对适用对象的限定。','Check the restrictions on who is covered.'),wide)}
  }
  // A following sentence may report completions separately from intake.
  const inputAction=/(?:接收|收到|送来|受理|收集|\b(?:took in|received|accepted|collected|submitted)\b)/i;
  const resultAction=/(?:修复|修好|完成|通过|获批|售出|\b(?:repaired|fixed|completed|approved|sold|restored)\b)/i;
  const continuation=next&&next.nums.length===1&&main.nums.length===1&&q.nums.length===1&&
    inputAction.test(s)&&!resultAction.test(s)&&resultAction.test(next.text)&&resultAction.test(d)
    &&/其中|这些|上述|该批|\b(?:of them|of those|of these)\b/i.test(next.text);
  if(continuation)cite(next);
  if(!conflict){
    for(const y of q.nums){
      if(continuation){
        if(!sameMeasure(next.nums[0],y))add('number',t('请区分收到的总量和下一句写明的完成量。','Compare the intake with the completed count in the next sentence.'),y.raw);
        continue;
      }
      if(wrongSubset&&subset===y)continue;
      const calc=derived(q,peers,y);
      if(calc){
        cite(calc.a.r);cite(calc.b.r);
        if(calc.unit)add('unit',t('请区分相对变化和百分点差值。','Check the relative change versus a percentage-point difference.'),y.raw);
        continue;
      }
      const extra=peers.find(r=>r!==main&&r.nums.some(n=>sameMeasure(n,y))&&
        (q.nums.length>1||[...r.terms].filter(w=>!number(w)&&q.terms.has(w)).length>=1));
      if(extra&&!main.nums.some(n=>sameMeasure(n,y))&&(q.nums.length>1||/^(?:of |among |其中|另有|只有)/i.test(extra.s))){
        cite(extra);continue;
      }
      if(child&&draftAge&&sharedAge(draftAge,child.age)&&child.nums.some(x=>sameMeasure(x,y))){cite(child);continue}
      if(rec.issues.some(v=>v.kind==='number'||v.kind==='unit'))break;
      const x=chooseNumber(main,y);
      if(!x)continue;
      if(x.unit&&y.unit&&x.unit!==y.unit){
        add('unit',t('原文写作“'+x.raw+'”，请核对单位或币种。','The source says “'+x.raw+'”. Check units or currency.'),y.raw);
      }else if(x.value!==y.value){
        const other=main.nums.find(b=>b!==x&&sameMeasure(b,y));
        if(other&&other.partial!==y.partial){
          const clause=s.slice(other.pos-28<0?0:other.pos-28,other.pos+other.raw.length+22)
            .split(/[，,。;；]/).find(c=>c.includes(other.raw))||'';
          const clues=tokens(norm(clause.replace(partial,'').replace(other.raw,'')));
          if([...clues].some(w=>!number(w)&&q.terms.has(w)&&!tokens(norm(s.split(/[，,。;；]/)[0])).has(w)))continue;
          add('number',t('“'+other.raw+'”与“'+x.raw+'”分属整体和子项，请核对所指。','“'+other.raw+'” and “'+x.raw+'” refer to a total and a subset. Check which is meant.'),y.raw);
        }else if(!main.nums.some(b=>sameMeasure(b,y))){
          const other=ranks.find(r=>r!==main&&r.nums.some(b=>sameMeasure(b,y)));
          if(other)cite(other);
          add('number',t('相近原文写作“'+x.raw+'”，请核对数字及其对应对象。','The closest passage says “'+x.raw+'”. Check the figure and what it measures.'),y.raw);
        }
      }
    }
  }
  if(achieved.test(d)&&/announced|公告|宣布/i.test(s)&&new Set(s.match(new RegExp(month,'ig'))).size>1&&rx(d,month)===rx(s,month))
    add('time',t('请区分公告日与计划实现日期。','Check the announcement date against the planned event date.'),rx(d,month));
  const m1=rx(s,month),m2=rx(d,month);
  if(m1&&m2&&!norm(s).includes(m2.toLowerCase())&&!norm(d).includes(m1.toLowerCase()))
    add('time',t('请核对原文提及的月份 '+m1+'。','The source mentions '+m1+'. Check the month.'),m2);
  if(m2&&/\b(?:re)?open(?:s|ing|ed)?\b/i.test(d)){
    const target=s.match(new RegExp('\\b(?:re)?open(?:s|ing|ed)? (?:on |in )?('+month.source+')','i'))?.[1];
    if(target&&norm(target)!==norm(m2)&&!norm(d).includes(norm(target)))
      add('time',t('请核对原文中的开放时间“'+target+'”。','Check the opening month “'+target+'”.'),m2);
  }
  const sourceYears=uniq(Array.from(s.matchAll(new RegExp(yearly,'ig')),m=>m[0]));
  if(q.year&&sourceYears.length&&!sourceYears.some(x=>x.startsWith(q.year)||q.year.startsWith(x)))
    add('time',t('原文时间为 '+sourceYears.slice(0,3).join('、')+'，请核对数据所属时期。','The source refers to '+sourceYears.slice(0,3).join(', ')+'. Check the date or reporting period.'),rx(d,yearly));
  for(const re of frequency){
    const annual=/每年|每年度|annually|per year/i.test(d)&&/每月|weekly|monthly/i.test(s)&&q.nums.some(n=>n.unit==='hours');
    if(re.test(d)&&(annual||(!re.test(s)&&!peers.some(r=>re.test(r.s)&&r.nums.length&&q.nums.some(y=>sameMeasure(r.nums[0],y)))))){
      add('frequency',t('匹配片段未说明“'+rx(d,re)+'”这一频率，请核对观察期和发生频率。','The passage does not establish the frequency “'+rx(d,re)+'”. Check the reporting window.'),rx(d,re));
      break;
    }
  }
  if(preference.test(d)&&!preference.test(s)&&!neg.test(d))
    add('preference',t('材料没有给出这种偏好，使用或阅读记录不能直接说明偏好。','The passage does not establish preference. Behavior alone cannot establish a favorite.'),rx(d,preference));
  if(ownership.test(d)&&association.test(s)&&!ownership.test(s)&&!neg.test(d))
    add('ownership',t('“'+rx(s,association)+'”无法单独证明“'+rx(d,ownership)+'”，请核对权属或授权状态。','“'+rx(s,association)+'” does not establish “'+rx(d,ownership)+'”. Check ownership or grant status.'),rx(d,ownership));
  if((correlation.test(s)||/证实|\b(?:demonstrated|proved)\b/i.test(d))&&cause.test(d)&&!neg.test(d)&&(!cause.test(s)||neg.test(s)))
    add('causal',t('材料不足以单独证明因果关系，请核对研究设计。','Check the study design before claiming proof of a causal effect.'),rx(d,cause));
  const attribution=rx(s,attr)||rx(lead?.text||'',attr);
  if(attribution&&!attr.test(d)&&!attrAlt.test(d)&&!/(?:受访者|respondents?|adults?) (?:say|said)/i.test(s))
    add('attribution',t('原文有“'+attribution+'”，请保留说法的来源。','The source uses “'+attribution+'”. Retain the attribution.'));
  if(possibility.test(s)&&(!possibility.test(d)||(achieved.test(d)&&!achieved.test(s)&&!neg.test(d)))){
    add('forecast',t('原文保留了“'+rx(s,possibility)+'”，请核对是否把预期写成了事实。','The source includes “'+rx(s,possibility)+'”. Check whether a possibility or plan became a fact.'),rx(d,achieved));
  }
  // A negative clause about a different object need not negate this claim.
  const pieces=s.split(/[，；;]|\b(?:but|whereas|however)\b/i);
  const shared=part=>[...tokens(norm(part))].filter(k=>q.terms.has(k)&&!number(k)).length;
  const separate=pieces.length>1&&pieces.some(m=>neg.test(m)&&shared(m)<2)
    &&pieces.some(m=>!neg.test(m)&&shared(m)>=3)&&!pieces.some(m=>neg.test(m)&&shared(m)>=2);
  const explicitPermission=pieces.some(m=>!neg.test(m)&&shared(m)>=3&&/仍可|允许|可从|可以|仍能/.test(m))&&/可以|允许|能从|能够/.test(d);
  const caveatOnly=/[，,；;](?:问卷|研究|报告|调查|本次调查)?(?:没有|并未|未曾|未)(?:询问|调查|采集|收集|统计|涉及|分析)/.test(s)&&!preference.test(d);
  const equivalentNeg=(/\bnot (?:lifted|ended|removed)\b.{0,50}\b(?:closure|ban)\b/i.test(s)&&/\b(?:remains? closed|still closed|still banned)\b/i.test(d))||/\bno\b.{1,70}\bout of (?:service|order)\b/i.test(s)&&/\b(?:all|every)\b.{1,70}\b(?:in service|operational|in operation)\b/i.test(d);
  if(neg.test(s)&&!separate&&!explicitPermission&&!caveatOnly&&!equivalentNeg&&!neg.test(d)&&!(correlation.test(d)&&/因果|causal/i.test(s))&&!(/不代表|cannot generalize|not representative/i.test(s)&&restricted.test(d))&&
    !rec.issues.some(v=>['causal','scope','forecast'].includes(v.kind))){
    add('negation',t('原文出现“'+rx(s,neg)+'”，请确认否定含义仍在。','Check whether the original negation “'+rx(s,neg)+'” still applies.'),rx(d,achieved));
  }
  for(const r of ranks.slice(1)){
    if(rec.evidence.length>=2)break;
    if(r.source!==main.source&&q.nums.some(y=>r.nums.some(x=>sameMeasure(x,y)))&&
       (main.kinds.some(k=>r.kinds.includes(k))||[...r.terms].filter(w=>!number(w)&&q.terms.has(w)).length>=2))cite(r);
  }
  for(const change of semanticChanges(d,s,lang)){
    if(change.kind==='attribution'&&name&&owner&&name!==owner)continue;
    if(change.kind==='intent')rec.issues=rec.issues.filter(i=>i.kind!=='forecast');
    add(change.kind,change.reason,change.term,change.sourceTerm);
  }
  if(!rec.issues.some(i=>['number','time','scope','unit','conflict'].includes(i.kind))){
    const binding=checkBindings(d,s,lang);
    if(binding)add(binding.kind,binding.reason,binding.term);
  }
  if(rec.issues.length&&!conflict&&!lead&&!limiting&&rec.evidence.length===1&&s.length<=250&&!rec.issues.some(v=>v.kind==='independence')&&isZh(s)===isZh(d)){
    rec.suggestion=s;
  }
  return rec;
}

export function review(draft,sources,lang='zh') {
  return Array.from(review.plan(draft,sources,lang));
}

// Consume a rewrite a few sentences at a time. The index and previous
// matches live across pages so a page boundary never resets the context.
review.plan = function(draft,sources,lang='zh'){
  if(typeof draft!=='string'||!Array.isArray(sources)||sources.some(x=>!x||typeof x.text!=='string'))throw new TypeError('Expected draft and an array of {name, text} sources');
  const parts=passages(draft);
  return {
    length:parts.length,
    *[Symbol.iterator](){
      const index=indexSources(sources);
      let prev=[];
      for(const part of parts){
        const q=info(part);
        const ranks=rank(q,index);
        yield compare(q,ranks,index,lang,prev);
        prev=ranks;
      }
    }
  };
};

// Search is a separate, user-initiated view. Keep the automatic ranking and
// evaluation outputs unchanged. Store only offsets, never an editable quote.
review.finder = function(sources) {
  const index=indexSources(sources);
  const byOffset=new Map(index.all.map(r=>[r.source+':'+r.start,r]));
  const hit=({source,line,start,end,text})=>({source,line,start,end,text});
  function locate(pin){
    const {source,line,start,end}=pin;
    const r=byOffset.get(source+':'+start);
    if(!r||r.source!==source||r.start!==start||r.end!==end||r.line!==line||
       sources[source].text.slice(start,end)!==r.text)throw Error('Source sentence moved');
    return r;
  }
  return {
    // Alongside the strongest two lexical matches show the lead and follow-up
    // to the first, then fill the five positions with other ranked sentences.
    candidates(text){
      const ranked=rank(info({text}),index);
      if(!ranked.length)return [];
      const next=neighbor(index,ranked[0],1),prior=neighbor(index,ranked[0],-1);
      return uniq([...ranked.slice(0,2),next,prior,...ranked.slice(2)].filter(Boolean))
        .slice(0,5).map(hit);
    },
    search(query,source=-1){
      const phrase=norm(query);
      return index.all.filter(r=>(source===-1||source===r.source)&&r.s.includes(phrase)).map(hit);
    },
    // Only the selected sentence is considered here. Never combine it with
    // the old notice or imply that this checks all documents for conflicts.
    select(row,pin,lang='zh'){
      const selected=locate(pin);
      const original=row.automatic||row;
      const {text,start,end}=original;
      const single={...selected,id:0};
      const result=compare(info({text,start,end}),[single],{all:[single]},lang,[]);
      return {...result,evidence:[hit(selected)],automatic:original};
    }
  };
};
