import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8')
const modules=['core','betting','mma','sports','weather','ui'].map(k=>read('help-'+k+'.js'))
const {FightGuide,HelpExamples:H}=new Function(modules.join('\n;\n')+';return {FightGuide,HelpExamples}')()
const leagues=JSON.parse(read('leagues.json'))
const books=new Map([['ufc',FightGuide.glossary()],...leagues.map(c=>[c.id,FightGuide.glossary(c.kind,c.id)])])
for(const [id,book] of books){
 if(id!=='ufc'){
  assert.ok(book.resolve('Sport basics')?.[1],id)
  assert.equal(book.resolve('Matchup factors')[0],'What shapes the forecast')
 }
 for(const term of ['How to read BetLab','How to read FightLab','American odds','Fair odds','Spread','Moneyline','Weather change','Weather market','Weather DK','pp','Push','Bankroll','ROI','Bet slip','Total','Model vs DK','Wind · mph','Temp.','Precip.','Hour · ET']){
  assert.ok(book.resolve(term)?.[1],id+' / '+term)
 }
 for(const {definition:[title,body]} of book.entries){
  assert.ok(title&&body?.length>15,id+' / '+title)
  assert.doesNotMatch(body,/undefined|\[object Object\]|NaN/)
  assert.doesNotMatch(title+' '+body,/\bFightLab\b/i)
 }
}
assert.equal(books.get('nba').resolve('PPG')[0],'Points scored')
assert.equal(books.get('nhl').resolve('PPG')[0],'Power-play goals')
assert.equal(books.get('nfl').resolve('TD')[0],'Touchdowns')
assert.equal(books.get('ufc').resolve('TD')[0],'Takedowns')
assert.equal(books.get('ufc').resolve('Sig. landed/min')[0],'Significant strikes landed per minute')
assert.equal(H.profit(-302),'$3.31')
assert.equal(H.profit(246),'$24.60')
assert.equal(H.payout(0),'')
assert.match(H.cover('A',-6.5,'points'),/at least 7 points/)
assert.match(H.cover('A',1,'goals'),/by exactly 1 goal /)
assert.match(H.cover('A',-2,'goals'),/by exactly 2 goals /)
const sample=(k,c,scenario=false,t=35.5)=>H.row([k,'Philadelphia Eagles','points',6.5,t],c,scenario).join(' ')
assert.match(sample('spreadA',['PHI +6.5','56.8%','57.0%','+0.2 pp','-111']),/Philadelphia Eagles \+6.5 .*up to 6 points.*57.0%.*56.8%.*\$9.01/)
assert.match(sample('under',['Under 35.5','26.6%','28%','+1.4 pp','-104']),/no more than 35 points.*\$9.62/)
assert.match(sample('over',['Over 35.5','73.4%','72%','−1.4 pp','-115'],true),/at least 36 points.*Your scenario.*\$8.70/)
assert.match(sample('under',['Under 35','26%','28%','+2 pp','-104'],false,35),/no more than 34 points.*Exactly 35/)
assert.match(sample('a',['PHI','38%','38.2%','+0.2 pp','—']),/No matching DraftKings/)
console.log('Passed glossary checks for UFC and '+leagues.length+' leagues, odds examples, spreads, pushes and scenarios')

