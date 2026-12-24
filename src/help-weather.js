const HelpWeather=(add,match)=>{
 add('Indoor matchup factors','Matchup factors','Check the venue, time between games and any reported absences. Use a what-if to test how a change might affect the estimated result. Weather stays out of a covered event.')
 add('Weather & factors|Game weather','Game-time weather','The forecast covers the opening hours at the venue. When the field is exposed, FightLab may adjust scoring estimates for conditions. It never changes the quoted sportsbook prices.')
 add('Temperature|Temp.|Temperature °F|Window average','Air temperature','Degrees Fahrenheit near the venue. The average uses the hours listed below. A stadium can feel different at field level.','In baseball, warmer air can help a ball travel farther. In football, cold is flagged without a separate scoring penalty.')
 add('Wind|Wind · mph|Sustained|Gusts|Wind speed','Wind speed','Sustained wind is the steadier wind, measured in miles per hour. Gusts are short bursts. The compass letters show where the wind comes from.','In football, stronger wind can make long passes and kicks harder. The model counts sustained wind once.')
 add('Peak chance|Precip.|Precipitation|Rain|Snow','Chance or amount?','A percentage is the chance of precipitation during that hour. Millimeters measure the expected amount of water. Peak chance is the highest hourly probability shown.','99% means precipitation is very likely. It could still be light. When the amount is unknown, the model skips that adjustment.')
 add('Roof|Roof status|Open air|Retractable','Is the field exposed?','A closed or fixed roof blocks weather adjustments. With a retractable or unknown roof, these adjustments stay off unless you test an open-air scenario.','Choosing “Open air” tests a possibility. It does not confirm what the stadium will do.')
 add('Wind direction','Wind at a ballpark','Wind blowing toward the outfield can help a hit travel farther. Wind toward home plate can shorten it. Use this control only if you know which way the field faces.')
 add('How weather enters the model|Scoring adjustment|Weather effect','Weather and scoring','A percentage adjustment changes both teams’ expected scoring by the same proportion. This can also change how often a team wins, covers a spread or reaches a total.','A 2% reduction to a 50-point estimate gives about 49 points. It does not take 2 percentage points off either team’s chance to win.')
 add('Impact on outcomes & fair odds|Reading the comparison','Reading this table','Read each row from left to right. Start with the original estimate, compare it with the adjusted one, then check the difference and the DraftKings line.','On probability rows the smaller signed number is the model’s fair price. A fair price is the payout that would break even if the estimated chance were right.')
 add('Weather market','Market','A market is the question being priced, such as who wins or how many points both teams score. The top two rows compare projected scores with the sportsbook’s thresholds.','Choose a row’s ⓘ for the exact result that would count as a win.')
 add('Weather base','Base','The starting forecast with the same teams, history and simulation settings, before the weather and any changes in this panel.')
 add('Weather adjusted','Adjusted','The projection after applying the eligible weather factors. The percentage is the chance of the result, and the small signed number below it is the model’s fair price.','The two scoring rows show units such as points or goals instead of probabilities.')
 add('What-if|Weather what-if|Test a what-if','What-if','Recalculates the matchup with your chosen changes. It can answer questions like “What happens if the wind rises to 25 mph?” Reset restores the forecast.','Your test changes the matchup and its simulator. The value screen and optimizer keep using automatic forecasts.')
 add('Weather change','Change','The adjusted estimate minus the base estimate. Scoring rows use scoring units. Probability rows use percentage points, shown as pp.','38.0% to 38.2% is +0.2 pp. A negative change means the estimate fell.')
 add('Weather DK','DraftKings comparison','DK means DraftKings. The top rows show the sportsbook’s total and spread. On probability rows, this column shows the offered American odds.','At +150, a winning $10 earns $15 profit. At −200, it earns $5. Both also return your $10 stake.')
 add('Time since last recorded start|Days of rest|Rest','Time between starts','The number of days between each side’s last recorded start and this event. Less time can mean less recovery. Missing or intervening games can leave this unknown.','This is context. It does not automatically add points to either side.')
 add('Player availability|Injury report|Reported absences','Who might miss the game?','Out means the player is expected to miss the game. Questionable means their status is uncertain. Check the report time and the final lineup.','Absences are shown for context. You can test their effect with a what-if adjustment.')
 add('Weather source','Forecast source','Stadium uses mapped venue coordinates. A city estimate uses the surrounding area. Checked shows when FightLab retrieved the forecast. Conditions can change before play.')
 add('Weather settings','Testing changes','Change one input at a time and watch the adjusted column. An open roof is required for weather to affect the numbers. Reset to model restores the automatic settings.')
}
const HelpExamples=(()=>{
 const price=n=>Number.isFinite(n)&&Math.abs(n)>=100?(n>0?'+':'−')+Math.abs(n):''
 const profit=n=>Number.isFinite(n)&&Math.abs(n)>=100?'$'+(n>0?n/10:1000/Math.abs(n)).toFixed(2):''
 function payout(n){
  return price(n)?'At '+price(n)+', a winning $10 bet earns about '+profit(n)+' profit, plus your $10 back.':''
 }
 function cover(team,line,unit){
  const n=Math.abs(line),gap=Math.floor(n)+1,units=k=>k+' '+(k===1?unit.replace(/s$/,''):unit)
  if(line===0)return team+' must win for this bet to win. A tie usually returns the stake.'
  const tie=Number.isInteger(n)
  if(line>0){
   const allowed=Math.ceil(n)-1
   return team+' can win'+(allowed?', tie or lose by up to '+units(allowed):' or tie')+' and the bet still wins.'+(tie?' Losing by exactly '+units(n)+' usually returns the stake.':'')
  }
  return team+' must win by at least '+units(gap)+' for this bet to win.'+(tie?' Winning by exactly '+units(n)+' usually returns the stake.':'')
 }
 function row(meta,cells,scenario){
  const [key,team,unit,line,total]=meta
  const [label,base,after,shift,book]=cells
  const changed=scenario?'Your scenario':'The adjusted model'
  const dollar=payout(Number(book))
  if(key==='total')return [label,'Both sides’ scores added together. '+changed+' projects '+after+' '+unit+' compared with '+base+' before adjustments.',Number.isFinite(total)?'DraftKings sets the dividing line at '+total+'. Above it wins the over. Below it wins the under.':'The decimal is an average across simulations. A real game can only finish with a whole-number score.']
  if(key==='spread'){
   const n=Number(after),side=n>0?'trailing by ':n<0?'ahead by ':'level'
   return [team+' spread','A spread is a head start for one team. '+changed+' has '+team+' '+side+(n?Math.abs(n)+' '+unit:'')+' on average. A plus sign gives that side a head start.',Number.isFinite(line)?'DraftKings shows '+book+'. '+cover(team,line,unit):'A negative spread means the team is expected to finish ahead.']
  }
  let title=key==='draw'?'Draw':team+' to win'
  let body=key==='draw'?'Both sides must finish level in the stated period.':team+' must win the matchup. The winning margin doesn’t matter.'
  if(key==='spreadA'){title=team+' '+(line>0?'+':'')+line;body=cover(team,line,unit)}
  if(key==='over'||key==='under'){
   title=label
   const over=key==='over'
   body='Both teams combined must score '+(over?'at least '+(Math.floor(total)+1):'no more than '+(Math.ceil(total)-1))+' '+unit+'.'+(Number.isInteger(total)?' Exactly '+total+' usually refunds the stake.':'')
  }
  return [title,body+' '+changed+' puts that chance at '+after+', compared with '+base+' before adjustments.',dollar||'The small signed number beneath the percentage is the model’s fair price. No matching DraftKings price is shown.']
 }
 return {price,profit,payout,cover,row}
})()
