const Sports=(()=>{
 const M=LeagueModel
 const leagues=new Map(sportLeagues.map(c=>[c.id,c]))
 const sections=[
  ['card','UFC / MMA','M8 2h8l6 6v8l-6 6H8l-6-6V8zM8 12h8m-4-4v8'],
  ['nfl','NFL','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 13l8 8M13 3l8 8M9 15l6-6m-5 2 3 3'],
  ['nba','NBA','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2v20M5 5q9 7 0 14M19 5q-9 7 0 14'],
  ['mlb','MLB','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM5 5q9 7 0 14M19 5q-9 7 0 14M6 10l4-1m4 6 4-1M6 14l4 1m4-6 4 1'],
  ['nhl','NHL','M3 9a9 4.5 0 1 0 18 0A9 4.5 0 1 0 3 9M3 9v6a9 4.5 0 1 0 18 0V9m-5 4v5m-4-4v5'],
  ['epl','Soccer','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 7l5 4-2 6H9l-2-6zM12 2v5m5 4 4-2M7 11 3 9m6 8-3 3m9-3 3 3'],
  ['atp','Tennis','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM3 15C12 15 15 10 15 3M9 21c0-7 5-12 12-12'],
  ['cfb','College','M2 9l10-5 10 5-10 5zM6 11v6q6 4 12 0v-6M22 9v8'],
  ['wnba','WNBA','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM3 8l18 8M16 3 8 21M8 3q7 10-6 12M16 21q-7-10 6-12'],
  ['pga','Golf','M9 18V2l10 4-10 4M5 15c-7 3 1 7 8 6s11-5 3-6'],
  ['f1','Racing','M5 22V3m0 1c6-5 9 5 16 0v10C14 18 11 8 5 13m5-10v9m6-7v10M5 8c6-5 9 5 16 0'],
  ['boxing','Boxing','M6 17C0 10 4 3 8 3h7c4 0 6 5 4 11l-2 3H6zm0 0v4h11v-4M4 8c5-2 8 1 7 5'],
  ['ipl','Cricket','M2 16 15 3l6 6L8 22zM18 6l4-4M18 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
  ['rugby','Rugby','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 20 20 3M4 12l8 8M12 4l8 8'],
  ['cfl','CFL','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 13l8 8M13 3l8 8M9 15l6-6m-5 2 3 3']
 ]
 const groups={cfb:['cfb','cbb','wcbb','collegebase','lacrosse'],epl:sportLeagues.filter(c=>c.kind==='soccer').map(c=>c.id),atp:['atp','wta'],f1:['f1','nascar','indycar'],pga:['pga','lpga','eur','liv'],ipl:['ipl','bbl']}
 const tabs={board:['card','Scoreboard','Games'],sim:['sim','Simulator','Simulator'],players:['users','Athletes','Players'],teams:['stats','Standings','Ranks'],odds:['odds','Odds tracker','Odds'],bets:['bets','My bets','My bets'],news:['news','News','News'],report:['audit','Model report','Report']}
 const e=esc
 const sid=s=>String(s??'').replace(/[^a-zA-Z0-9_.:-]/g,'')
 const get=(key,d)=>{try{return JSON.parse(accountStorage.getItem('fl2-'+key))??d}catch{return d}}
 const save=(key,v)=>{if(key==='favorites'&&typeof Pulse!=='undefined')Pulse.saveFavorites(v);try{accountStorage.setItem('fl2-'+key,JSON.stringify(v));return true}catch{return false}}
 const badge=(t,cl='')=>`<span class="sp-tag ${cl}">${e(t)}</span>`
 const bar=(label,value,cls='')=>`<div class="sp-stat ${cls}"><small>${e(label)}</small><strong>${value}</strong></div>`
 const kpi=items=>`<div class="sp-kpis">${items.join('')}</div>`
 const action=(label,js,cl='',ic='')=>btn(label,'Sports.'+js,cl,ic)
 const switcher=(rows,key,fn)=>`<div class="sp-switch">${rows.map(([v,label])=>`<button class="${v===key?'on':''}" aria-pressed="${v===key}" onclick="Sports.${fn}('${v}')">${e(label)}</button>`).join('')}</div>`
 const smalldate=g=>g.dateOnly?when(g.start,'date'):when(g.start,'stamp')+' ET'
 const textDate=x=>Date.parse(x)?when(x,'stamp')+' ET':'Date pending'
 const label=s=>e(s.abbr||s.name)
 const teamColor=(x,alt)=>/^[0-9a-f]{6}$/i.test(x?.color?.replace('#',''))?'#'+x.color.replace('#',''):alt
 // A quick score update can omit artwork. Only carry a source across
 // ticks for the same league, team ID and name. Never carry scores here.
 const teamArt=new Map(),brokenArt=new Map(),athleteArt=new Map()
 // Only retain image metadata from this league. Athlete and club IDs can
 // overlap, and an old box score can refer to a player on a different team.
 function rememberPhotos(players){
  for(const x of players||[]){
   if(!x.id||!x.name||!x.photo)continue
   const id=getId(x)
   if(athleteArt.size>=16000&&!athleteArt.has(id))athleteArt.delete(athleteArt.keys().next().value)
   athleteArt.set(id,{name:x.name,teamId:x.teamId,photo:x.photo})
  }
 }
 function athleteSource(x){
  const prev=athleteArt.get(getId(x))
  if(prev&&norm(prev.name)===norm(x.name)&&(!x.teamId||!prev.teamId||String(prev.teamId)===String(x.teamId)))return prev.photo
  return solo()?x.logo:''
 }
 // Fork (BetLab): the paper feed uses full names, sometimes with a
 // different spelling. Match within one league and honor any supplied ID.
 const cflMarks={1:'bc-primary',6:'cgy-primary',7:'edm-dark',8:'ham-primary',11:'mtl-primary',13:'ott-primary',17:'ssk-primary',19:'tor-primary',20:'wpg-dark'}
 // Fork (BetLab): club sites for missing artwork and the verified
 // school marks of the same programs in other NCAA competitions.
 const ncaaMark=code=>'https://a.espncdn.com/i/teamlogos/ncaa/500/'+code+'.png'
 const chicoMark='https://dxbhsrqyrr690.cloudfront.net/sidearm.nextgen.sites/chicowildcats.com/images/responsive_2025/logo_main-mobile_only.svg'
 const additionalMarks={
  nba:[['134478','London Lions','LON','https://cdn.prod.website-files.com/61372d61901e59b6cdd88b75/686624cdd11059b6b9d489b3_EXPORTSArtboard%20113.png']],
  wnba:[['17475','JAPAN','JPN','https://a.espncdn.com/i/teamlogos/countries/500/jpn.png'],
   ['17476','NIGERIA','NGA','https://a.espncdn.com/i/teamlogos/countries/500/nga.png']],
  cfb:[['599','Roosevelt Lakers','RSVT',ncaaMark(3163)]],
  cbb:[['6371','Lane College Dragons','LANE',ncaaMark(2323)]],
  wcbb:[['14','Chico State Wildcats','CHCO',chicoMark],
   ['5793','Defiance Yellow Jackets','DFC',ncaaMark(190)],
   ['112702','Frostburg State Bobcats','FSTU',ncaaMark(341)],
   ['110394','Whittier Poets','WHTR',ncaaMark(2850)],
   ['109546','Bob Jones Bruins','BOBJ',ncaaMark(3243)]],
  rugby:[['25899','Bristol Rugby','BRI','https://www.bristolbearsrugby.com/wp-content/uploads/2023/03/Menu-Logo.svg']]
 }
 // Fork (BetLab): official athletics site marks for programs missing a
 // feed logo. Match both the league-scoped ID and school name.
 const schoolMarks={
  cbb:[
   ["108820","Alfred State Pioneers","AFST","alfredstateathletics.com"],
   ["2053","Barry Buccaneers","BARR","gobarrybucs.com"],
   ["3065","Briar Cliff Chargers","BRCF","bcuchargers.com"],
   ["3182","Cal State San Marcos Cougars","CSSM","csusmcougars.com"],
   ["2098","Campbellsville Tigers","CBVU","campbellsvilletigers.com"],
   ["108942","Carolina University Bruins","CU","cubruins.com"],
   ["3242","Columbia International Rams","CIU","ciurams.com"],
   ["2157","Covenant Fighting Scots","COV","athletics.covenant.edu"],
   ["2772","Crookston (MN) Golden Eagles","MNCR","goldeneaglesports.com"],
   ["2161","Cumberland Phoenix","CMBL","gocumberlandathletics.com"],
   ["111949","DeSales Bulldogs","DSLU","athletics.desales.edu"],
   ["2189","Earlham Quakers","EARL","goearlham.com"],
   ["2202","Eastern Oregon Mountaineers","EOU","eousports.com"],
   ["2215","Erskine Flying Fleet","ERSK","erskinesports.com"],
   ["2866","Evergreen State Geoducks","ESC","gogeoducks.com"],
   ["2227","Florida Memorial Lions","FMU","fmuathletics.com"],
   ["123362","Fort Lauderdale Eagles","UFTL","uftlathletics.com"],
   ["128218","Friends Falcons","FRU","friendsathletics.com"],
   ["134891","Georgia Gwinnett Grizzlies","GGC","ggcathletics.com"],
   ["535","Haskell Jayhawks","HSKL","haskellathletics.com"],
   ["2267","Hawaiʻi Hilo Vulcans","HAWH","hiloathletics.com"],
   ["3192","IU Kokomo Cougars","IUK","iukcougars.com"],
   ["107554","Immaculata Mighty Macs","IMCU","gomightymacs.com"],
   ["3078","Jessup Warriors","JSP","jessupathletics.com"],
   ["6319","Keuka Storm","KEUK","keukaathletics.com"],
   ["2917","LeMoyne-Owen Magicians","LEMO","athletics.loc.edu"],
   ["2327","Lees McRae Bobcats","LMCR","lmcbobcats.com"],
   ["124721","Life University Running Eagles","LIFE","liferunningeagles.com"],
   ["2347","Louisiana Christian Wildcats","LCHR","www.lcwildcats.net"],
   ["100","Loyola New Orleans Wolfpack","LNO","loyolawolfpack.com"],
   ["274","Maine Maritime Mariners","UMMA","marinersports.org"],
   ["310","Maryville (MO) Saints","MUMO","maryvillesaints.com"],
   ["561","Mayville State Comets","MYSU","msucomets.com"],
   ["14632","McDaniel Green Terror","MCD","mcdanielathletics.com"],
   ["2381","Menlo Oaks","MNLO","menloathletics.com"],
   ["3126","Mid America Christian Evangels","MAMC","macuathletics.com"],
   ["111166","Midway Eagles","MIDW","gomidwayeagles.com"],
   ["111902","Misericordia Cougars","MISE","athletics.misericordia.edu"],
   ["126826","Mississippi U for Women Owls","MUW","owlsathletics.com"],
   ["111943","Mount Aloysius Mounties","MTAL","mountieathletics.com"],
   ["573","Mount Marty Lancers","MMU","mountmartyathletics.com"],
   ["2418","Mount Olive Trojans","UMO","umotrojans.com"],
   ["289","Mount St Mary Knights","MSMC","msmcknights.com"],
   ["128550","New College Mighty Banyans","NCF","gomightybanyans.com"],
   ["580","Newman Jets","NWM","newmanjets.com"],
   ["121894","North Central (MN) Rams","NCU","ncurams.com"],
   ["2465","Northwest University Eagles","NWWA","nueagles.com"],
   ["128342","Notre Dame (MD) Gators","NDMD","notredamegators.com"],
   ["3083","Oakwood Ambassadors","OAKW","athletics.oakwood.edu"],
   ["2481","Oklahoma City Okies","OKCY","ocusports.com"],
   ["2775","Ottawa (KS) Braves","OUKS","ottawabraves.com"],
   ["3173","Pensacola Christian PENSACOLA CHRISTIAN","PCC","pcceagles.com"],
   ["2945","Pfeiffer Falcons","PFEI","gofalconsports.com"],
   ["2496","Piedmont Lions","PDMT","piedmontlions.com"],
   ["177","Plattsburgh Cardinals","PLAT","gocardinalsports.com"],
   ["531","Providence (MT) Argonauts","PRMT","upargos.com"],
   ["3153","Randolph Wildcats","RDPH","randolphwildcats.com"],
   ["131784","Regent Regent Royals","RGNT","regentroyals.com"],
   ["2518","Regis University Rangers","REGU","regisrangers.com"],
   ["128531","Roberts Wesleyan Redhawks","RWC","robertsredhawks.com"],
   ["16231","SUNY Old Westbury Panthers","OLDW","www.oldwestburypanthers.com"],
   ["355","SUNY Oneonta Red Dragons","SNYO","oneontaathletics.com"],
   ["126824","Saint Mary of the Woods Pomeroys","SMWC","smwcathletics.com"],
   ["2615","Saint Xavier Cougars","STX","sxucougars.com"],
   ["2576","Southern Wesleyan Warriors","SWES","swuathletics.com"],
   ["2589","Spalding Pelicans","SPLD","spaldingathletics.com"],
   ["2590","Spring Hill Badgers","SPRH","shcbadgers.com"],
   ["2595","St. Francis (IL) Fighting Saints","SFIL","gofightingsaints.com"],
   ["3196","St. Joseph's Long Island Golden Eagles","SJLI","sjliathletics.com"],
   ["2645","Thomas College Terriers","THMC","thomasathletics.com"],
   ["3185","UC Merced Bobcats","UCME","ucmercedbobcats.com"],
   ["2370","UT Southern Firehawks","UTSO","utsfirehawks.com"],
   ["185","Vassar Brewers","VC","vassarathletics.com"],
   ["2684","Warren Wilson Owls","WNWL","warrenwilsonowls.com"],
   ["2689","Washington Maryland Shoremen","WCMD","washcollsports.com"],
   ["2693","Webster Gorloks","WEBS","websterathletics.com"],
   ["111242","Wheaton (MA) WHEATON (MA)","WCMA","wheatoncollegelyons.com"],
   ["2730","William Carey Crusaders","WILC","careyathletics.com"],
   ["108807","William Peace Pacers","WPEA","gopeacepacers.com"],
   ["111914","Wilson Phoenix","WLSN","wilsonphoenix.com"],
   ["122196","York (NY) Cardinals","YUNY","yorkathletics.com"]
  ],
  cfb:[
   ["2080","British Columbia British Col","BBM","gothunderbirds.ca"],
   ["2098","Campbellsville Tigers","CBVU","campbellsvilletigers.com"],
   ["2161","Cumberland (TN) Bulldogs","CUMBTN","gocumberlandathletics.com"],
   ["316","Dickinson State University Blue Hawks","DIC","dsubluehawks.com"],
   ["2202","EASTERN OREGON","EOU","eousports.com"],
   ["2219","Faulkner University Eagles","FAULKNER","faulknereagles.com"],
   ["527","Friends University Friends","FRIE","friendsathletics.com"],
   ["2248","Gettysburg Bullets","GTYB","gettysburgsports.com"],
   ["535","Haskell Indian Nations Univ Jayhawks","HASKELL","haskellathletics.com"],
   ["547","Kansas Wesleyan Ks Wesleyan","KANSA","kwucoyotes.com"],
   ["2324","Langston Lions","LNGT","langstonsports.com"],
   ["2347","Louisiana Christian Wildcats","LCHR","www.lcwildcats.net"],
   ["274","Maine Maritime Mariners","UMMA","marinersports.org"],
   ["2366","Marian (IN) Knights","MUIN","muknights.com"],
   ["561","Mayville State Comets","MYSU","msucomets.com"],
   ["2395","Midwestern State Mustangs","MWSU","msumustangs.com"],
   ["425","Northern State Wolves","NSU","nsuwolves.com"],
   ["95","Pikeville Bears","PIKEV","upikebears.com"],
   ["267","Southeastern Fires","SEU","fire.seu.edu"],
   ["616","Southwestern (KS) Moundbuilders","SWKS","buildersports.com"],
   ["628","Valley City State Vikings","VCSU","vcsuvikings.com"],
   ["630","Wayland Baptist Pioneers","WYBU","wbuathletics.com"]
  ],
  collegebase:[
   ["825","Barry Buccaneers","BARR","gobarrybucs.com"],
   ["827","Cal Poly Pomona Broncos","CPPM","broncoathletics.com"],
   ["1274","Florida Southern Moccasins","FSC","fscmocs.com"],
   ["831","Francis Marion Patriots","FRMN","fmupatriots.com"],
   ["847","Hawaiʻi Hilo Vulcans","HILO","hiloathletics.com"],
   ["835","Louisiana Christian Wildcats","LOUC","www.lcwildcats.net"],
   ["836","Lubbock Christian Chaparrals","LUBC","lcuchaps.com"],
   ["837","Mid America Christian Evangels","MACU","macuathletics.com"],
   ["839","North Georgia Saints","NTGA","ungathletics.com"],
   ["1277","Northwest Mississippi CC NMCC","NOR","nwccrangers.com"],
   ["840","Northwestern (IA) NORTHWESTERN COLLEGE (IA)","NWIA","nwcraiders.com"],
   ["935","Nova Southeastern Sharks","NOV","nsusharks.com"],
   ["1197","Southeastern Fires","SOU","fire.seu.edu"],
   ["1281","Southern Nevada Coyotes","SOU","csncoyotes.com"],
   ["929","St. Thomas (FL) Bobcats","STFL","stubobcats.com"],
   ["845","Tabor TABOR","TABR","taborbluejays.com"],
   ["129775","University Of British Columbia University","University Of British Columbia University","gothunderbirds.ca"],
   ["853","William Woods WILLIAM WOODS","WILL","wwuowls.com"]
  ],
  wcbb:[
   ["128567","Arcadia Knights","ARCA","arcadiaknights.com"],
   ["3178","Ave Maria Gyrenes","AVEM","avemariagyrenes.com"],
   ["2054","Barton Bulldogs","BART","bartonbulldogs.com"],
   ["109672","Bushnell Beacons","BHL","bushnellbeacons.com"],
   ["2092","Cal State Dominguez Hills Toros","CSDH","gotoros.com"],
   ["499","Cal State East Bay Pioneers","CSEA","eastbaypioneers.com"],
   ["3182","Cal State San Marcos Cougars","CSSM","csusmcougars.com"],
   ["126756","Carolina University Bruins","CU","cubruins.com"],
   ["2131","Christian Brothers Buccaneers","CTBR","cbubucs.com"],
   ["2861","Clayton State Lakers","CLST","claytonstatesports.com"],
   ["2772","Crookston (MN) Golden Eagles","MNCR","goldeneaglesports.com"],
   ["128442","D'Youville Saints","DYU","dyusaints.com"],
   ["2163","Dallas Crusaders","DALL","udallasathletics.com"],
   ["2215","Erskine Flying Fleet","ERSK","erskinesports.com"],
   ["2227","Florida Memorial Lions","FMU","fmuathletics.com"],
   ["126864","Fort Lauderdale Eagles","UFTL","uftlathletics.com"],
   ["110419","Georgian Court Lions","GCTU","gculions.com"],
   ["109466","Haskell Jayhawks","HSKL","haskellathletics.com"],
   ["3091","Hope International Royals","HIU","hiuroyals.com"],
   ["387","IU Southeast Grenadiers","IUS","iusathletics.com"],
   ["542","Illinois Springfield Prairie Stars","UIS","uisprairiestars.com"],
   ["3078","Jessup Warriors","JSP","jessupathletics.com"],
   ["313","Keene State Owls","KSC","keeneowls.com"],
   ["2312","King (TN) Tornado","KNG","kingtornado.com"],
   ["3251","Lawrence Tech Blue Devils","LTC","ltuathletics.com"],
   ["2917","LeMoyne-Owen Magicians","LEMO","athletics.loc.edu"],
   ["2327","Lees McRae Bobcats","LMCR","lmcbobcats.com"],
   ["116335","Life University Running Eagles","LIFE","liferunningeagles.com"],
   ["2347","Louisiana Christian Wildcats","LCHR","www.lcwildcats.net"],
   ["552","Madonna Crusaders","MDNN","mucrusaders.com"],
   ["561","Mayville State Comets","MYSU","msucomets.com"],
   ["2384","Mercy Mavericks","MRCY","mercyathletics.com"],
   ["121702","Midway Eagles","MIDW","gomidwayeagles.com"],
   ["130263","Mississippi U for Women Owls","MUW","owlsathletics.com"],
   ["2920","Mobile Rams","MOBL","umobilerams.com"],
   ["2404","Molloy Lions","MLLY","molloylions.com"],
   ["134332","Monroe (NY) Mustangs","MONR","monroecollegemustangs.com"],
   ["2409","Montevallo Falcons","MNTV","montevallofalcons.com"],
   ["2943","New England College Pilgrims","NEC","athletics.nec.edu"],
   ["16191","Newman Jets","NWM","newmanjets.com"],
   ["2887","Northwest Nazarene Nighthawks","NNU","nnusports.com"],
   ["109716","Notre Dame (MD) Gators","NDMD","notredamegators.com"],
   ["2475","Occidental Tigers","OXY","oxyathletics.com"],
   ["2476","Oglethorpe Stormy Petrels","OGLE","gopetrels.com"],
   ["108834","Ohio Christian Trailblazers","OHCU","ocutrailblazers.com"],
   ["589","Oklahoma Christian Eagles","OKCU","oceagles.com"],
   ["2489","Palm Beach Atlantic Sailfish","PBA","pbasailfish.com"],
   ["116420","Park University Gilbert Buccaneers","PUGB","gilbert.parkathletics.com"],
   ["100277","Pensacola Christian Eagles","PCC","pcceagles.com"],
   ["2512","Queens (NY) Lady Knights","QUNY","queensknights.com"],
   ["2518","Regis University REGIS UNIVERSITY","REGU","regisrangers.com"],
   ["121715","Rogers State Hillcats","RSU","rsuhillcats.com"],
   ["2156","SUNY Cortland Red Dragons","NYCL","cortlandreddragons.com"],
   ["131695","SUNY Fredonia Blue Devils","SNYF","fredoniabluedevils.com"],
   ["2783","SUNY Geneseo Knights","SNYG","geneseoknights.com"],
   ["131780","SUNY Morrisville Mustangs","NYMS","morrisvillemustangs.com"],
   ["2576","Southern Wesleyan Warriors","SWES","swuathletics.com"],
   ["2589","Spalding Pelicans","SPLD","spaldingathletics.com"],
   ["2590","Spring Hill Badgers","SPRH","shcbadgers.com"],
   ["134739","St. Catherine Wildcats","STCU","stkatesathletics.com"],
   ["2595","St. Francis (IL) Fighting Saints","SFIL","gofightingsaints.com"],
   ["2616","Stanislaus State Warriors","CSUS","warriorathletics.com"],
   ["109680","Stephens STEPHENS","STPH","stephensstars.com"],
   ["217","Swarthmore Garnet","SWTH","swarthmoreathletics.com"],
   ["2645","Thomas Night Hawks","THMU","tunighthawks.com"],
   ["3185","UC Merced Bobcats","UCME","ucmercedbobcats.com"],
   ["498","UC Santa Cruz Banana Slugs","UCSC","goslugs.com"],
   ["2585","Vanguard Lions","VANG","vanguardlions.com"],
   ["3152","Walla Walla Wolves","WLWL","uwolves.com"],
   ["106392","Warner Pacific Knights","WPAC","wpuknights.com"],
   ["2683","Warner Royals","WRNR","warnerroyals.com"],
   ["2684","Warren Wilson Owls","WNWL","warrenwilsonowls.com"],
   ["2691","Webber International Warriors","WINT","webberathletics.com"],
   ["224","Westminster (UT) Griffins","WUUT","westminstergriffins.com"],
   ["2753","Xavier (LA) Gold Rush","XULA","xulagold.com"]
  ]
 }
 const ncaaSchools={
  cbb:[
   ["2070","Blackburn Beavers","BCKB","blackburn"],
   ["2129","Cheyney (PA) Wolves","CHEY","cheyney"],
   ["2965","Clarke Pride","CKE","clarke"],
   ["2211","Emmanuel (MA) Lions","ECMA","emmanuel-ma"],
   ["126956","Framingham State Rams","FRSU","framingham-st"],
   ["343","MCLA Mohawks","MCLA","mcla"],
   ["2380","Medgar Evers Cougars","MEC","medgar-evers"],
   ["108838","Mitchell Mariners","MITC","mitchell"],
   ["2824","Oklahoma Panhandle PANHANDLE ST","OPSU","okla-panhandle"],
   ["2517","Regis College Pride","RGIS","regis-ma"],
   ["111947","SUNY Canton Roos","NYCA","suny-canton"],
   ["2544","Schreiner Mountaineers","SCHR","schreiner"],
   ["2948","Stillman Tigers","STLM","stillman"],
   ["551","Vermont State Lyndon Hornets","VTSL","lyndon-st"],
   ["50024","Washington Adventist Shock","WAU","washington-adventist"]
  ],
  cfb:[
   ["2416","Morningside Chiefs","MNGS","morningside"]
  ],
  collegebase:[
   ["129772","Oakland City Mighty Oaks","OCU","oakland-city"],
   ["1273","Tampa Spartans","TAM","tampa"]
  ],
  wcbb:[
   ["109600","Albertus Magnus Falcons","ALBM","albertus-magnus"],
   ["2073","Bluefield State Big Blue","BLUS","bluefield-st"],
   ["2129","Cheyney (PA) Wolves","CHEY","cheyney"],
   ["2965","Clarke Pride","CKE","clarke"],
   ["109542","Colby Sawyer Chargers","CSC","colby-sawyer"],
   ["2177","District of Columbia Firebirds","UDC","dist-columbia"],
   ["2179","Dominican (NY) Chargers","DMNY","dominican-ny"],
   ["131686","Elms Blazers","ELMS","elms"],
   ["2211","Emmanuel (MA) Lions","ECMA","emmanuel-ma"],
   ["131692","Framingham State Rams","FRSU","framingham-st"],
   ["126799","Mitchell Mariners","MITC","mitchell"],
   ["2892","Rust Bearcats","RUST","rust"],
   ["2544","Schreiner Mountaineers","SCHR","schreiner"],
   ["108847","St. Thomas Aquinas Spartans","STAC","st-thomas-aquinas"],
   ["2948","Stillman Tigers","STLM","stillman"],
   ["126973","Vermont State Johnson Badgers","VTSJ","johnson-st"],
   ["408","Washington Adventist Shock","WAU","washington-adventist"],
   ["7994","Wilmington (DE) Wildcats","WUDE","wilmington-de"]
  ]
 }
 for(const [league,teams] of Object.entries(schoolMarks)){
  additionalMarks[league]??=[]
  for(const [id,name,abbr,host] of teams){
   additionalMarks[league].push([id,name,abbr,'https://'+host+'/images/logos/site/site.png'])
  }
 }
 for(const [league,teams] of Object.entries(ncaaSchools)){
  for(const [id,name,abbr,slug] of teams){
   additionalMarks[league].push([id,name,abbr,'https://www.ncaa.com/sites/default/files/images/logos/schools/bgl/'+slug+'.svg'])
  }
 }
 // Fork (BetLab): opponent artwork published on conference and school
 // schedules. Require an exact league, ID and full-name match as above.
 const scheduleMarks={
  cbb:[
   ["134875","Abraham Baldwin Agricultural Stallions","ABAC","https://faulknereagles.com/images/logos/abacnewstallion_1.jpg"],
   ["134851","Andrew Fighting Tigers","ANDR","https://careyathletics.com/images/logos/Andrew%20College%20Logo%20-%20PNG.png"],
   ["2027","Arkansas Baptist Buffaloes","ARBA","https://careyathletics.com/images/logos/arkansasbaptistc_sitelogo.png"],
   ["3166","Arlington Baptist Patriots","ABU","https://wbuathletics.com/images/logos/Arlington_Baptist_2023.png"],
   ["3246","Bethesda Flames","BTHS","https://hiuroyals.com/images/logos/BethesdaLogoImage.png"],
   ["494","Blue Mountain Christian Toppers","BMCU","https://loyolawolfpack.com/images/logos/bmc.png"],
   ["2855","Brescia Bearcats","BRES","https://gomidwayeagles.com/images/logos/BResliaUNiv.png"],
   ["2081","Bryan Lions","BRYN","https://faulknereagles.com/images/logos/Bryan_College.png"],
   ["502","Calumet St. Joseph Crimson Wave","CSJ","https://gofightingsaints.com/images/logos/CalumetCollege.png"],
   ["3079","Central Baptist Mustangs","CNTB","https://lcwildcats.net/images/logos/Central-Baptist.png"],
   ["111180","Christendom Crusaders","CTDM","https://regentroyals.com/images/logos/Crusader-Shield-Isolated.png"],
   ["3189","Coastal Georgia Mariner","COGA","https://thesunconference.com/images/2021/8/13/CCGA.png"],
   ["2862","Colorado Christian Cougars","COCU","https://regisrangers.com/images/logos/Colorado_Christian_200x200.png"],
   ["130401","Columbia (SC) Fighting Koalas","CCSC","https://ciurams.com/images/logos/columbiasc_logo.png"],
   ["3168","Crowley's Ridge Pioneers","CRC","https://stephensstars.com/images/logos/crowley%27s-ridge_logo_200px.png"],
   ["2937","Dallas Christian Crusaders","DCC","https://msumustangs.com/images/logos/Dallas_Christian_College.png"],
   ["2176","Dillard Blue Devils","DLRD","https://loyolawolfpack.com/images/logos/dillard_200.png"],
   ["2178","Doane Tigers","DOAN","https://mountmartyathletics.com/images/logos/doane_logo.png"],
   ["3107","East West Phantoms","EAWE","https://sxucougars.com/images/logos/EW_200x200.png"],
   ["3120","Ecclesia Royals","ECCL","https://loyolawolfpack.com/images/logos/ecclesia.png"],
   ["111226","Embry Riddle (AZ) Eagles","ERAZ","https://hiuroyals.com/images/logos/Embry-Riddle_AZ.png"],
   ["524","Fisher Eagles","FISH","https://ggcathletics.com/images/logos/Fisher%20Athletics%20Logo%20200x200.png"],
   ["126822","Grace Christian Tigers","GCRU","https://mucrusaders.com/images/logos/Grace-Athletics-Logo1-full-trueblack%20(1).png"],
   ["131625","Great Lakes Christian Crusaders","GLCC","https://mucrusaders.com/images/logos/Great%20Lakes%20Christian.png"],
   ["130262","IU Columbus Crimson Pride","IUC","https://gomidwayeagles.com/images/logos/IUPUCLogo2024.png"],
   ["123410","Kansas Christian Falcons","KCC","https://ottawabraves.com/images/logos/Kansas_Christian_College_2022.png"],
   ["124946","Lincoln (CA) Oaklanders","LNCA","https://eastbaypioneers.com/images/logos/Lincolnca.png"],
   ["126890","Maine Augusta Moose","UMA","https://marinersports.org/images/logos/UMA_Moose.png"],
   ["124809","Miami (OH) Hamilton Harriers","MHAM","https://gocumberlandathletics.com/images/logos/Miami-Hamilton.png"],
   ["126972","Miami (OH) Middletown ThunderHawks","MMID","https://iusathletics.com/images/logos/thunderhawks_360_7IiCw.png"],
   ["2391","Michigan Dearborn Wolves","UMDB","https://ltuathletics.com/images/logos/UM-Dearborn%20Logo.png"],
   ["2397","Milligan Buffaloes","MILG","https://ciurams.com/images/logos/BrutusSIDEARM.png"],
   ["405","Mission Patriots","MIS","https://haskellathletics.com/images/logos/BaptistBibleCollege.png"],
   ["571","Morris Hornets","MRRS","https://ggcathletics.com/images/logos/Morris-College.png"],
   ["126750","North American Stallions","NAMU","https://lcwildcats.net/images/logos/nau_main.png"],
   ["3158","Our Lady of the Lake Saints","OLLU","https://lcwildcats.net/images/logos/OLLU_Saints.png"],
   ["134253","Ozarks (MO) Bobcats","COFO","https://macuathletics.com/images/logos/Ozarks-Bobcats.png"],
   ["594","Pacific Union Pioneers","PUC","https://bushnellbeacons.com/images/logos/Pacific-Union.png"],
   ["135043","Penn State Lehigh Valley Nittany Lions","PEN","https://dnu7nogrwfd9j.cloudfront.net/images/logos/Penn_State.png"],
   ["2932","Point Skyhawks","PONT","https://faulknereagles.com/images/logos/point_logo.png"],
   ["3090","Randall Saints","RDLL","https://pcceagles.com/images/logos/Randall.png"],
   ["131858","Salish Kootenai Bison","SKC","https://nnusports.com/images/logos/Salish-Kootenai.png"],
   ["111951","Southeastern Baptist Chargers","SEBC","https://owlsathletics.com/images/logos/SE_Baptist.png"],
   ["2573","Southern New Orleans Knights","SUNO","https://loyolawolfpack.com/images/logos/SUNO.png"],
   ["3238","Southwestern Christian U Eagles","SWCU","https://oceagles.com/images/logos/headerLogoCenter.png"],
   ["128501","Stanton Elks","STN","https://oxyathletics.com/images/logos/Stanton_2023.png"],
   ["2632","Tennessee Wesleyan Bulldogs","TWU","https://upikebears.com/images/logos/tennessee-wesleyan-logo.png"],
   ["2637","Texas College Steers","TXCL","https://lcwildcats.net/images/logos/Texas-College.png"],
   ["2648","Toccoa Falls Eagles","TOCC","https://warrenwilsonowls.com/images/logos/Toccoa-Falls-College_200x200.png"],
   ["2679","Voorhees Tigers","VRHS","https://ciurams.com/images/logos/Voorhees_logo_200x200.png"],
   ["3080","Waldorf Warriors","WLDF","https://mountmartyathletics.com/images/logos/Waldorf-Athletics.png"],
   ["111922","Welch Flames","WLCH","https://ocutrailblazers.com/images/logos/Welch-College.png"],
   ["110418","West Coast Baptist Eagles","WCBC","https://jessupathletics.com/images/logos/West-Coast-Baptist-College_200x200.png"],
   ["109998","York (NE) Panthers","YUNE","https://www.kcacsports.com/images/2023/6/19/YU_MONO_OUTLINE_FC_1_.png"]
  ],
  cfb:[
   ["2048","Avila University Eagles","AVILA","https://www.kcacsports.com/images/2024/1/12/New_AU_Logo200x200_33.png"],
   ["488","Baker University Baker","BAK","https://wwuowls.com/images/logos/Baker-Wildcats.png"],
   ["492","Bethany (KS) Swedes","BYKS","https://www.kcacsports.com/images/logos/Bethany_Swedes.png"],
   ["507","Concordia University Nebraska Clippers","CONCONE","https://kwucoyotes.com/images/logos/Concordia_Bulldogs.png"],
   ["510","Culver-Stockton College Wildcats","CULVE","https://wwuowls.com/images/logos/Culver_Stockton.png"],
   ["513","Dakota Wesleyan Tigers","DWU","https://nwcraiders.com/images/logos/dakotawesleyan.png"],
   ["565","Midland MIDLAND LUTHERAN","MIDL","https://bcuchargers.com/images/logos/Midland-University.png"],
   ["618","Sterling STERLING KS","STLG","https://www.kcacsports.com/images/logos/sterling.png"],
   ["620","Taylor Trojans","TLRU","https://ltuathletics.com/images/logos/Taylor.png"]
  ],
  collegebase:[
   ["824","Baker University","BAKE","https://wwuowls.com/images/logos/Baker-Wildcats.png"],
   ["826","Bethany (KS) BETHANY (KS)","BETH","https://www.kcacsports.com/images/logos/Bethany_Swedes.png"],
   ["129821","Grace Christian Tigers","GRA","https://mucrusaders.com/images/logos/Grace-Athletics-Logo1-full-trueblack%20(1).png"],
   ["129819","Michigan Dearborn Wolverines","MIC","https://ltuathletics.com/images/logos/UM-Dearborn%20Logo.png"],
   ["129704","Westcliff","WES","https://cascadeconference.org/images/2023/8/22/Copy_of_WU_W06_Warriors_Color.png"]
  ],
  wcbb:[
   ["2027","Arkansas Baptist Buffaloes","ARBA","https://careyathletics.com/images/logos/arkansasbaptistc_sitelogo.png"],
   ["3166","Arlington Baptist Patriots","ABU","https://wbuathletics.com/images/logos/Arlington_Baptist_2023.png"],
   ["130141","Avila Eagles","AVIL","https://www.kcacsports.com/images/2024/1/12/New_AU_Logo200x200_33.png"],
   ["109206","Baker Wildcats","BAK","https://wwuowls.com/images/logos/Baker-Wildcats.png"],
   ["111200","Bellevue Bruins","BLV","https://msucomets.com/images/logos/Bellevue_University.png"],
   ["108878","Bethesda Flames","BTHS","https://hiuroyals.com/images/logos/BethesdaLogoImage.png"],
   ["2855","Brescia Bearcats","BRES","https://gomidwayeagles.com/images/logos/BResliaUNiv.png"],
   ["3079","Central Baptist Mustangs","CNTB","https://lcwildcats.net/images/logos/Central-Baptist.png"],
   ["2860","Central Methodist Eagles","CMTH","https://wwuowls.com/images/logos/Central-Methodist-Alt.png"],
   ["130129","Clinton Golden Bears","CTON","https://swuathletics.com/images/logos/ClintonLogo.png"],
   ["109704","Coastal Georgia Mariners","COGA","https://thesunconference.com/images/2021/8/13/CCGA.png"],
   ["112102","Columbia (SC) Koalas","CCSC","https://ciurams.com/images/logos/columbiasc_logo.png"],
   ["510","Culver Stockton Wildcats","CUST","https://wwuowls.com/images/logos/Culver_Stockton.png"],
   ["513","Dakota Wesleyan Tigers","DWU","https://nwcraiders.com/images/logos/dakotawesleyan.png"],
   ["2937","Dallas Christian Crusaders","DCC","https://msumustangs.com/images/logos/Dallas_Christian_College.png"],
   ["2176","Dillard Blue Devils","DLRD","https://loyolawolfpack.com/images/logos/dillard_200.png"],
   ["3120","Ecclesia Royals","ECCL","https://loyolawolfpack.com/images/logos/ecclesia.png"],
   ["533","Hannibal LaGrange Trojans","HLGU","https://stephensstars.com/images/logos/Hannibal-LaGrange.png"],
   ["536","Hastings Broncos","HAST","https://bcuchargers.com/images/logos/Bronco_3PMS_Pos.png"],
   ["128474","Johnson Royals","JSU","https://gocumberlandathletics.com/images/logos/Johnson%20Tennessee.png"],
   ["108823","LSU Alexandria Generals","LSUA","https://lcwildcats.net/images/logos/LSU_Alexandria.png"],
   ["2353","LSU Shreveport Pilots","LSUS","https://lcwildcats.net/images/logos/LSUS.png"],
   ["111994","Life Pacific Warriors","LPU","https://gsacsports.org/images/logos/Life-Pacific.png"],
   ["2391","Michigan Dearborn Wolves","UMDB","https://ltuathletics.com/images/logos/UM-Dearborn%20Logo.png"],
   ["2421","Mount Vernon Nazarene Cougars","MVNU","https://muknights.com/images/logos/MVNU%20Cougar%202023.png"],
   ["3158","Our Lady of the Lake Saints","OLLU","https://lcwildcats.net/images/logos/OLLU_Saints.png"],
   ["107607","Point Skyhawks","PONT","https://faulknereagles.com/images/logos/point_logo.png"],
   ["126757","Simmons (KY) Falcons","SCKY","https://ocutrailblazers.com/images/logos/Simmons-Intercollegiate-(Mascot).png"],
   ["130380","Southeastern Baptist Chargers","SEBC","https://owlsathletics.com/images/logos/SE_Baptist.png"],
   ["122210","Texas A&M-Texarkana Eagles","TAMT","https://xulagold.com/images/logos/Texas-Texarkana.png"],
   ["2637","Texas College Steers","TXCL","https://lcwildcats.net/images/logos/Texas-College.png"],
   ["108884","Toccoa Falls Eagles","TOCC","https://warrenwilsonowls.com/images/logos/Toccoa-Falls-College_200x200.png"],
   ["109616","Waldorf Warriors","WLDF","https://mountmartyathletics.com/images/logos/Waldorf-Athletics.png"],
   ["111961","Westcliff Warriors","WCLF","https://cascadeconference.org/images/2023/8/22/Copy_of_WU_W06_Warriors_Color.png"],
   ["2789","York (NE) YORK (NE)","YUNE","https://www.kcacsports.com/images/2023/6/19/YU_MONO_OUTLINE_FC_1_.png"]
  ]
 }
 for(const [league,teams] of Object.entries(scheduleMarks))additionalMarks[league].push(...teams)
 // Use only full-name aliases, scoped to the current competition. An
 // abbreviation, mascot or city alone can match several different teams.
 const aliases={
  nba:{losangelesclippers:'laclippers',lalakers:'losangeleslakers'},
  nfl:{larams:'losangelesrams',lachargers:'losangeleschargers'},
  mlb:{oaklandathletics:'athletics',sacramentoathletics:'athletics'},
  soccer:{
   intermilan:'internazionale',atleticodemadrid:'atleticomadrid',fcbarcelona:'barcelona',
   manchesterutd:'manchesterunited',parissg:'parissaintgermain',psg:'parissaintgermain',
   sportinglisbon:'sportingcp',bayernmunchen:'bayernmunich',fcbayernmunich:'bayernmunich',
   athleticbilbao:'athleticclub',losangelesfc:'lafc',intermiami:'intermiamicf',
   newyorkredbulls:'redbullnewyork',bournemouth:'afcbournemouth',wolverhampton:'wolverhamptonwanderers'
  }
 }
 const directories=new Map()
 function teamDirectory(league){
  if(directories.has(league))return directories.get(league)
  const names=new Map()
  const base=typeof extras!=='undefined'&&extras.teamMarks?.[league]
  const overrides=additionalMarks[league]
  for(const row of [...(overrides||[]),...(base||[])]){
   const key=norm(row[1])
   if(!names.has(key))names.set(key,new Map())
   const choices=names.get(key)
   const id=String(row[0])
   if(!choices.has(id))choices.set(id,row)
  }
  directories.set(league,names)
  return names
 }
 function teamMark(league,team){
  if(!leagues.has(league)||!team?.name)return null
  const name=norm(team.name)
  const names=teamDirectory(league)
  const kind=leagues.get(league).kind
  const other=aliases[league]?.[name]||aliases[kind]?.[name]
  const choices=names.get(name)||names.get(other)
  if(!choices)return null
  const match=team.id!=null?choices.get(String(team.id)):choices.size===1&&choices.values().next().value
  if(!match)return null
  const [id,full,abbr,source,color]=match
  const cfl=league==='cfl'&&cflMarks[id]
  const logo=cfl?'https://content.cfl.ca/logos/'+cfl+'.svg':source
  if(!logo)return null
  const nickname=/(Trail Blazers|Maple Leafs|Golden Knights|Blue Jackets|Red Wings|White Sox|Red Sox|Blue Jays|Blue Bombers|Red Blacks)$/.exec(full)
  const usPro=['nfl','nba','mlb','nhl','wnba','cfl'].includes(league)
  const label=usPro?nickname?.[0]||full.split(' ').pop():full
  return {id:String(id),name:full,logo,abbr,color:teamColor({color},'#587aa0'),label}
 }
 function logoSource(url){
  // ESPN returns a transparent one-pixel image with HTTP 200 here.
  if(url===ncaaMark(14))url=chicoMark
  if(!/^https:\/\//.test(url))return ''
  if(!(brokenArt.get(url)>Date.now()))return url
  // Some browsers block third-party images. Retry a known provider logo
  // once through the authenticated app. Never forward the original URL.
  const match=/^https:\/\/a\.espncdn\.com\/i\/teamlogos\/(nfl|nba|nhl|mlb|wnba|ncaa|soccer|cricket|rugby\/teams)\/500\/(?:scoreboard\/)?([a-z0-9]{1,10}\.png)$/.exec(url)
  if(!match)return ''
  const proxy='/team-logo/'+match[1]+'/'+match[2]
  return brokenArt.get(proxy)>Date.now()?'':proxy
 }
 function logoTag(url,lazy=true,cls=''){
  const src=logoSource(url)
  if(!src)return ''
  return '<img class="'+e(cls)+'" loading="'+(lazy?'lazy':'eager')+'" alt="" referrerpolicy="no-referrer" src="'+e(src)+'" onload="if(this.naturalWidth<8||this.naturalHeight<8)return Sports.failedLogo(this);this.classList.add(\'ds-ready\');this.previousElementSibling.hidden=true" onerror="Sports.failedLogo(this)">'
 }
 function failedLogo(img){
  const url=img.getAttribute('src')
  if(brokenArt.size>=256)brokenArt.delete(brokenArt.keys().next().value)
  brokenArt.set(url,Date.now()+60000)
  const retry=logoSource(url)
  if(retry){img.src=retry;return}
  if(img.previousElementSibling)img.previousElementSibling.hidden=false
  img.remove()
 }
 // Fork (BetLab): every surface uses the same league-scoped identity.
 // Resolve name-only solo feeds only when exactly one athlete matches.
 const soloIndexes=new Map()
 function soloIdentity(league,x){
  if(x.id!=null||!x.name||typeof extras==='undefined'||!extras.soloNames?.[league])return x
  if(!soloIndexes.has(league)){
   const index=new Map()
   for(const [id,name,photo] of extras.soloNames[league]){
    const key=norm(name)
    index.set(key,index.has(key)?null:{id,name,photo})
   }
   soloIndexes.set(league,index)
  }
  const match=soloIndexes.get(league).get(norm(x.name))
  return match?{...x,...match,photo:match.photo||x.photo}:x
 }
 const inks=['#267d7a','#bc444a','#4657ac','#b06127','#7552af','#126cab','#4d7853']
 function artBadge(league,x,athlete,cl='',lazy=true,baseClass=''){
  if(!x||!leagues.has(league))return ''
  if(athlete)x=soloIdentity(league,x)
  const mark=athlete?(x.team&&teamMark(league,{id:x.teamId,name:x.team})):teamMark(league,x)
  const name=x.name||x.abbr||'–'
  const abbr=String(athlete&&/^\d{1,3}$/.test(x.number)?x.number:
   (!athlete&&(x.abbr||mark?.abbr))||name.trim().split(/\s+/).slice(0,2).map(v=>v[0]).join('')).slice(0,4).toUpperCase()
  const shade=[...String(x.team||x.country||mark?.name||name)].reduce((s,ch)=>(s*31+ch.codePointAt(0))%997,0)
  const color=teamColor(x,mark?.color||inks[shade%inks.length])
  let image=''
  if(athlete){
   const src=c?.id===league&&x.id?athleteSource(x):x.logo
   image=Headshots.tag(league,x,{src,alt:'',lazy})
  }else{
   const key=x.id&&x.name?JSON.stringify([league,x.id,x.name]):''
   if(key&&/^https:\/\//.test(x.logo)){
    if(teamArt.size>=512&&!teamArt.has(key))teamArt.delete(teamArt.keys().next().value)
    teamArt.set(key,x.logo)
   }
   image=logoTag(x.logo||teamArt.get(key)||mark?.logo,lazy)
  }
  const cls=baseClass||'sp-avatar '+cl+(athlete?' sp-face':'')
  const substitute=athlete?'bl-kit bl-'+leagues.get(league).kind:'bl-shield'
  return '<span aria-hidden="true" class="'+e(cls)+' bl-art" style="--acc:'+color+'"><b class="'+substitute+(abbr.length>2?' bl-wide':'')+'">'+e(abbr)+'</b>'+image+'</span>'
 }
 function competitor(league,name,lazy=true){
  if(!name)return ''
  if(league==='ufc'){
   const x=typeof resolve==='function'&&typeof byName!=='undefined'&&byName?.size&&resolve(name)
   return x&&norm(x.name)===norm(name)?photo(x):''
  }
  const sport=leagues.get(league)
  return sport?artBadge(league,{name},M.individual(sport.kind),'',lazy):''
 }
 const portrait=(x,cl='',athlete=solo())=>artBadge(c.id,x,athlete,cl,cl!=='sp-crest'&&cl!=='sp-big')
 const empty=(h,p,cta='')=>`<div class="sp-empty">${icon('info',22)}<h3>${e(h)}</h3>${sub(e(p))}${cta}</div>`
 const loading=(name='games')=>`<div class="loading sp-loading"><span></span>Loading ${e(name)}…</div>`
 const group=id=>Object.keys(groups).find(k=>groups[k].includes(id))||id
 const solo=()=>M.individual(c.kind)
 const field=()=>['golf','racing'].includes(c.kind)
 const home=()=>!solo()
 const current=()=>active==='sport'
 const sides=g=>[g.a,g.b]
 const future=g=>g?.state==='pre'&&Date.parse(g.start)>Date.now()
 const inUse=q=>q?.book==='DraftKings'
 const priced=g=>inUse(g.odds)&&['a','b','over','under','spreadA','spreadB','draw'].some(k=>dec(g.odds[k]))
 const priceAge=q=>Math.floor((Date.now()-Date.parse(q?.asof))/60000)
 const currentQuote=g=>future(g)&&priced(g)&&priceAge(g.odds)>=0&&priceAge(g.odds)<3&&['feed','cache'].includes(data?.origin)&&!data.stale&&!firstError&&!g.saved&&!g.dateOnly&&!g.odds?.saved&&!g.odds?.manual
 const activeScore=x=>e(x.scoreText||(x.score??'–'))
 const isResult=g=>g.state==='post'||g.state==='in'
 const scoreOrPrice=(g,j)=>isResult(g)?activeScore(sides(g)[j]):future(g)&&priced(g)?am(g.odds[j?'b':'a']):'—'
 const winner=(g,j)=>g.state==='post'&&(sides(g)[j].winner??(sides(g)[j].score>sides(g)[1-j].score))
 const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const etDate=x=>eastern.format(x)
 const scheduled=g=>future(g)||g?.state==='pre'&&g.dateOnly&&etDate(Date.parse(g.start))===etDate(Date.now())
 const freshStamp=t=>Date.parse(t)<=Date.now()+5000&&Date.now()-Date.parse(t)<180000
 const boardDelayed=()=>firstError||data?.origin==='saved'||data?.stale||data?.summaryOnly||!freshStamp(data?.checked)
 const liveNow=g=>g?.state==='in'&&!firstError&&!g.saved&&!g.stale&&data?.origin!=='saved'&&!data?.stale&&freshStamp(g.checked||data?.checked)
 let lastBoard=0,lastDirectory=0,lastNews=0,lastProps=0,selectedByUser=false
 const dateShift=(date,n)=>etDate(new Date(Date.parse((date||etDate(Date.now()))+'T16:00Z')+86400000*n))
 const me=()=>state?.games?.find(g=>String(g.id)===selected)
 const getId=x=>String(x?.id||'')
 let c=null,tab='board',day='',data=null,state=null,selected='',category='all',detail='overview',directory=null,articles=null,props=null,teamData=new Map(),extra=new Map()
 let uid=0,requestId=0,fetching=false,firstError=false,loadedDir=false,loadedNews=false,loadingProps=false,timer,searchTimer,matchSearch='',articleSearch='',boardSearch='',sortBy='rank',standingsGroup='all',compare=[],focusTeam='',pickedEvent='',marketMode='lines',sideModal=0,reportData=null
 let sim={one:'',two:'',neutral:false,window:12,bestOf:3,adjust:0,runs:10000,seed:1},newsMode='latest'
 let favorites=get('favorites',[])
 const path=(section,code='')=>'sports/'+c.id+'/'+section+(code?'/'+encodeURIComponent(code):'')
 function leagueBar(override){
  const target=el('sportBar')
  if(!target)return
  // Fork (BetLab): shared pages have their own current tab, independent of UFC.
  const pick=active==='engine'?'engine':active==='arena'?'arena':override?group(override):current()?group(c.id):'card'
  if(target.querySelector?.('[aria-current]')?.dataset.pick===pick)return
  target.innerHTML=`<div class="wrap sp-track"><button id="fl-bb" data-pick="engine" ${pick==='engine'?'aria-current="page"':''} aria-label="Best bets" onclick="flBestBets()">${icon('bolt',17)}<b>Best Bets</b></button><button id="ar-home" data-pick="arena" ${pick==='arena'?'aria-current="page"':''} aria-label="Command center" onclick="Arena.open('home')">${icon('dots',17)}<b>Home</b></button><div id="sp-scroll" aria-label="Sports">${sections.map(([id,name,draw])=>`<button data-pick="${id}" ${pick===id?'aria-current="true"':''} onclick="Sports.open('${id}')"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${draw}"/></svg>${name}</button>`).join('')}</div><button type="button" class="sp-all" aria-label="My hub" id="px-launch" onclick="Pulse.show()">${icon('stats',16)}<b>My hub</b></button><button class="sp-all"  onclick="Sports.allSports()" aria-label="All sports and leagues">${icon('dots',18)}<span>All sports</span></button></div>`
  const chosen=target.querySelector?.('[aria-current]')
  if(chosen&&chosen.parentNode?.id==='sp-scroll'){const sc=chosen.parentNode;sc.scrollLeft=chosen.offsetLeft+chosen.offsetWidth<=sc.clientWidth-15?0:Math.max(0,chosen.offsetLeft-sc.clientWidth*.5+chosen.offsetWidth/2)}
 }
 function allSports(){
  popup('All sports',`<div class="sp-allgrid">${sections.map(([id,title,draw])=>`<div><h3><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="${draw}"/></svg>${title}</h3>${(groups[id]||[id]).map(k=>action(k==='card'?'UFC / MMA':leagues.get(k).label,`open('${k}')`,current()&&c.id===k?'primary':'')).join('')}</div>`).join('')}</div>`,true)
 }
 function open(id,t='board',game='',push=true){
  if(typeof Viewing!=='undefined'&&Viewing.blocked())return
  if(typeof Arena!=='undefined'&&active==='arena')Arena.leave()
  if(id==='card'){
   leave()
   if(roster)go('card')
   else{location.hash='card';location.reload()}
   return
  }
  if(!leagues.has(id))return
  modal.close()
  const change=!current()||c?.id!==id
  active='sport'
  if(change){
   if(tab==='bets'||t==='bets'){betsMode=slip.length?'slip':'plays';ledgerFilter=ledgerStatus='all'}
   uid++;selectedByUser=false;c=leagues.get(id);data=state=directory=articles=props=reportData=null;teamData=new Map();extra=new Map()
   athleteArt.clear();selectedPlayer=null;sideModal++;clearTimeout(searchTimer)
   loadedDir=loadedNews=loadingProps=fetching=firstError=false;day=selected=pickedEvent=matchSearch=articleSearch=boardSearch=focusTeam='';category=standingsGroup='all';detail='overview';marketMode='lines';newsMode='latest';sortBy='rank';oddsQuery=propType=propNeedle='';compare=[];sim={...sim,one:'',two:'',seed:1,adjust:0,neutral:false,window:12}
   if(typeof ProfitDesk!=='undefined')ProfitDesk.mount(false)
   if(typeof DKCards!=='undefined')DKCards.mount(false)
  }
  tab=Object.hasOwn(tabs,t)?t:'board'
  if(game){selectedByUser=true;selected=String(game);if(field())pickedEvent=selected;category='all';boardSearch=''}
  if(push)storeRoute()
  main.setAttribute('data-page','sports');main.setAttribute('data-league',c.id);document.body.classList.add('sp-mode')
  document.title=c.label+' • BetLab'
  leagueBar();navigation()
  if(change)update(false,true)
  else{
   renderPage()
   if(!fetching&&(tab==='board'||tab==='odds'||tab==='bets'&&betsMode==='plays')&&Date.now()-lastBoard>(fastBoard()?20000:85000))update(false,false,fastBoard())
  }
  ensureTab()
  clearInterval(timer)
  timer=setInterval(poll,30000)
  window.scrollTo(0,0)
 }
 function fastBoard(){
  if(tab!=='board'||c.kind==='boxing')return false
  const list=field()?state?.events:state?.games
  return category==='in'&&(!day||day===etDate(Date.now()))||list?.some(g=>g.state==='in'||
    g.state==='pre'&&!g.dateOnly&&Date.parse(g.start)-Date.now()<120000&&Date.now()-Date.parse(g.start)<6*3600000)
 }
 function poll(resumed=false){
  if(!current()||document.hidden||modal.open||fetching)return
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)&&document.activeElement.type!=='date')return
  const optimizer=tab==='bets'&&['plays','optimizer'].includes(betsMode)
  if(tab==='news'&&Date.now()-lastNews>=900000)loadNews(true)
  if(['players','teams','sim'].includes(tab)&&!solo()&&Date.now()-lastDirectory>=1800000)loadDirectory(true)
  if(tab==='odds'&&marketMode==='props'&&Date.now()-lastProps>=90000)loadProps(true)
  if(tab==='sim'&&wxFrame&&weatherCache.get(wxFrame.key)?.until<=Date.now())renderPage()
  const fast=fastBoard()
  const due=resumed||Date.now()-lastBoard>=(fast?25000:85000)
  if(due&&(optimizer||fast||['board','odds','sim','report'].includes(tab)&&(!day||day>=etDate(Date.now()))||
    solo()&&['teams','players'].includes(tab)&&Date.now()-lastBoard>300000))update(false,false,fast)
 }
 function resume(){if(current()){renderPage();poll(true)}}
 function leave(){
  uid++;clearInterval(timer);clearTimeout(searchTimer);sideModal++
  document.body?.classList?.remove('sp-mode')
  if(typeof document!=='undefined')document.title='BetLab • Sports dashboard'
 }
 function storeRoute(){
  const hash='#sport/'+c.id+'/'+tab+(selected&&tab==='board'&&!day?'/'+sid(selected):'')
  if(location.hash!==hash)window.history.pushState(null,'',hash)
 }
 function route(key){
  if(typeof Viewing!=='undefined'&&Viewing.on()&&(!key.startsWith('arena/')||!Viewing.allowed(key.slice(6)))){
   key='arena/'+Viewing.target()
   subLocation(key)
  }
  if(typeof Arena!=='undefined'&&Arena.route(key))return true
  if(active==='arena'&&typeof Arena!=='undefined')Arena.leave()
  const match=/^sport\/([-a-z0-9]+)(?:\/([a-z]+))?(?:\/([\w.:-]+))?$/.exec(key)
  if(match&&leagues.has(match[1])){open(match[1],match[2],match[3],false);return true}
  if(current())leave()
  return IRL.route(key)
 }
 function archiveNav(id){
  document.body?.classList?.[id==='ufc'?'remove':'add']('sp-mode')
  if(id==='ufc'){leagueBar('card');setNav();return}
  c=leagues.get(id);tab='report';leagueBar(id);navigation()
 }
 function navigation(){
  const order=['board','sim','players','teams','odds','bets','news','report']
  el('nav').innerHTML=order.map(k=>{
   const [ic,name,small]=tabs[k]
   const title=k==='teams'&&solo()?'Rankings':k==='board'&&field()?'Events':name
   return `<button class="sp-nav-${k} ${k===tab?'active':''}" ${k===tab?'aria-current="page"':''} onclick="Sports.open('${c.id}','${k}')">${icon(ic)}<span>${title}</span><span class="abbrev">${k==='board'&&field()?'Events':small}</span></button>`
  }).join('')+`<button class="sp-nav-more ${['teams','report','news'].includes(tab)?'active':''}" onclick="Sports.more()">${icon('dots')}More</button>`
  if(!el('tools').querySelector?.('[aria-label="Search athletes"]'))el('tools').innerHTML=`<button class="sbtn" aria-label="Search athletes" onclick="Sports.search() ">${icon('search',21)}</button><button class="sbtn" aria-label="Sources and coverage" onclick="Sports.sources()">${icon('data',20)}</button>${accountControl()}`
 }
 function more(){
  popup(c.label,`<div class="extraNav">${['teams','news','report'].map(k=>`<button onclick="Sports.open('${c.id}','${k}')">${icon(tabs[k][0])}${k==='teams'&&solo()?'Rankings':tabs[k][1]}${icon('down')}</button>`).join('')}</div>`)
 }
 function ensureTab(){
  if(['players','teams','sim'].includes(tab)&&!solo())loadDirectory()
  if(tab==='news')loadNews()
  if(tab==='odds'&&marketMode==='props'){loadDirectory();loadProps()}
 }
 function setData(d){
  data=d
  if(solo())rememberPhotos(d.players)
  const games=[...new Map([...(d.games||[])].filter(g=>g.a&&g.b).map(g=>[String(g.id),g])).values()]
  const history=[...(d.history||[]),...games.filter(g=>g.state==='post')]
  const model=M.build(c,history)
  model.learning=d.learning
  const allGames=day?games:[...new Map([...games,...model.history.slice(-150)].map(x=>[getId(x),x])).values()]
  const priority=g=>liveNow(g)?0:scheduled(g)?1:g.state==='post'?3:2
  allGames.sort((a,b)=>priority(a)-priority(b)||(priority(a)===3?-1:1)*(Date.parse(a.start)-Date.parse(b.start)))
  const events=[...(d.events||[])].sort((a,b)=>priority(a)-priority(b)||(priority(a)===3?-1:1)*(Date.parse(a.start)-Date.parse(b.start)))
  state={games:allGames,events,model,fieldPlayers:field()?M.fieldForm(events,d.players||[]):[]}
  reportData=null
  if(typeof MatchFocus!=='undefined')MatchFocus.refresh()
  if(!me())selected=getId(allGames.find(liveNow)||allGames.find(g=>favoriteGame(g)&&scheduled(g))||allGames.find(g=>future(g)&&priced(g))||allGames[0])
  if(!events.some(x=>getId(x)===pickedEvent))pickedEvent=getId(events.find(liveNow)||events.find(scheduled)||events.find(x=>x.field?.length)||events[0])
 }
 async function update(force=false,first=false,fast=false){
  lastBoard=Date.now()
  const seq=++requestId,job=uid
  const entrance=first&&el('fl-arrival')?.finished
  fetching=true
  const apply=(d,preview=false)=>{
   if(job!==uid||seq!==requestId||!current())return
   // Fetch new reports without dropping the table a reader is using.
   for(const [key,entry] of extra)if(key.startsWith('game')&&(force||entry?.game?.state!=='post'))invalidateGame(key)
   if(!preview&&data&&first&&detail==='overview'&&!selectedByUser){
    selected=''
    if(field())pickedEvent=''
   }
   setData(d);renderPage()
  }
  const url=path('board')+'?day='+day.replaceAll('-','')+(fast?'&live=1':'')
  if(first||!data)renderPage()
  // Start both requests immediately. Avoid rendering hundreds of rows twice
  // during login if the network already caught up with the cached board.
  let received=false
  if(first&&!day)api(url+'&cached=1').then(async d=>{
   if(entrance)await entrance
   if(!received&&!data&&(fetching||firstError))apply(d,true)
  }).catch(()=>{})
  try{
   const d=await api(url+(force?'&sync=1':''))
   received=true
   if(entrance)await entrance
   const idle=data&&ViewPosition.idle()
   if(idle)await idle
   if(seq!==requestId||job!==uid)return
   fetching=false;firstError=false;apply(d)
   if(force&&!fast)notify(boardDelayed()?'Showing the last available update':d.partial?'Partial scoreboard update':'Scoreboard checked')
  }catch{
   if(entrance)await entrance
   if(seq!==requestId||job!==uid)return
   fetching=false;firstError=true
   if(current())renderPage()
  }
 }
 function refreshAll(){
  if(tab==='news'){loadedNews=false;loadNews(true)}
  if(['teams','players'].includes(tab)&&!solo()){loadedDir=false;teamData.clear();loadDirectory(true)}
  if(tab==='odds'&&marketMode==='props')loadProps(true)
  for(const key of extra.keys())if(!key.startsWith('game')&&key!=='limit')extra.delete(key)
  if(me()&&future(me()))wxForecast(me(),true)
  update(true)
  const status=tab==='board'&&data&&main.querySelector?.('.sp-sync small')
  if(status?.firstChild)status.firstChild.nodeValue='Checking sources…'
  else renderPage()
 }
 function changeDate(v){
  if(v&&(!/^20\d\d-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||etDate(Date.parse(v+'T16:00Z'))!==v))return
  day=v;selectedByUser=false;data=state=null;firstError=false;category='all';detail='overview';selected=boardSearch='';sim.one=sim.two=''
  storeRoute();update(true)
 }
 function title(){
  const options=groups[group(c.id)]
  const headerLabel=tab==='teams'&&solo()?'Rankings':tab==='board'&&field()?'Events':tabs[tab][1]
  const chooser=options?`<select class="sp-league" aria-label="League" onchange="Sports.open(this.value,'${tab}')">${opts(options.map(id=>[id,leagues.get(id).label]),c.id)}</select>`:`<span class="sp-leagueword">${e(c.label)}</span>`
  const stamp=tab==='news'?articles:tab==='odds'&&marketMode==='props'?props:['players','teams'].includes(tab)&&!solo()?directory:data
  return `<div class="sp-title"><div>${chooser}<h1>${headerLabel}</h1></div><div class="sp-sync">${tab==='board'?IRL.archiveLink(c.id,'Results'):''}<small>${fetching?'Checking sources…':firstError||stamp?.origin==='saved'||stamp?.stale?'Saved snapshot':stamp?.partial?'Partial feed':stamp?.checked?'Checked':'League feed'}<b>${stamp?.checked?textDate(stamp.checked):''}</b></small>${action('Refresh','refreshAll()','subtle','sync')}</div></div>`
 }
 function renderPage(){
  if(!current())return
  const prev=el('sp-list')
  const hold=prev&&ViewPosition.scroller(prev,'.sp-game')
  const typing=document.activeElement?.id==='sp-findgame'?document.activeElement:null
  const body=data||['news','bets'].includes(tab)||(['players','teams'].includes(tab)&&!solo())?({board:boardPage,sim:simPage,players:playersPage,teams:standings,odds:oddsPage,bets:betsPage,news:newsPage,report:reportPage})[tab]():firstError?unavailable():loading(c.label)
  const part=tab==='board'?[day,category,field()?pickedEvent:selected,detail]:tab==='bets'?betsMode:tab==='odds'?marketMode:tab==='news'?newsMode:''
  const restore=ViewPosition.capture(main,c.id+'/'+tab+'/'+part)
  const archive=tab==='report'?'<div class="irla-report"><p>Review predictions recorded before each event.</p>'+IRL.archiveLink(c.id)+'</div>':''
  ViewPosition.paint(main,title()+(tab==='bets'&&betsMode!=='log'?AccountJournal.account():'')+archive+`<div class="sp">${body}</div>`)
  Studio.restore(main,tab==='board'?c.id+':'+selected:'')
  if(el('sp-list')){
   const list=el('sp-list')
   hold?.(list)
   const target=list.querySelector?.('.sp-selected')
   if(target&&!prev){
    const rect=target.getBoundingClientRect(),area=list.getBoundingClientRect()
    if(rect.bottom>area.bottom)list.scrollTop=rect.top-area.top
    if(rect.right>area.right)list.scrollLeft=rect.left-area.left
   }
  }
  restore?.()
  if(!restore&&typing){
   const search=el('sp-findgame')
   search?.focus({preventScroll:true})
   search?.setSelectionRange(typing.selectionStart,typing.selectionEnd)
  }
 }
 function sources(){
  const available=athletes()
  const feed=firstError?'Refresh failed':!data?'Loading':data.origin==='saved'||data.stale?'Saved snapshot':data.partial?'Partial update':data.origin==='cache'?'Cached update':'Provider response'
  popup('Coverage · '+e(c.label),`<div class="sp">${kv('Board source',feed)}${kv('Latest board',textDate(data?.checked))}${kv('Completed results',state?.model.history.length||0)}${kv('Athletes in this index',available.length)}${kv('With stats or logs in this index',available.filter(x=>x.stats?.length||x.logs?.length).length)}${kv('Current DraftKings games',state?.games.filter(currentQuote).length||0)}${kv('Games with listed prices',state?.games.filter(g=>future(g)&&priced(g)).length||0)}
   <p>Schedules, results, roster details and news come from ESPN where available. CFL.ca, school athletics departments and individual competition sources supply additional coverage. The roster index is a dated snapshot. Open a team or search for an athlete to check for updates. Some schools and leagues publish only partial rosters. Dates use Eastern time.</p>
   <p>Game-hour forecasts come from Open-Meteo or the National Weather Service. Selected outdoor forecasts scale both teams’ scoring using illustrative, uncalibrated assumptions. Fixed roofs and unconfirmed exposure receive no automatic adjustment. Short rest can affect projections. Absence scenarios are manual.</p><p>Lines come from DraftKings via ESPN. Selected player props come from DraftKings via BettingPros. The visible scoreboard checks every 30 seconds near game time or with Live selected, and every 90 seconds otherwise. Live requires a recent in-progress report. Boxing has schedules and results only. The tracker keeps price changes observed here and published openers. A saved price can differ from the sportsbook.</p>
   ${action('Model report',`open('${c.id}','report')`,'primary')} ${link('https://sportsbook.draftkings.com/help/general-betting-rules/market-rules','Market rules')}</div>`)
 }
 function favoriteGame(g){return sides(g).some(x=>favorites.includes(c.id+':'+getId(x)))}
 function unavailable(){
  const dates=tab==='board'?'<div class="sp-box sp-asidehead">'+datePick()+'</div>':''
  const message=day?'Could not check the schedule for '+when(day)+'.':'Could not check the latest schedule.'
  const retry=action('Retry','refreshAll()','primary','sync')
  return dates+empty('Feed unavailable',message,retry+(day&&tab!=='board'?action('Latest slate',"changeDate('')",'subtle'):''))
 }
 function datePick(){
  return `<div class="sp-date">${action('Latest',"changeDate('')",day?'':'sp-on')}<button aria-label="Previous day" onclick="Sports.changeDate('${dateShift(day,-1)}')">‹</button><input type="date" aria-label="Select game date" value="${day||etDate(Date.now())}" onchange="Sports.changeDate(this.value)"><button aria-label="Next day" onclick="Sports.changeDate('${dateShift(day,1)}')">›</button></div>`
 }
 function filtered(){
  return state.games.filter(g=>(
   category==='all'||category==='in'&&liveNow(g)||category==='pre'&&scheduled(g)||category==='post'&&g.state==='post'||
   category==='dk'&&priced(g)&&future(g)||category==='stars'&&favoriteGame(g)
  )&&norm([g.a.name,g.b.name,g.name,g.a.abbr,g.b.abbr].join(' ')).includes(norm(boardSearch)))
 }
 function gameStatus(g){
  if(g.state==='post')return g.status||'Final'
  if(liveNow(g))return g.status||'In progress'
  if(g.state==='in')return 'Last score · '+textDate(g.checked||data.checked)
  if(g.dateOnly)return 'Time pending'
  return future(g)?smalldate(g):'Awaiting update'
 }
 function gameRows(rows){
  return rows.map(g=>`<div class="fh-game"><button class="sp-game ${getId(g)===selected?'sp-selected':''}" onclick="Sports.pick('${sid(g.id)}',true)"><span class="sp-info"><small class="${liveNow(g)?'green':''}">${e(gameStatus(g)+(g.state==='post'||g.dateOnly?' · '+when(g.start):''))}</small>${favoriteGame(g)?'★ ':''}${future(g)&&priced(g)?'<small>'+(currentQuote(g)?'DK':'Saved DK')+'</small>':''}</span>${sides(g).map((x,j)=>`<span class="sp-game-team">${portrait(x)}<span>${e(x.name)}</span><b class="${winner(g,j)?'green':''}">${scoreOrPrice(g,j)}</b></span>`).join('')}</button></div>`).join('')
 }
 function scoreStrip(){
  const list=field()?state.events:state.games
  const live=list.filter(liveNow),stale=boardDelayed()
  const stamp=live.length?live.map(g=>g.checked||data.checked).sort()[0]:data.checked
  const status=live.length?live.length+' live':fetching?'Checking scores…':c.kind==='boxing'?'Schedule & results':
   firstError||data.origin==='saved'?'Saved schedule':data.summaryOnly||data.partial?'Partial update':stale?'Update delayed':'Scoreboard'
  const updated=!stamp?'Time unavailable':freshStamp(stamp)?when(stamp,'time')+' ET':textDate(stamp)
  return `<div class="sp-feed-line${live.length?' sp-now':''}" role="status"><span>${e(status)}</span><span>${!live.length&&stale?'As of ':''}${e(updated)}${fastBoard()?' · 30s refresh':''}</span></div>`
 }
 function noGames(){
  const games=state.games
  const recent=games.filter(g=>g.state==='post').sort((a,b)=>Date.parse(b.start)-Date.parse(a.start))[0]
  const next=games.filter(scheduled).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))[0]
  const pending=games.filter(g=>g.state==='in'&&!liveNow(g)||g.state==='pre'&&!g.dateOnly&&!future(g)&&Date.now()-Date.parse(g.start)<12*3600000)
  const today=etDate(Date.now()),dated=day&&day!==today
  let title,copy
  if(boardSearch){
   title='No matching games'
   copy='Clear the search to see all matchups for the selected schedule.'
  }else if(category==='in'){
   if(c.kind==='boxing'){
    title='Live scoring unavailable'
    copy='Boxing coverage includes the schedule and reported results.'
   }else if(dated){
    title='Viewing '+when(day)
    copy='Live shows games in progress. Switch to the current schedule or show all games for this date.'
   }else if(fetching&&!games.some(liveNow)){
    title='Checking live scores…'
    copy='Waiting for the latest game reports.'
   }else if(boardDelayed()||pending.length||data.partial){
    title='No live scores confirmed'
    copy=pending.length?'Waiting for a game update. Scheduled start times alone don’t confirm play.':'Live coverage is incomplete. Check again shortly.'
   }else{
    title='No games live right now'
    copy=next?'Keep Live open. The board will update automatically when play is confirmed.':'No games are currently reported in progress.'
   }
  }else if(!games.length){
   title=boardDelayed()?'Schedule unavailable':day?'No games on '+when(day):'No scheduled games'
   copy=boardDelayed()?'Refresh to check the provider again.':'Try the latest schedule or a different date.'
  }else{
   const messages={
    pre:['No upcoming games','Check results or choose another date.'],
    post:['No final scores yet','Completed games will appear here when results are confirmed.'],
    stars:['No favorites on this schedule','Follow a team or athlete on their profile to see their games here.'],
    dk:['No DraftKings lines listed','This schedule has no upcoming matchups with listed DraftKings prices.']
   }
   const message=messages[category]||['No matching games','Try another date or filter.']
   title=message[0];copy=message[1]
  }
  const snapshot=(g,label)=>g?`<button class="sp-context" onclick="Sports.pick('${sid(g.id)}')"><span class="sp-info"><b>${label}</b><small>${e(g.state==='post'?when(g.start):g.dateOnly?when(g.start)+' · Time pending':smalldate(g))}</small></span>${[g.b,g.a].map(t=>`<span class="sp-game-team">${portrait(t)}<span>${e(t.name)}</span>${g.state==='post'?'<b>'+activeScore(t)+'</b>':''}</span>`).join('')}</button>`:''
  const cards=!boardSearch&&category==='in'?[
   snapshot(pending[0],'Awaiting update'),snapshot(next,'Up next'),snapshot(recent,'Last final')
  ].filter(Boolean).slice(0,2).join(''):''
  const actions=[
   games.length?action(boardSearch?'Clear search':'Show all games','clearFilters()','primary'):'',
   day?action('Latest slate',"changeDate('')",games.length?'subtle':'primary'):'',
   !games.length||boardDelayed()||pending.length?action('Retry','refreshAll()','subtle','sync'):'',
   category==='stars'||!games.length?action('Athletes',`open('${c.id}','players')`,'subtle'):''
  ].join('')
  return `<div class="sp-standby"><h3>${e(title)}</h3>${sub(e(copy))}${cards?'<div class="sp-contexts">'+cards+'</div>':''}<div class="sp-wrap">${actions}</div></div>`
 }
 function boardPage(){
  if(field())return scoreStrip()+fieldPage()
  const rows=filtered()
  const keep=category==='in'&&earlier&&readingRecap(me())&&!boardSearch
  if(!keep&&!rows.some(g=>getId(g)===selected))selected=getId(rows[0])
  const g=me()
  return (c.kind==='tennis'?calendarList():'')+`<div class="sp-layout${g?'':' sp-no-selection'}"><aside class="sp-box sp-aside"><div class="sp-asidehead">
   ${datePick().replace('</div>',`<button class="sp-searchicon" aria-label="Search matchups" onclick="Sports.findToggle()">${icon('search',17)}</button></div>`)}
   <div class="sp-input ${boardSearch?'sp-expanded':''}">${icon('search',17)}<input id="sp-findgame" type="search" value="${e(boardSearch)}" placeholder="Find a matchup" oninput="Sports.findGame(this.value)"></div>
   ${switcher([['all','All'],['in','Live'],['pre','Next'],['post','Final'],['dk','DK'],['stars','★']],category,'filter')}</div>
   ${scoreStrip()}${rows.length?'<div id="sp-list">'+gameRows(rows)+'</div>':noGames()}</aside>
   ${g?'<div class="sp-stage" id="sp-stage">'+matchPage(g)+'</div>':''}</div>`
 }
 function clearFilters(){boardSearch='';filter('all')}
 function filter(v,typing=false){
  selectedByUser=true
  category=v;detail='overview'
  if(v==='in'&&!typing&&!fetching&&c.kind!=='boxing'&&(!day||day===etDate(Date.now())))update(true,false,true)
  renderPage()
  if(el('sp-list'))el('sp-list').scrollLeft=el('sp-list').scrollTop=0
 }
 function findToggle(){
  const node=el('sp-findgame')
  if(node.parentElement.classList.toggle('sp-expanded'))node.focus()
  else if(boardSearch)findGame('')
 }
 function findGame(s){boardSearch=s;filter(category,true)}
 function pick(id,keep=false){
  selectedByUser=true
  const local=tab==='board'&&keep&&el('sp-list')?.querySelector?.('.sp-selected')
  if(!keep){category='all';boardSearch=''}
  tab='board';selected=id;detail='overview';modal.close()
  const chosen=local&&Array.from(el('sp-list').querySelectorAll('.sp-game')).find(n=>n.getAttribute('onclick')===`Sports.pick('${sid(id)}',true)`)
  if(chosen&&me()){
   local.classList.remove('sp-selected');chosen.classList.add('sp-selected')
   ViewPosition.remember(main,c.id+'/board/'+[day,category,selected,detail])
   refreshMatch(me(),false)
  }else{navigation();renderPage()}
  storeRoute()
  ViewPosition.reveal(el('sp-stage'))
 }
 function formChips(f){
  return `<span class="sp-form">${f.slice(0,5).reverse().map(r=>`<i class="${r.win===1?'w':r.win===0?'l':'d'}" title="${e(when(r.date)+' · '+r.opp.name+' '+(r.scoreText||r.for+'–'+r.against))}">${r.win===1?'W':r.win===0?'L':'D'}</i>`).join('')}</span>`
 }
 function teamAction(x){return solo()?`player('${sid(x.id)}')`:`team('${sid(x.id)}')`}
 function stage(g,model,simulated=false){
  const play=isResult(g)&&!simulated
  return `<div class="sp-hero" style="--left:${teamColor(g.a,'#1e70a5')};--right:${teamColor(g.b,'#7e4eba')}">
    ${venueArt(c.kind)}<div class="sp-hero-date">${badge(simulated?'Simulation':play||g.dateOnly||!future(g)?gameStatus(g):when(g.start,'full'),liveNow(g)?'sp-lime':'')} ${e(simulated?(solo()?'Head to head':g.neutral?'Neutral site':'First team at home'):solo()?[g.dateOnly&&when(g.start),g.name,g.venue].filter(Boolean).join(' · '):g.venue||g.name||c.label)}</div>
    <div class="sp-match">${[g.a,null,g.b].map((x,j)=>x?`<button class="sp-club" onclick="Sports.${teamAction(x)}">${portrait(x,'sp-crest')}<strong>${e(x.name)}</strong><small>${e([x.rank?'#'+x.rank:'',typeof x.record==='string'?x.record:'',home()&&!g.neutral?(j?'Away':'Home'):''].filter(Boolean).join(' · '))}</small>${formChips((model?.[j?'b':'a']||M.stat(state.model,x)).form)}</button>`:`<div class="sp-mid">${play?`<strong>${activeScore(g.a)} <i>–</i> ${activeScore(g.b)}</strong><small>${e(when(g.start))}</small>`:`<em>VS</em>${simulated||g.dateOnly?'':`<small>${e(when(g.start,'time'))} ET</small>`}`}</div>`).join('')}</div>
   ${model?(Studio.teamProb(g,model,simulated)||modelStrip(g,model)):play?'':sub(!simulated&&!future(g)?'Waiting for updated event status.':'Insufficient history for an independent forecast.')}</div>`
 }
 function modelStrip(g,m){
  const p=m.probs
  return `<div class="sp-probs"><div class="sp-info"><strong>${pct(p[0])}</strong><span>${m.draws?'Draw '+pct(p[2])+' · ':''}${num(m.runs)} simulations</span><strong>${pct(p[1])}</strong></div><div class="sp-split"><i style="width:${p[0]*100}%"></i>${m.draws?`<i style="width:${p[2]*100}%"></i>`:''}<i style="width:${p[1]*100}%"></i></div></div>`
 }
 function focusEvent(){
  const league=c.id,source=()=>field()?state?.events?.find(x=>getId(x)===pickedEvent):me()
  const id=getId(source())
  MatchFocus.sport(()=>{
   if(!current()||c.id!==league||tab!=='board')return null
   const raw=source()
   if(!raw||getId(raw)!==id)return null
   const g={id:league+':'+id,league,event:id,a:raw.a?.name||raw.name,b:raw.b?.name||'',state:raw.state,
    status:raw.status,start:raw.start,dateOnly:raw.dateOnly,stamp:raw.checked||data.checked,
    stale:raw.saved||data.stale||data.origin==='saved',
    score:raw.a?.score!=null&&raw.b?.score!=null?raw.a.score+' – '+raw.b.score:''}
   return {g,raw,data}
  })
 }
 function matchPage(g){
  const {m:forecast,widget}=future(g)?wxProjection(g):{m:null,widget:''}
  return stage(g,forecast)+(typeof MatchFocus!=='undefined'?action('Matchup focus','focusEvent()','subtle mf-launch'):'')+(typeof Pulse!=='undefined'?Pulse.tools(c.id,g):'')+liveRecap(g)+IRL.finalButton(c,g)+widget+`${c.kind==='tennis'&&g.a.sets?.length&&g.b.sets?.length?panel('Set scores',table(['Player',...g.a.sets.map((_,i)=>'Set '+(i+1))],sides(g).map(x=>[e(x.name),...x.sets.map(e)]))):''}<div class="sp-sub">${switcher([['overview','Overview'],['form','Head to head'],...home()?[['box','Game data']]:[],['prices','Lines']],detail,'focusView')}${action('Simulate',`simulateGame('${sid(g.id)}')`,'primary','sim')}</div>`+
   '<div id="sp-report">'+matchReport(g,forecast)+'</div>'
 }
 function matchReport(g,forecast){
  return (detail==='form'?matchHistory(g):detail==='box'?boxView(g):detail==='prices'?linePanel(g):
   (future(g)&&priced(g)?quickMarkets(g):'')+(forecast?modelDetails(g,forecast)+teamTrend(g):matchHistory(g))+(isResult(g)&&home()?boxView(g):''))+
   `<div class="sp-credit">${g.link?link(g.link,'Event source'):''} ${data.origin==='saved'||g.saved?'Saved schedule · ':''}${textDate(g.checked||data.checked)}</div>`
 }
 // Only the selected game's report changed. Leave the matchup list,
 // filters and search field mounted (including the mobile keyboard).
 function refreshMatch(g,retain=true){
  const stage=el('sp-stage')
  if(!stage||!main.contains(stage)||!g||field())return renderPage()
  const restore=retain&&ViewPosition.capture(stage)
  ViewPosition.paint(stage,matchPage(g))
  Studio.restore(main,c.id+':'+selected)
  if(restore)restore()
 }
 // These actions do not change the scoreboard, its team crests or the
 // matchup picker. Keep all of them connected to the document.
 function updateReport(g){
  const report=el('sp-report')
  if(!report||!main.contains(report))return renderPage()
  const forecast=detail==='overview'&&future(g)?wxProjection(g).m:null
  ViewPosition.paint(report,matchReport(g,forecast))
 }
 function focusView(v){
  selectedByUser=true;detail=v
  const g=me()
  if(!g||!main.contains(el('sp-report')))return renderPage()
  ViewPosition.remember(main,c.id+'/board/'+[day,category,selected,detail])
  for(const b of main.querySelectorAll('.sp-sub .sp-switch [aria-pressed]')){
   const on=b.getAttribute('onclick')===`Sports.focusView('${v}')`
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
  }
  updateReport(g)
 }
 /* LIVE RECAP */
 /* WEATHER */
 /* DETAILS */
 /* WAGER */
 function adjacent(dir){
  if(!current()||field()||tab!=='board')return
  const list=filtered(),i=list.findIndex(g=>getId(g)===selected)
  if(i>=0&&list[i+dir])pick(getId(list[i+dir]),true)
 }
 return {archiveNav,adjacent,focusEvent,favorites:()=>favorites.slice(),pulseField:()=>current()&&field()?{c,g:state?.events?.find(x=>getId(x)===pickedEvent)}:null,pulseEvent:()=>current()&&me()?{g:me(),c}:null,syncFavorites:v=>{favorites=v;try{accountStorage.setItem('fl2-favorites',JSON.stringify(v))}catch{}},resume,open,toggleRecap,leave,route,current,leagueBar,renderPage,allSports,more,search,sources,refreshAll,clearFilters,filter,pick,changeDate,findGame,findToggle,focusView,
  competitor,badge:artBadge,teamMark,logoTag,failedLogo,...detailActions,...wagerActions,...weatherActions}
})()
