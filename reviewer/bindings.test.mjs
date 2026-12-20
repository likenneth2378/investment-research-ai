import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkBindings} from './bindings.mjs';

// Each pair uses both a correct figure and one that is present but linked
// to a competing slot. A hint must quote an actual passage and draft term.
const pairs=[
  ['Weekday','en','The club recorded 110 arrivals on Friday and 95 on Saturday.',
    'The club recorded 95 arrivals on Saturday.','The club recorded 110 arrivals on Saturday.','time'],
  ['Quarter','zh','第一季度的出勤率为56%，第二季度为78%。',
    '第二季度的出勤率为78%。','第一季度的出勤率为78%。','time'],
  ['Leading date','zh','2020年，名册有90人，2021年有130人。',
    '2021年，名册共有130人。','2020年，名册共有130人。','time'],
  ['Event date','en','The supply agreement was signed in 2019 and production started in 2022.',
    'Production began in 2022.','Production began in 2019.','time'],
  ['Year','zh','新图书馆于2018年开工，2021年开放。',
    '图书馆在2021年开放。','图书馆在2018年开放。','time'],
  ['Action','zh','协会收到78份报名表，最终批准了63份。',
    '协会批准了63份报名表。','协会批准了78份报名表。','number'],
  ['Elided object','en','The council approved 1,700 requests and rejected 300.',
    'The council rejected 300 requests.','The council rejected 1700 requests.','number'],
  ['Parallel groups','zh','北区可接待４３０人，南区可接待６００人。',
    '北区接待容量是430人。','北区接待容量是６００人。','number'],
  ['Names','en','West Point sent 9 athletes and East Point sent 4.',
    'West Point sent 9 athletes.','East Point sent 9 athletes.','scope'],
  ['Nouns','en','The label sold 55 records and 12 posters.',
    'The label sold 12 posters.','The label sold 12 records.','number'],
  ['Subset','en','The museum exhibited 310 paintings, 60 of which were landscapes.',
    'The museum exhibited 60 landscapes.','The museum exhibited a total of 60 paintings.','number'],
  ['Enrollment','zh','职业学校招生2.8万人，在校生8.3万人，毕业生2.4万人。',
    '职业学校毕业生为2.4万人。','职业学校招收新生2.4万人。','number'],
  ['Pricing basis','zh','零售收入同比名义增长6.8%，扣除价格因素，实际增长5.8%。',
    '扣除价格因素后，零售收入增长5.8%。','扣除价格因素后，零售收入增长6.8%。','number'],
  ['Reporting interval','zh','客运量同比增长12%，环比增长5%。',
    '客运量比上个季度增长5%。','客运量比上个季度增长12%。','time'],
  ['Monthly vs annual','en','In April, visits rose 4% from March but fell 1% from April last year.',
    'Visits rose 4% from the previous month in April.','Visits rose 4% year over year in April.','time'],
  ['Named repair team','zh','修复中心收到36件文物，完成了其中19件的修复。',
    '送来的文物中有19件已修复。','送来的36件文物均已修复。','number'],
  ['Categories','en','The reserve had 63 species of birds and 9 species of mammals.',
    'The reserve had 9 species of mammals.','The reserve had 63 species of mammals.','number'],
  ['Ordered comparisons','zh','今年金奖、银奖名单中，来自本地的获奖者分别有16名和28名。',
    '金奖名单中本地获奖者有16名。','金奖名单中本地获奖者有28名。','number'],
  ['Ordered lists','en','Hamilton and Kennedy received 57 and 17 nominations, respectively.',
    'Kennedy received 17 nominations.','Kennedy received 57 nominations.','number'],
  ['Population','en','The firm hired 9% of all applicants and 22% of applicants from abroad.',
    'The firm hired 22% of applicants from abroad.','The firm hired 22% of all applicants.','scope'],
];

for(const [label,lang,source,valid,invalid,kind] of pairs){
  test('Binding / '+label,()=>{
    assert.equal(checkBindings(valid,source,lang),null);
    const hint=checkBindings(invalid,source,lang);
    assert.equal(hint?.kind,kind);
    assert.ok(hint.term&&invalid.includes(hint.term));
    const quotes=Array.from(hint.reason.matchAll(/“([^”]+)”/g),m=>m[1]);
    assert.ok(quotes.some(q=>q!==hint.term&&source.includes(q)));
  });
}

test('Binding / ambiguous, derived and non-comparable figures are left to other checks',()=>{
  const cases=[
    ['The staff collected 12 letters.','The staff collected 20 letters on Friday and 15 on Saturday.'],
    ['The staff collected 12 letters on Friday.','The staff collected 12 letters on Monday, 12 on Tuesday and 14 on Friday.'],
    ['The rate increased by 6 points.','In March the rate rose from 70% to 76%, an increase of 6 points.'],
    ['红队拿到60分。','红队、蓝队分别拿到60分和60分。'],
    ['两组中一组为27人。','甲班、乙班分别有27人和50人。'],
    ['其中20件为红色。','共计60件，其中20件为红色。'],
    ['员工有20名。','员工有20名。'],
    ['The 2023 report lists 82 orders.','The 2023 report lists 82 orders and a section on delivery.'],
  ];
  for(const [draft,source] of cases)assert.equal(checkBindings(draft,source),null);
});
