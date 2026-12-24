// Register only the current sport's meanings. For example, PPG means
// points per game in basketball and power-play goals in ice hockey.
const HelpSports=(add,match,kind,league)=>{
 if(!kind)return
 const unit=({baseball:'runs',soccer:'goals',hockey:'goals',lacrosse:'goals',cricket:'runs',tennis:'sets'})[kind]||'points'
 const basics={
  football:['American football|NFL|CFL|College football','Football basics','The offense moves the ball toward the end zone to score. A touchdown is 6 points, a field goal is 3. A team can add 1 or 2 points after a touchdown.','A 24–17 score means the first team is ahead by 7 and the teams have 41 points combined.'],
  basketball:['NBA|WNBA|College hoops','Basketball basics','Teams score by shooting through the hoop. A free throw earns 1 point, most other baskets earn 2, and shots from outside the arc earn 3. The higher score wins.'],
  baseball:['MLB|College baseball','Baseball basics','Teams take turns batting and fielding. A runner who gets around the bases and reaches home scores a run. The team with more runs wins. Hits and runs are counted separately.'],
  hockey:['NHL|Ice hockey','Hockey basics','Teams try to get the puck into the other net. Each goal counts once. Check whether a price covers regulation time alone or includes overtime and a shootout.'],
  soccer:['Premier League|MLS|Champions League|NWSL','Soccer basics','Each goal counts once. Teams can finish level. A three-way result offers a price for either team winning or for a draw. Check which period the market covers.'],
  tennis:['ATP|WTA','Tennis basics','Points make up games, and games make up sets. A player wins the match by winning the required number of sets. A line can be about games or sets, so check the unit.'],
  cricket:['IPL|Big Bash','Cricket basics','Two teams take turns batting. The first team sets a score in runs. The second tries to pass it. A wicket usually means a batter is out. Six legal deliveries make an over.'],
  boxing:['Boxing match','Boxing basics','Two fighters compete in timed rounds. A knockout or stoppage can end the fight early. If it goes the full distance, the judges’ scores decide the result.'],
  lacrosse:['College lacrosse','Lacrosse basics','Teams use sticks with nets to carry, pass and shoot a ball. Each goal adds one to the score. The higher score wins.'],
  rugby:['Premiership Rugby','Rugby basics','A team scores by grounding the ball in the opponent’s in-goal area or kicking through the posts. In rugby union a try is 5 points and its conversion adds 2.'],
  golf:['PGA|LPGA|LIV Golf','Golf basics','In stroke play, fewer shots are better. Par is the reference score. A player at −3 is three strokes under par and ahead of someone at −1.'],
  racing:['Formula 1|NASCAR|IndyCar','Racing basics','The race result is a finishing order. P1 means first place, P2 second. Winning a head-to-head comparison only requires finishing ahead of the named rival.']
 }[kind]
 if(basics)add('Sport basics|'+kind+'|'+basics[0],...basics.slice(1))
 const field=kind==='golf'||kind==='racing'
 const solo=field||kind==='tennis'||kind==='boxing'
 const record={
  soccer:'Wins, draws and losses, in that order. A record of 8–3–1 means eight wins, three draws and one loss.',
  hockey:'Wins, losses in regular time and losses in overtime or a shootout. The last group still earns a standings point.',
  football:'Wins, losses and, when listed, ties. A record of 8–3 means eight wins and three losses.',
  boxing:'Wins, losses and any draws. A record of 18–1–2 means 18 wins, one loss and two draws.',
  cricket:'Wins, losses and, where shown, matches that ended without a result.',
  tennis:'Wins followed by losses in the listed matches. An 8–2 record means eight wins from ten matches.'
 }[kind]||'Wins followed by losses in the listed games. Some competitions show a third number for draws.'
 add('Record','How to read the record',record)
 add('Record / starts','Record or appearances',field?'The number of event results available for this athlete. The list may cover only part of the season.':record+' A single number counts available appearances.')
 add('Season table|Standings','Standings','See how teams have performed this season. Groups can have their own rankings, so several teams may be listed first.')
 add('GP|Games played|Matches','Games played','How many games the team played or the athlete appeared in. A player can appear without starting.')
 add('Win %|Win pct|W%','Winning percentage','The share of games won, using the competition’s tie rules.','Eight wins and two losses give a win rate of 80%.')
 add('W|Wins','Wins',field?'How many events the athlete finished first in.':'How many games or matches this competitor won. In a recent-results row, W marks one win.')
 add('L|Losses','Losses','How many games or matches this competitor lost. In a recent-results row, L marks one loss.')
 add('D|Draws|Draw|Ties','Draw','Both sides finished level. In a three-outcome forecast the draw gets its own probability.')
 add('PF/G','Scoring per game','The average number of '+unit+' the team scores in a game. Higher values mean more scoring.')
 add('PA/G','Allowed per game','The average number of '+unit+' opponents score against this team per game. A lower number means the team gives up less.')
 add('Diff|Differential','Scoring difference','The team’s '+unit+' scored minus the '+unit+' it allowed over the listed games.','A team that scores 30 and allows 22 has a difference of +8.')
 add('Home|Home record','Home games','The team hosts the game. In the standings, this shows its record as the host.')
 add('Away|Road|Away record','Away games','The team plays as the visitor. In the standings, this shows its record on the road.')
 add('L10|Last 10','Last ten games','The record across up to ten recent games. '+record)
 add('Streak|STRK','Current streak','Consecutive games with the same result, ending with the latest one.','W3 means three wins in a row. L2 means two straight losses.')
 add('GB|Games behind','Games behind','How far the team trails its group leader based on wins and losses. A half-game can appear when teams have played different numbers of games.')
 add('Conference|Conf','Conference record','Results against teams in the same large league group, called a conference.')
 add('Group|All divisions','Competition group','A set of teams ranked together, such as a division or conference. Filter here to compare one group.')
 add('League order|Sort metric','Standings order','Choose the published order, FightLab’s form rating or a statistic. Sorting a number from high to low can put worse performers first when lower is better.')
 add('Rank|Ranks|Rankings|Athlete rankings','Rank','A placement in the listed competition, group or event. A smaller number means a higher position. A dash means no rank was supplied.')
 add('Form|Recent form','Recent results','Read the last few games from left to right. W means win, L means loss and D means draw. The newest result is on the right.')
 add('Form rating|Rating','FightLab form rating','A running measure of strength. Everyone starts at 1,500. Beating a strong opponent earns a bigger increase than beating a weak one.')
 add('Recent win share','Recent win share','The share of recent games won, with each draw worth half a win.','Three wins, one draw and one loss count as 3½ out of 5, or 70%.')
 add('Form over time','How form has changed','Each point uses up to five results ending at that game. A rising line means better recent results. The teams may have played on different dates.')
 add('Recent form window','How far back to look','Choose how many recent results influence the comparison. Short windows react faster to change. Longer windows smooth out unusual games.')
 add('Matchup settings','Build a matchup','Choose two competitors and test how the forecast changes when you change the assumptions. The pair can be hypothetical.')
 add('Team 1|Athlete 1|First side','First competitor','The first selection is the reference for margin and adjustment controls. A positive adjustment helps this side.')
 add('Team 2|Athlete 2|Second side','Second competitor','The opponent in this comparison. Changing this selection recalculates the matchup.')
 add('Venue|First team at home|Neutral venue|Neutral site','Where they play','At home, the first team gets the model’s usual home advantage. At a neutral site neither side gets it.')
 add('Swap sides','Reverse the order','Switch the two competitors. Check the venue and any first-side adjustments, since they can now favor a different team.')
 add('First side · margin adjustment|Margin adjustment','Change the expected lead','Add to or subtract from the first team’s expected lead in '+unit+'.','If the first team trails by 3 in the projection, entering +2 narrows the gap to 1.')
 add('First side · log-odds adjustment|Log-odds adjustment','Change the first side’s chances','Positive values help the first competitor and negative values help the second. Each step shifts relative strength, so the percentage change depends on how close the matchup is.')
 add('Run again','Repeat the simulation','Try a fresh set of simulated games with these settings. Small differences from the last run can be due to chance.')
 add('Head to head|Previous meetings','Past meetings','Results from earlier games between these two competitors. The lineups and conditions may have changed since then.')
 add('Matchup factors|Model inputs','What shapes the forecast','Compare results, opponent strength and available rankings. A longer bar means a larger number. For '+unit+' allowed, lower is usually better.')
 match(/^adjusted (points|goals|runs|sets) for$/i,'Estimated scoring','The recent average scored by this side, pulled toward the league average to reduce the influence of a few unusual games.')
 match(/^adjusted (points|goals|runs|sets) allowed$/i,'Estimated scoring allowed','How much opponents have scored against this side, adjusted toward the league average. Lower values suggest stronger defense.')
 match(/^mean (points|goals|runs|sets)$/i,'Average simulated score','The average for each side across all simulations in the order shown. Decimals are possible because many scores are averaged together.')
 add('Winning margin','How close the game could be','The first team’s score minus the second team’s score. Negative means the first team trails. Taller bars mark more common results.')
 add('Score heatmap|Simulated score frequencies','Which scores occur most','Use the left edge for the first team and the bottom for the second. Brighter squares appeared more often. Select a square to see its score range and chance.')
 add('Combined score|Median total','Combined scoring','Add the two teams’ scores. The median is the middle total after sorting the simulated games from lowest to highest.')
 add('Most frequent scores','Common final scores','The score combinations seen most often in simulations, in the same order as the matchup. Even the most common single score can be unlikely.')
 add('Game data|Team statistics','Team statistics','Details from the game report. Compare the two sides on the same row and check whether the game is still in progress.')
 add('Scoring breakdown','Scoring by stage','The table shows what each team scored in each part of the game. The chart adds these up as the game progresses.')
 match(/^quarter \d+$/i,'Quarter','One of four main parts of a game. Extra segments can appear if the score was tied at the end.')
 match(/^period \d+$/i,'Period','A section of the game. The number tells you which part is shown.')
 match(/^inning \d+$/i,'Inning','A baseball game is divided into innings. Each team normally gets a turn to bat in each inning.')
 add('Leaders|Key statistics','Standout statistics','Selected performance figures from the source. Look at the category and the period covered before comparing athletes.')
 add('Injury report|Reported','Injury updates','The status and date of the latest available report. An omitted name does not establish that a player is fit to play.')
 add('Team roster|Roster','Team roster','Players listed for the team. The starting lineup and who actually plays can change.')
 match(/^roster\s*·\s*\d+/i,'Roster size','The number of players listed for the team, including players who may sit out this game.')
 add('Position','Playing role','The job a player usually does on the team. Compare players with similar roles when judging their statistics.')
 add('Jersey|Jersey number','Uniform number','A number that identifies the player on the field or court. It says nothing about how good they are.')
 add('Athlete profile','Athlete profile','Check the athlete’s role, season statistics and recent appearances. A season average can look different from the latest game.')
 add('Athlete comparison|Shared statistics','Compare athletes','The bars compare the same statistic for two athletes. A larger share means a bigger number. Check their roles, seasons and games played before judging which is better.')
 add('Career totals','Career figures','Statistics covering all seasons included by the source. Rate statistics still show rates or averages.')
 add('Season splits','Year by year','Separate rows for each season, team or category show how performance changed over time.')
 add('Recent appearances|Recent results|Recent games','Latest results','Each row represents a recorded appearance or game. A missing statistic may simply mean the source did not supply it.')
 add('Opponent / event|Opponent|Fixture','Who played','The opposing team or player, or the event where the result was recorded.')
 add('Game trend|Chart metric','Performance by game','Each bar represents one recorded appearance. Choose a statistic to see how it changed from the earliest game on the left to the latest on the right.')
 add('Test line','Practice threshold','Enter a number to count how often this athlete went above, below or exactly matched it in the available games.','At 20.5 points, a game with 21 counts as over and 20 counts as under.')
 if(!solo){
  add('GS|STRT|Games started|Starts','Games started','Games where the athlete was in the starting lineup. A substitute can play without recording a start.')
  add('MIN|Minutes|MPG','Minutes played','Time spent playing. A season figure often shows minutes per game, while a game row shows time in that game.')
  add('TO|TOV|Turnovers','Turnovers','Times the team or player lost possession to the opponent. Fewer usually means better ball control.')
 }
 if(kind==='football'){
  add('QB|Quarterback','Quarterback','The player who usually receives the ball at the start of a play and chooses whether to throw, hand it off or run.')
  add('CAR|Rush ATT|Rushing attempts|Rushing CAR|Carries','Carries','The number of times the player ran with the ball on a rushing play.')
  add('Rush YDS|Rushing YDS|Rushing yards','Rushing yards','Net distance gained by running the ball. Plays that lose ground reduce the total.')
  add('Rush AVG|Rushing AVG|YPC','Yards per carry','Rushing yards divided by carries.','Running for 60 yards on 15 carries gives 4 yards per carry.')
  add('Rush TD|Rushing TD|Rushing touchdowns','Rushing touchdowns','Times a runner carried the ball into the opponent’s end zone for six points.')
  add('REC|Receiving REC|Receptions','Catches','Passes the player caught. An incomplete pass does not count as a catch.')
  add('TGTS|TGT|Receiving TGTS|Targets','Targets','Passes aimed at this receiver, including passes that did not result in a catch.')
  add('Rece YDS|Rec YDS|Receiving YDS|Receiving yards','Receiving yards','Distance gained on completed passes to this player, including yards run after the catch.')
  add('Rece AVG|Rec AVG|Receiving AVG|YPR','Yards per catch','Receiving yards divided by catches.','Five catches for 60 yards means 12 yards per catch.')
  add('Rece TD|Rec TD|Receiving TD|Receiving touchdowns','Receiving touchdowns','Passes this player caught on plays that ended in a touchdown.')
  add('CMP|Passing CMP|Completions','Completed passes','Throws caught by a teammate. Even a pass that loses yards can be a completion.')
  add('ATT|Pass ATT|Passing ATT|Pass attempts','Attempts','The number of tries. In the passing section this counts throws, whether caught or incomplete.')
  add('CMP%|COMP%|Passing CMP%|Completion percentage','Completion rate','The percentage of pass attempts caught by a teammate.','Completing 15 of 25 throws gives 60%.')
  add('C/ATT|CMP/ATT|Passing C/ATT','Completions and attempts','The first number counts completed passes and the second counts throws.','18/25 means 18 completed passes out of 25 attempts.')
  add('Pass YDS|Passing YDS|Passing yards','Passing yards','Distance gained on the quarterback’s completed throws, including yards gained after the catch.')
  add('Pass AVG|Passing AVG|YPA','Yards per pass attempt','Passing yards divided by all pass attempts. Missed throws count toward attempts.')
  add('Pass TD|Passing TD|Passing touchdowns','Touchdown passes','Throws completed to a teammate who scores a touchdown on that play.')
  add('TD|Touchdowns','Touchdowns','Scoring plays worth six points each. The category shows whether the player threw, ran for or caught the touchdown.')
  add('YDS|Yards','Yards gained','Distance gained in the listed category. One yard is three feet. Passing, rushing and receiving are tracked separately.')
  add('AVG','Average gain','Yards per attempt or catch, depending on the section. Passing includes incomplete attempts.')
  match(/^(?:(?:pass(?:ing)?|rush(?:ing)?|rec(?:e|eiving)?) )?(?:lng|long)$/i,'Longest gain','The most yards gained in one play of this type, such as a run or a completed pass.')
  add('INT|Passing INT|Interceptions','Interceptions','Throws caught by the opposing defense. A passer wants this number low. A defender gets credit for making the catch.')
  add('SACK|Sacks|Passing SACK','Sacks','A defender brings down a passer behind the starting line before a throw. Passing statistics count sacks taken. Defense counts sacks made.')
  add('RTG|Passing RTG|Passer rating','Passer rating','A score combining completions, passing yards, touchdown passes and interceptions. Higher means better passing. This is a rating, not a percentage.')
  add('QBR|Adjusted QBR|Passing QBR','Quarterback rating','ESPN’s 0–100 estimate of how much a quarterback helped the team, including running and game situations. Around 50 is average.')
  add('FUM|Fumbles|Fumbles FUM','Fumbles','Times a player lost control of the ball. Either team can recover it.')
  add('LST|Fumbles LST|Fumbles lost','Lost fumbles','Fumbles recovered by the opponent. These cost the team possession.')
  add('FD|First downs|1st downs','First downs','Times the offense earned a new set of plays by gaining enough ground, usually ten yards, or by a penalty.')
  add('3rd down efficiency|3rd down|3rd down conversions','Third-down conversions','How often the offense earned a first down or scored on third down.','4/10 means four successful plays in ten chances.')
  add('Possession|Time of possession|TOP','Time with the ball','How long the offense controlled the ball during the game. More possession does not always mean more scoring.')
  add('TOT|Tackles|Defensive TOT','Total tackles','Plays where a defender stopped the ball carrier alone or with help.')
  add('SOLO|Defensive SOLO','Solo tackles','Stops credited to one defender without help from a teammate.')
  add('TFL|Defensive TFL','Tackles for loss','Stops that leave the offense behind the point where the play began.')
  add('FG|FGM|Kicking FG|Field goals','Field goals','Kicks through the goalposts worth three points. If two numbers are shown, they usually mean made and attempted.')
  add('XP|XPM|Kicking XP|Extra points','Extra points','Successful one-point kicks after a touchdown. A team can also choose to try for two points by running or passing.')
 }
 if(kind==='basketball'){
  add('PTS|PPG|Points|Points per game','Points scored','Free throws count for one, regular baskets for two and long shots for three. PPG is the average in one game.')
  add('FG|FGM|FGA|FGM-A','Shots from the floor','FGM counts baskets made and FGA counts attempts. A pair shows makes and attempts. Free throws are separate.')
  add('FG%|Field goal percentage','Shooting percentage','The share of two-point and three-point shots made. Free throws are excluded.','Making 8 of 20 shots gives 40%.')
  add('3PT|3P|3PM|3PA|3PTM|3PTA|3PM-A','Three-point shots','Shots taken from beyond the three-point arc. M counts makes and A counts attempts.')
  add('3P%|3PT%|Three point percentage','Three-point accuracy','The percentage of shots made from beyond the three-point arc.')
  add('FT|FTM|FTA|FTM-A','Free throws','Uncontested shots awarded after certain fouls. Each make earns one point. M counts makes and A counts attempts.')
  add('FT%|Free throw percentage','Free-throw accuracy','The share of free throws made.','Making 9 of 10 free throws gives 90%.')
  add('REB|TRB|RPG|Rebounds','Rebounds','Times the player gained control of the ball after a missed shot. RPG is the average per game.')
  add('OREB|OR|OFF|Offensive rebounds','Offensive rebounds','Recovering a miss by your own team gives it another chance to score.')
  add('DREB|DR|DEF|Defensive rebounds','Defensive rebounds','Recovering an opponent’s miss usually ends their possession.')
  add('AST|APG|Assists','Assists','Passes that directly set up a teammate’s basket. APG is the average per game.')
  add('BLK|BPG|Blocks','Blocked shots','Shots a defender legally stopped or deflected. BPG is the average per game.')
  add('STL|SPG|Steals','Steals','Times a defender caused the opposing team to lose the ball and their own team took possession.')
  add('PF|Personal fouls|Fouls','Personal fouls','Illegal contact charged to a player. Too many fouls can force the player out of the game.')
  add('+/-|Plus/minus','Score change while playing','The team’s points minus the opponent’s points during this player’s minutes.','If the team scores 22 and allows 17 while the player is on court, the result is +5.')
 }
 if(kind==='baseball'){
  add('AB|Batting AB|At bats|At-bats','Official at-bats','Turns at the plate that count toward batting average. Walks and certain other outcomes, such as sacrifice flies, are excluded.')
  add('R|Batting R|Pitching R|Runs','Runs','A run scores when a runner reaches home plate safely after going around the bases. Hitters get credit for scoring. Pitchers are charged for runs allowed.')
  add('H|Batting H|Pitching H|Hits','Hits','Times a batter reached base on a hit. In a pitching line, this counts hits allowed to opponents.')
  add('2B|Batting 2B|Doubles','Doubles','Hits on which the batter reaches second base.')
  add('3B|Batting 3B|Triples','Triples','Hits on which the batter reaches third base.')
  add('HR|Home runs|Batting HR|Pitching HR','Home runs','Hits that let the batter round all the bases and score. A pitching line counts home runs given up.')
  add('RBI|RBIs|Batting RBI|Runs batted in','Runs batted in','Runs a batter helped bring home through a credited play.','A home run with one teammate on base usually earns two RBIs.')
  add('BB|Walks|Batting BB|Pitching BB','Walks','A batter gets first base after four balls or an intentional walk. Pitching statistics count walks allowed.')
  add('K|SO|Strikeouts|Batting SO|Pitching K|Pitching SO','Strikeouts','A batter gets a third strike. High numbers usually favor the pitcher and hurt the batter.')
  add('CG|Complete games','Complete games','Games in which one pitcher handled every inning for the team.')
  add('SHO|Shutouts','Shutouts','Complete games where the pitcher gave up no runs.')
  add('IP|Pitching IP|Innings pitched','Innings pitched','Three outs make one inning. The digit after the decimal counts additional outs.','6.1 means six innings and one out. 6.2 means six innings and two outs.')
  add('ER|Pitching ER|Earned runs','Earned runs','Runs charged to the pitcher after the scorer accounts for fielding mistakes and passed balls.')
  add('ERA|Pitching ERA|Earned run average','Earned run average','How many earned runs a pitcher allows per nine innings on average. Lower is better.','Allowing two earned runs in six innings gives a 3.00 ERA.')
  add('WHIP|Pitching WHIP','Walks and hits per inning','Walks plus hits allowed, divided by innings pitched. Lower means the pitcher lets fewer batters reach base this way.')
  add('AVG|BA|Batting average|Batting AVG','Batting average','Hits divided by official at-bats.','.300 means three hits in every ten at-bats on average.')
  add('OBP|On-base percentage','On-base percentage','How often a batter reaches base through a hit, a walk or being hit by a pitch.')
  add('SLG|Slugging percentage','Slugging percentage','Bases earned on hits per official at-bat. Doubles count for two bases, triples for three and home runs for four.')
  add('OPS|Batting OPS','Getting on base and hitting for power','OPS adds on-base percentage and slugging percentage. A higher number usually indicates stronger hitting.')
  add('SB|Stolen bases','Stolen bases','Times a runner advanced to the next base on a steal, usually while the pitcher delivered the ball.')
  add('SV|Saves','Saves','Games a relief pitcher finished while protecting a lead under the official save rules.')
  add('E|Errors','Fielding errors','Mistakes that let a batter or runner advance when an ordinary play could have prevented it.')
 }
 if(['soccer','hockey','lacrosse'].includes(kind)){
  add('G|Goals|Total goals','Goals','How many times the player or team scored a goal.')
  add('A|AST|Assists','Assists',kind==='hockey'?'Credit for helping set up a goal. Up to two teammates can receive an assist on one goal.':'Credit for setting up a teammate’s goal, usually with the final pass.')
  add('SOG|Shots on goal|Shots on target','Shots on target','Shots that went in or would have scored if they had not been stopped.')
  add('SV|Saves','Saves','Shots on target that the goalkeeper stopped from scoring.')
  add('GA|Goals against','Goals against','How many goals the opponent scored. Lower is usually better for a goalkeeper or defense.')
  add('SV%|Save percentage','Save percentage','The share of shots on target stopped by the goalkeeper.','Stopping 27 out of 30 shots gives 90%.')
  add('SHOT|Shots|SH','Shots','Attempts to score, including kicks or shots that missed the target or were blocked.')
 }
 if(kind==='soccer'){
  add('Points|PTS','Standings points','A win usually earns three points, a draw one and a loss zero. Teams use these points to move up the table.','Two wins and one draw earn seven points.')
  add('APP|Appearances','Appearances','Games in which the player took part. Started means in the opening lineup. A substitute entered later.')
  add('FC|Fouls committed','Fouls committed','Rule violations charged to the player or team that give the opponent a restart or advantage.')
  add('FA|Fouls suffered|Fouls drawn','Fouls drawn','Times an opponent committed a foul against this player.')
  add('YC|Yellow cards','Yellow cards','Formal warnings from the referee. A second yellow in one match sends the player off.')
  add('RC|Red cards','Red cards','A red card sends the player off. Their team usually has to finish the match with one fewer player.')
  add('OFF|Offsides','Offside calls','Times an attacker was penalized for getting involved in play from an offside position, usually too far ahead of the defense when a teammate played the ball.')
  add('Possession|Possession %|Ball possession','Ball possession','The share of play in which a team controlled the ball. More possession can still produce fewer goals.')
  add('Corners|Corner kicks','Corner kicks','Kicks taken from the corner after the defending team last touched the ball before it crossed its own goal line without a goal.')
  add('xG|Expected goals','Expected goals','The sum of scoring chances assigned to a team’s shots based on their quality.','Two shots each rated a 25% chance add up to 0.50 expected goals.')
 }
 if(kind==='hockey'){
  add('Points','Standings points','An NHL win earns two standings points. Losing in overtime or a shootout earns one. Losing in regular time earns zero.')
  add('PTS','Player points','Goals plus assists credited to the player.','Two goals and one assist give the player three points.')
  add('+/-|Plus/minus','Plus or minus','Goal difference while this skater is on the ice, counting goals scored at equal strength or by the team with fewer skaters. Power-play goals are excluded.')
  add('PIM|Penalty minutes','Penalty minutes','Minutes assessed for rule violations. Some penalties leave the team with fewer skaters on the ice.')
  add('S','Shots on goal','Shots that scored or forced the goalie to make a save.')
  add('SPCT|S%|Shooting percentage','Shooting percentage','The percentage of shots on goal that became goals.','Two goals on ten shots gives 20%.')
  add('PPG|Power play goals','Power-play goals','Goals scored while a penalty gave this team more skaters than its opponent.')
  add('PPA|Power play assists','Power-play assists','Assists on goals scored while the opponent had fewer skaters because of a penalty.')
  add('SHG|Short handed goals','Short-handed goals','Goals scored while this team had fewer skaters because of a penalty.')
  add('SHA|Short handed assists','Short-handed assists','Assists on goals scored while this team had fewer skaters because of a penalty.')
  add('GWG|Game-winning goals','Game-winning goals','Goals that put the winning team one goal beyond the opponent’s final total.','In a 5–2 win this is the winner’s third goal.')
  add('TOI/G|ATOI','Ice time per game','Average time spent playing per game, in minutes and seconds.')
  add('PROD|Production','Ice time per point','Average time on the ice needed to earn one goal or assist. Lower usually means faster scoring. Check points first, since zero points can display as zero time.')
  add('GAA|Goals against average','Goals against average','Goals a goalie allows per 60 minutes of play. Lower is better.')
 }
 if(kind==='cricket'){
  add('Points','Standings points','Points earned from match results. The competition awards them for wins and may split them when no result is possible.')
  add('NRR|Net run rate','Net run rate','The team’s scoring pace in runs per over minus its opponents’ pace, under tournament rules. A positive number means it scored faster overall.')
  add('For','Batting record','Runs scored followed by overs faced. Each over consists of six legal deliveries.','120/15.2 means 120 runs in 15 overs and two balls.')
  add('Against','Bowling record','Runs scored by opponents followed by the overs bowled against them.')
  add('Runs','Runs scored','Cricket’s units of scoring. Batters earn runs by running between the ends of the pitch or hitting the ball to the boundary.')
  add('Balls|Balls faced','Balls faced','How many deliveries the batter faced. This helps show the pace of scoring.')
  add('4s|Fours','Fours','Hits that reached the boundary after touching the ground, earning four runs each.')
  add('6s|Sixes','Sixes','Hits that cleared the boundary without bouncing, earning six runs each.')
  add('SR|Strike rate','Batting strike rate','The batter’s scoring pace expressed as runs per 100 balls.','30 runs from 20 balls gives a strike rate of 150.')
  add('Catches','Catches','Times a fielder caught a hit before it touched the ground to get a batter out.')
  add('Wickets','Wickets','Batters who got out. For a bowler, this counts dismissals credited to that bowler.')
  add('Overs','Overs bowled','Each complete over contains six legal balls. The digit after the dot counts extra balls in an unfinished over.','3.4 means three overs plus four balls, or 22 legal deliveries.')
  add('Conceded','Runs conceded','Runs the opposition scored that were charged to this bowler.')
  add('Econ|Economy rate','Economy rate','Runs the bowler gave up per over. A lower rate means opponents scored more slowly.')
  add('Dismissal','How the batter got out','The play that ended the batter’s turn. “Not out” means they were still in when play ended.')
 }
 if(kind==='rugby'){
  add('Points','Standings points','Competition points earned from match results and any bonuses. More points move a team up the table.')
  add('Tries','Tries','A player scores a try by grounding the ball in the opponent’s scoring area. A try in rugby union is worth five points.')
  add('Conversions','Conversions','Kicks after a try that can add two more points.')
 }
 if(kind==='tennis'){
  add('Match format','Sets needed to win','Best of three means the first player to win two sets wins the match. Best of five requires three sets.')
  add('Singles rank','Singles ranking','The player’s published place in one-on-one tennis. Number one is the highest position.')
  add('Recent singles','Recent singles record','Wins followed by losses in the one-on-one matches available here. This can cover only part of a season.')
  add('Singles wins|Singles losses','Singles results','Matches won or lost when the player competed alone against one opponent.')
  add('Singles titles|Doubles titles','Tournament titles','Tournaments won. Singles players compete alone. Doubles players compete with a partner.')
  add('Set scores|Score','Games in each set','Each pair gives the games won by each player in one set.','6–4 6–3 means the first player won both sets and the match.')
  add('Set combinations|Match outcomes','Possible set scores','Each combination gives the number of sets won by the first and second players. The percentage shows how often that combination occurred in the simulation.')
  match(/^\d+[–-]\d+ sets$/i,'Sets won by each player','The first number belongs to the first player. The second belongs to the opponent. The percentage is how often this score occurred in simulations.')
  add('Round','Tournament stage','How far into the tournament the match took place. The final decides the champion.')
 }
 if(kind==='tennis'||kind==='golf'){
  add('Ranking points','Ranking points','Credit for tournament results used to calculate a player’s position in the published rankings.')
  add('Prior rank','Previous ranking','The player’s position in the earlier ranking list. Going from number 12 to number 8 is an improvement.')
  add('Prize money|Earnings','Prize money','Money awarded for competition results during the listed period, before any expenses.')
 }
 if(field){
  add('Entry list|Leaderboard','Event field','The athletes listed for this event. Once play starts, the leaderboard shows their positions as results come in.')
  add('Field|Returning field','Competitors in the event','The field is the group competing in an event. The returning field includes only those with earlier results available here.')
  add('Finishing form','Recent finishing positions','Compare recent results. First is best, so a lower average finish is stronger. The model also considers how many competitors were in each event.')
  add('Starts|Recent starts','Event appearances','How many events this athlete entered in the listed sample. An appearance can count even without a final placing.')
  add('Best finish','Best placing','The athlete’s highest place in the recorded events. A value of 1 means a win.')
  add('Avg. finish|Average finish','Average placing','Add the recorded finishing positions and divide by the number of ranked finishes. Lower is better.','Finishing second and sixth gives an average place of fourth.')
  add('Finish|Result','Finishing place','The final position in the event. P1 means first place and P4 means fourth. A T before a number means a tie.')
  add('Field beaten','Share of opponents beaten','The share of other competitors this athlete finished ahead of, estimated from place and field size.','Finishing second in a field of 11 counts as beating 9 of 10 opponents, or 90%.')
  add('Form leader','Highest-rated returning athlete','The competitor rated strongest using earlier finishes, before the event being checked.')
  add('Past field comparisons|Historical comparisons','Checking past events','Compare the strongest returning competitor based on earlier results with where they actually finished. New entrants are excluded.')
  add('Top fives|Top 5|Top 10|Recent top 10','Finishing near the front','Counts finishes in the first five or ten places. A percentage in the hypothetical field shows how often the athlete finished there in simulations.')
  match(/^hypothetical field/i,'Simulated competition','Every athlete with finishing history competes in the same imagined event. The percentages estimate first-place and top-five chances within this group.')
 }
 if(kind==='racing'){
  add('Season Points|Points','Championship points','Points earned from qualifying race results under this series’ rules. Higher totals generally improve championship position.')
  add('Poles','Pole positions','Times the driver earned first place on the starting grid. The race can still have a different winner.')
  add('Recent podiums','Top-three finishes','How often the driver finished first, second or third in the available races.')
  add('Track','Race circuit','The course where the race took place. Different layouts can favor different cars and driving styles.')
  add('Score','Race position','The listed position in the race. P1 means first and P5 means fifth.')
 }
 if(kind==='golf'){
  add('World rank','World golf ranking','A golfer’s published position based on tournament performance. Number one is the highest rank.')
  add('Total points|Average points|Total events','World ranking figures','Total points are ranking credits from competition. Average points use the ranking system’s event divisor, which can differ from the number of events played.')
  add('Score','Score relative to par','Par is the expected number of strokes. Lower scores are better.','−3 means three strokes under par. E or 0 means level with par.')
  add('Rounds','Rounds of golf','A round is usually 18 holes. The leaderboard lists strokes taken in each round. A player profile can also show the number of rounds played.')
  match(/^R[1-4]$/i,'Round score','The number of strokes taken during this round. R1 is the first round. Fewer strokes are better.')
  add('Cuts made','Advancing past the cut','Events where the golfer scored well enough in the opening rounds to continue playing.')
  add('Scoring average','Average strokes','Strokes taken per round on average. Lower means fewer strokes and better scoring.')
  add('Greens in regulation %|GIR','Greens in regulation','How often the golfer reached the putting surface with at least two strokes left to make par.','On a par-four hole, reaching the green in two shots qualifies.')
  add('Birdies|Birdies per round','Birdies','A birdie is one stroke under par on a hole. The per-round figure averages these across rounds played.')
  add('Eagles','Eagles','Holes completed two strokes under par, such as taking three shots on a par-five hole.')
  add('Bogeys','Bogeys','Holes completed one stroke over par, such as taking five shots on a par-four hole.')
  add('Driving distance','Driving distance','The average distance of measured tee shots, usually in yards.')
  add('Driving accuracy %','Driving accuracy','The percentage of eligible tee shots that landed on the fairway, the short grass leading toward the hole.')
  add('Sand saves %','Sand saves','How often the golfer got the ball into the hole in two shots or fewer from a sand bunker beside the green.')
  add('Putts per GIR','Putts per green in regulation','Average putts needed on holes where the golfer reached the green at least two strokes under par. Lower is better.')
 }
 if(kind==='boxing'){
  add('Division','Weight class','A group of boxers who compete within the same weight limits.')
  add('Knockouts','Knockout wins','Wins credited as knockouts, often including technical knockouts where the referee or doctor stopped the fight.')
  add('Women’s pound-for-pound|Men’s pound-for-pound|Pound-for-pound','Across weight classes','A ranking that compares boxing ability across weight divisions as if size differences were removed.')
  add('ESPN division rank','Division ranking','ESPN’s assessment of the boxer’s place within a single weight class.')
  add('Titles','Championship belts','Championships held by this boxer. Different organizations can recognize different champions at the same weight.')
  add('Rankings dated','Ranking date','The date of the source’s published ranking list. A later fight may still be missing.')
  add('Last fight|Next fight|Scheduled opponent|Scheduled date|Show|Bout','Fight schedule','A bout is one fight. A show includes multiple fights at the same event. TBA means the date or opponent has yet to be announced.')
  add('Method|Score','How the fight ended','KO means knockout, TKO means a stoppage and UD means all judges agreed on the winner. A number after a stoppage gives the round.','TKO3 means the fight was stopped in round three.')
 }
}
