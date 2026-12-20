// Local comparisons of two already aligned passages. Only flag a specific
// change in meaning. The retrieval layer decides which passage to inspect.
function speaker(text) {
  const zh = text.match(/^(?:据)?([\p{Script=Han}A-Za-z]{2,16}?)(?:曾|则|公开)?(?:确认|表示|声称|宣布|指出|认为|透露|称)[，,：: ]/u);
  if (zh) return zh[1];
  return text.match(/^(?:The |According to (?:the )?)?([a-z][\w'-]*(?: [a-z][\w'-]*){0,3}) (?:described|recommended|sa(?:id|ys?)|state[ds]|confirm(?:ed|s)|claim(?:ed|s)|announce[ds]|argue[ds]|believe[sd]|report(?:ed|s))\b/i)?.[1];
}
const explicitCause=/直接提高|直接降低|直接减少|直接增加|导致|造成|引发|促成|归因于|带动|使得|得益于|源于|证明|证实|\b(?:caused|causes|led to|because of|resulted in|proved|due to|driven by|(?:directly )?reduced|thanks to)\b/i;
const correlate=/相关|关联|同期|与此同时|同时|伴随|在.+期间|随之|\b(?:association|associated|linked|correlated|correlation|alongside|coincided|on (?:days|weeks) with|during the same|more likely|among)\b/i;
const owning=/拥有|归其所有|自有|取得.{0,10}(?:所有权|版权|著作权)|买下|独享|独家享有|\b(?:owns?|owned|acquired ownership|bought|exclusive rights)\b/i;
const license=/租用|租赁|承租|租借|借用|借展|获准使用|授权使用|保管|托管|代理发行|非独家|\b(?:lease[ds]?|rent(?:s|ed)?|borrow(?:ed|s)?|on loan|safekeeping|custody|licensed to|licence to|permitted to use)\b/i;
const sample=/仅(?:在|有|限|对|包含|涵盖|覆盖)|限于|只(?:纳入|选取|包括|涉及|调查|覆盖|针对)|受访|样本|受试|抽样|其中的|\b(?:surveyed|sampled|respondents|participants|restricted to|limited to|of those interviewed|in our sample)\b/i;
const universal=/所有|全体|全境|全市|全省|全国|人人|普遍|均可|全球|全部|\b(?:across the country|all|everyone|everybody|universally|nationwide|worldwide|general population)\b/i;
const conjecture=/可能|或许|有望|初步|预计|或将|推测|有待|似乎|\b(?:suggests?|suggesting|might|could|may(?!\s+\d)|potentially|preliminary|conceivably|possible|possibly|estimated|estimates?)\b/i;
const absolute=/确定|保证|毫无疑问|必然|一定会|肯定|证实|事实证明|已经|已完成|\b(?:proves?|proved|certain(?:ly)?|definitely|confirmed|will|guarantee[sd]?|always|inevitably|already)\b/i;
const relationPairs = [
  [/中位(?:数|值)?|\bmedian\b/i,/平均|\b(?:average|(?:arithmetic )?mean)\b/i,'中位数和平均值','the median and mean'],
  [/同比|\byear[- ]on[- ]year\b|\byoy\b/i,/环比|\b(?:month|quarter)[- ]on[- ](?:month|quarter)\b|\b(?:mom|qoq)\b/i,'同比和环比','year-over-year and sequential change'],
  [/实际价格|不变价|扣除物价|经通胀调整|\b(?:real terms|inflation.adjusted|constant prices)\b/i,/名义|现价|\b(?:nominal|current prices)\b/i,'不变价和现价','constant and current prices'],
  [/累计|截至.{0,12}共|\b(?:cumulative|to date|since inception)\b/i,/单月|当季|本季度新增|\b(?:that month alone|new this quarter)\b/i,'累计值和本期值','cumulative and period totals'],
  [/降至|降到|下降|下滑|减少|降低|回落|缩减|\b(?:fell|declined|dropped|decreased|reduced|lower)\b/i,/上升|增长|增加|提高|上涨|提升|\b(?:rose|grew|increased|gained|higher)\b/i,'增长和下降','the direction of change'],
  [/每千人|每千名|\bper (?:1,?000|thousand)\b/i,/每万人|每万名|\bper 10,?000\b/i,'每千人和每万人','the denominator'],
  [/至少|不少于|不低于|及以上|\b(?:at least|no fewer than|no less than)\b/i,/最多|至多|不超过|及以下|不高于|\b(?:at most|up to|no more than)\b/i,'下限和上限','the lower and upper bounds']
];
const datePatterns = [
  /(?:\d{1,2}月)?\d{1,2}[日号]/g,
  /(?:第?[一二三四1234]季度|\bQ[1-4]\b)/ig,
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}\b/ig,
  /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/ig,
  /(?:星期|周)[一二三四五六日天]/g
];
function changeOfDate(source,draft) {
  for(const re of datePatterns){
    const before=source.match(re), after=draft.match(re);
    if(before?.length!==1||after?.length!==1)continue;
    const a=before[0].toLowerCase().replace('号','日'),b=after[0].toLowerCase().replace('号','日');
    if(a!==b && !a.endsWith('月'+b) && !b.endsWith('月'+a))return [before[0],after[0]];
  }
}
const exclusions=/不接受|不包括|不含|不涵盖|不提供|不允许|不得|禁止|未包括|并无|\b(?:excludes?|excluded|prohibited|forbidden|unavailable|ineligible|does not (?:include|allow)|not available)\b/i;
const inclusions=/接受|包括|包含|涵盖|提供|允许|可以|\b(?:includes?|included|allowed|permitted|available|eligible)\b/i;
const no=/没(?:有)?|并未|尚未|并非|未能|不会|不能|未曾|无权|没有|\b(?:not|no|never|without|cannot|didn't|don't|hasn't|wasn't)\b/i;

export function semanticChanges(d,s,lang){
  const issues=[];
  const change=contrast(d,s,lang);
  if(change)issues.push(change);
  const t=(z,e)=>lang==='en'?e:z;
  const flag=(kind,re,z,e)=>{
    const term=typeof re==='string'?re:d.match(re)?.[0];
    if(term)issues.push({kind,term,reason:t(z,e)});
  };
  const [a,b]=[speaker(s),speaker(d)];
  const sharedRole=a&&b&&/[\p{Script=Han}]{2}$/u.test(a)&&a.slice(-2)===b.slice(-2)&&/^(?:受访|一名|一位|某|该|一位受访)/.test(a+b);
  if(a&&b&&!sharedRole&&!a.toLowerCase().includes(b.toLowerCase())&&!b.toLowerCase().includes(a.toLowerCase())&&!/^(?:they|he|she|it|他|她|该公司|该机构)$/i.test(b))
    flag('attribution',b,'这句话在原文中由“'+a+'”提出，请核对说话人。','The source attributes this statement to “'+a+'”. Check the speaker.');
  if(license.test(s)&&!license.test(d)&&!no.test(d)&&!owning.test(s.split(license)[0]))
    flag('ownership',owning,'原文说的是“'+s.match(license)[0]+'”，请另行核实所有权。','The passage mentions “'+s.match(license)[0]+'”. Check the ownership separately.');
  if(correlate.test(s)&&(!explicitCause.test(s)||no.test(s))&&!no.test(d)&&!conjecture.test(d))
    flag('causal',explicitCause,'原文描述了两件事之间的联系，请核对是否有因果证据。','The passage describes a relationship. Check for evidence of causation.');
  if(conjecture.test(s)&&!conjecture.test(d)&&!no.test(d)&&!absolute.test(s))
    flag('forecast',absolute,'原文保留了“'+s.match(conjecture)[0]+'”这一限定，请核对确定程度。','The passage qualifies the claim with “'+s.match(conjecture)[0]+'”. Check the certainty.');
  if(/(?:仅|限于|only |limited to ).{0,25}(?:小型|小微|小于|少于|小企业|fewer than|under \d|small )/i.test(s))
    flag('scope',/大型|大中型|\b(?:large|big|major)\b/i,'原文限制了样本规模，请核对主体。','Check the size restriction on the original sample.');
  if(/成年人|儿童|老年人|学生|受访者|\b(?:adults|children|women|students|respondents)\b/i.test(s)&&!/(?:成年人|儿童|老年人|学生|受访者|\b(?:adults|children|women|students|respondents)\b)/i.test(d))
    flag('scope',/总人口|所有人|全体居民|\b(?:(?:world.s|national|global|total|entire) population|worldwide population)\b/i,'请核对特定人群的数据能否代表总人口。','Check whether a subgroup statistic applies to the entire population.');
  if(sample.test(s)&&!universal.test(s)&&!sample.test(d)&&!no.test(d))
    flag('scope',universal,'材料限定了样本或对象，请确认能否推广。','The passage refers to a sample. Check whether it generalizes.');
  const exception=s.split(/[，；;]|\b(?:but|while|whereas)\b/i);
  const retained=exception.find(a=>!exclusions.test(a)&&inclusions.test(d)&&
    /仍可|可以|可从|允许|\b(?:can|may|allows?|permitted)\b/i.test(a));
  if(exclusions.test(s)&&retained&&exclusions.test(d)&&!(no.test(d))&&retained.slice(0,2).length===2&&d.includes(retained.slice(0,2)))
    flag('negation',exclusions,'请区分原文中受限制和被允许的对象。','Check which group is subject to the restriction.');
  if(exclusions.test(s)&&!retained&&!exclusions.test(d)&&!no.test(d))
    flag('negation',inclusions,'原文有“'+s.match(exclusions)[0]+'”，请核对是否排除了这一项。','The passage says “'+s.match(exclusions)[0]+'”. Check the exclusion.');
  if(inclusions.test(s)&&!no.test(s)&&!exclusions.test(s))
    flag('negation',exclusions,'稿件增加了排除条件，请核对适用范围。','The draft introduces an exclusion. Check the policy.');
  for(const [u,v,z,e] of relationPairs){
    if(u.test(s)===v.test(s)||u.test(d)===v.test(d)||u.test(s)===u.test(d))continue;
    if(z==='增长和下降'&&(!/\d/.test(s)||!(/\d/.test(d))||no.test(s)||no.test(d)))continue;
    flag('metric',u.test(d)?u:v,'请区分'+z+'。','Check '+e+'.');
    break;
  }
  if(!exclusions.test(s)&&!no.test(s)&&/\b(?:and|including|plus)\s+(?:the\s+)?/i.test(s)){
    const object=d.match(/\bexclud(?:es?|ing)\s+(?:the\s+)?([^.,;!?]{3,64})/i)?.[1];
    if(object&&s.toLowerCase().includes(object.toLowerCase()))
      flag('negation',/\bexclud(?:es?|ing)/i,'原文把该对象列在统计范围内，请核对排除依据。','The source lists this item in the population. Check the exclusion.');
  }
  if(/仅在|仅限|只有|only (?:while|when|if)/i.test(s)&&/(?:有效期|有效时|active|valid)/i.test(s)&&/(?:到期|过期|失效|expire[sd]?|after expiry)/i.test(d))
    flag('scope',/到期|过期|失效|expire[sd]?|after expiry/i,'请核对权限是否仅在有效期内适用。','Check whether access is conditional on an active subscription.');
  const when=changeOfDate(s,d);
  if(when)flag('time',when[1],'原文提到“'+when[0]+'”，请核对日期。','The passage mentions “'+when[0]+'”. Check the date.');
  const boundary=s.match(/(?:不超过|至少|不低于|最多|至多|不少于|at least |at most |up to |no more than )\s*(\d+(?:\.\d+)?)(?![\d.])/i);
  if(boundary&&d.match(/(?:恰好|正好|刚好|exactly )\s*(\d+(?:\.\d+)?)(?![\d.])/i)?.[1]===boundary[1])
    flag('metric',/不符合|不满足|不合格|不足|不达标|无法入选|不予接受|\b(?:fails?|ineligible|too (?:short|long)|does not qualify)\b/i,'请核对边界值。原文的“'+boundary[0]+'”包含相等的情况。','The boundary “'+boundary[0]+'” is inclusive. Check the eligibility rule.');
  const amount=boundShift(s,d);
  if(amount&&!issues.some(i=>i.kind==='metric'))
    flag('metric',amount,'请核对数字前后的限定词。原文给出的是范围或近似值。','The original figure has a bound or approximation. Check the qualifier.');
  return issues;
}

// Compare bounds only when a single number can be aligned unambiguously.
const limits = [
  /最多(?:可)?(?:容纳|接待|提供|允许|包括|生产|处理|申请|有)?|上限为?|不超过|至多|最高(?:可达|补贴|不超过)?|少于|不足|低于|\b(?:up to|at most|fewer than|less than|under|no more than)\s*/i,
  /至少|不少于|多于|超过|逾|高于|\b(?:at least|more than|over|no less than)\s*/i,
  /约为?|大约|将近|接近|近|左右|\b(?:around|about|approximately|roughly|nearly|almost)\s*/i
];
function boundShift(source,draft) {
  const number=/(?<!\d)(?!\d{4}年)\d+(?:[.,]\d+)*/g;
  const a=[...source.matchAll(number)], b=[...draft.matchAll(number)];
  if(a.length>40||b.length>40)return;
  if(a.length>1||b.length>1){
    for(const match of a){
      const term=match[0];
      if(a.filter(m=>m[0]===term).length!==1||!b.some(m=>m[0]===term))continue;
      const before=source.slice(Math.max(0,match.index-12),match.index);
      if(/(?:不超过|最多|至多|最高可达|上限为?|at most |up to |capped at )\s*$/i.test(before)&&!limits[0].test(draft))return term;
    }
    return;
  }
  if(a.length!==1||b.length!==1||a[0][0]!==b[0][0])return;
  function test(text,match){
    const before=text.slice(Math.max(0,match.index-24),match.index);
    const pos=limits.findIndex(re=>new RegExp('(?:'+re.source+')\\s*$','i').test(before));
    return pos>=0 ? pos : /^(?:%|人|份|位|名|元|家|件|个|万|亿)?(?:左右|上下)/.test(text.slice(match.index+match[0].length))?2:-1;
  }
  const original=test(source,a[0]),current=test(draft,b[0]);
  if(original<0||current===original||limits[original].test(draft)||/^(?:岁|年)/.test(source.slice(a[0].index+a[0][0].length)))return;
  if(current===-1&&/符合|时长要求|申请条件|资格|eligible|eligibility|qualif|requirements?/i.test(draft))return;
  return b[0][0];
}

// Contrastive checks are directional. Only compare a value or a policy in
// the best matching passage. Nearby sentences can describe different cohorts.
const stock = /截至(?:[^，。]{0,12}?[末底日月年](?:[末底])?|目前|当时)|(?:[年月季期]末|年底)(?:时|在册|共有|拥有|已|累计)?|存量|现有|在册|总数|累计|\b(?:as of|by the end of|at (?:the )?(?:end of|year.end)|in total|total (?:number|count)|cumulative|on (?:its|the) books)\b/i;
const flow = /新增|新签(?:约)?|新建|净增|新招募|新加入|新入驻|新注册|新上线|新开通|新订阅|增加了?|\b(?:added|newly|gained|net additions|signed up|new (?:authors?|writers?|titles?|users?|subscribers?|members?|registrations?|accounts?|contracts?))\b/i;
const periodFlow = /(?:全年|年度内?|当年|本年|当月|本月|该月|当季|本季[度]?|期间|年内|过去一年|这一年|今年).{0,14}(?:签约|招募|开通|注册|签下|吸纳|入驻|加入)|\b(?:signed|recruited|enrolled|joined)\b.{0,45}\b(?:during|this year|that year|over the year|last year)\b/i;
const optional = /自(?:主|行|由)(?:选择|决定|开启|开通|申请|使用)|是否.{0,10}(?:由|自行)|有权选择|有权决定|自愿|可选|非强制|不强制|不必|无须|无需|不要求|可(?:以)?按需|(?<![不可])可以(?:选择|自行|自由|决定|拒绝|不开启|使用|关闭|开启)|可(?:选择|决定|拒绝|不开启)|\b(?:optional(?:ly)?|voluntary|voluntarily|opt[- ]in|at (?:their|your) discretion|not (?:required|mandatory|compulsory)|(?:can|may) (?:choose|decide|opt|decline|enable|disable|use|turn on)|up to (?:each|the) (?:author|user|writer))\b/i;
const required = /(?<![不非无未])(?:必须|强制|一律|务必|均须|均需|须要)|(?<![无不毋])须(?:在|于|先|将|使用|开启|启用|开通|接受|提供|完成|上传|提交)|不得(?:拒绝|关闭|退出)|\b(?:must|mandatory|compulsory|required to|(?:requires?|obliges?) .{1,32} to|have to|has to|obligatory)\b/i;
const intention = /(?:表示|有)?(?:愿意|愿尝试|愿为|愿付|意愿|有意向|打算|考虑|想要|倾向于|有兴趣)(?:尝试)?|\b(?:willing(?:ness)?|would (?:consider|try|pay|subscribe|buy|sign)|interested in|intend(?:ed|s)? to|plan(?:s|ned)? to|considering)\b/i;
const act = /(?:已经|已|实际|确实)(?:有|在|完成|开始|尝试|为|购买|使用|付费|消费|开通|订阅|选择|参与|续订|续费|转化|注册|付款|支付|下单|办理|签约|启用|参加|加入|成为|打赏|转为|升级)|(?:购买|开通|付费|订阅|支付|使用|参加|充值|尝试)了|完成(?:了)?(?:购买|付款|支付|订阅|注册)|\b(?:actually|already|paid|purchased|bought|subscribed|renewed|enrolled|activated|signed up|converted|became|made a purchase)\b/i;
const negated = /并非|并未|尚未|从未|没有|不曾|不代表|未必|不能|不一定|未曾|不是|无需|无须|不可|\b(?:not|never|no|without|cannot|haven't|didn't|doesn't|isn't|wasn't)\b/i;
const quantities = /\d+(?:[,.]\d+)*|[一二三四五六七八九十百千万亿两零〇]+(?=人|名|位|万|千|个|家|册|部|本|项|份|篇|户|条|成)/g;
const sharedValue = (s,d) => {
  const values = new Set(s.match(quantities));
  return (d.match(quantities)||[]).some(v=>values.has(v)&&!/^(?:19|20)\d\d$/.test(v));
};
function contrast(d,s,lang) {
  const en=lang.startsWith('en');
  const question=(kind,from,to,zh,msg)=>({
    kind,term:to,sourceTerm:from,
    reason:en?'“'+from+'” → “'+to+'”. '+msg:'原文是“'+from+'”，稿件写成了“'+to+'”。'+zh
  });
  const choice=s.match(optional)?.[0], obligation=d.match(required)?.[0];
  const both=/可选.{0,25}必须|必须.{0,25}可选|选择.{0,25}必须|\b(?:if|once|unless)\b/i;
  if(choice&&obligation&&!optional.test(d)&&!negated.test(d)&&!both.test(s)&&!both.test(d)
     &&!required.test(s.replace(choice,''))){
    return question('obligation',choice,obligation,'当事人有选择权。请核对强制要求的依据。',
      'The source allows a choice. Check the basis for requiring it.');
  }
  const intent=s.match(intention)?.[0];
  const completed=d.match(act)?.[0];
  if(intent&&completed&&!act.test(s.slice(0,s.indexOf(intent)))&&!intention.test(d)&&!negated.test(d)&&!/拟将|将于|未来|希望|预计|计划|未付费|未订阅|不愿|拒绝|\b(?:future|plans?|might|may|will|would|willing)\b/i.test(d)
     &&!/(?:实际|最终|后来|其中|\b(?:actually|ultimately|already)\b)/i.test(s.slice(s.indexOf(intent)+intent.length))){
    return question('intent',intent,completed,'意愿不能证明行动已经发生。请查行为记录或保留意愿表述。',
      'Stated intent alone does not establish an action. Check behavior records or preserve the intent.');
  }
  if(!sharedValue(s,d))return;
  const total=s.match(stock)?.[0], change=d.match(flow)?.[0]||d.match(periodFlow)?.[0];
  const comparesRate=/百分点|百分比|比率|占比|比重|同比|环比|%|％|\b(?:percent|percentage|rate|ratio|share)\b/i;
  if(total&&change&&!flow.test(s)&&!periodFlow.test(s)&&!negated.test(d)
     &&!comparesRate.test(d)&&!/比上|相比|较上|相比于|\bcompared (?:to|with)\b/i.test(d)){
    return question('stock',total,change,'请区分截至某时的总数和一段时间内的新增量。',
      'Check whether this is a total at a point in time or new additions over a period.');
  }
  const admissions=s.match(/人次|访问次数|播放次数|\b(?:visits|admissions|plays|views)\b/i)?.[0];
  const unique=d.match(/不同的?|去重|独立(?:用户|观众|访客)|\b(?:unique|distinct|different people)\b/i)?.[0];
  if(admissions&&unique&&!s.includes(unique)&&!negated.test(d))
    return question('metric',admissions,unique,'同一个人可能被计算多次，请检查是否去重。',
      'One person can be counted more than once. Check deduplication.');
  const standard=s.match(/选配|可选配|支持扩展|\b(?:optional upgrade|configurable up to)\b/i);
  const base=d.match(/标配|默认配备|\b(?:as standard|by default|comes standard)\b/i)?.[0];
  if(standard&&base&&!/选配|支持扩展|\bconfigurable\b/i.test(d)&&!negated.test(d)
     &&sharedValue(s.slice(standard.index),d)&&!sharedValue(s.slice(0,standard.index),d))
    return question('metric',standard[0],base,'请核对默认配置和可选配置。','Check the default and upgraded configurations.');
}
