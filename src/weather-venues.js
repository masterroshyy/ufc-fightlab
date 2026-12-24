// Venue coordinates for weather grids (rounded to ~100 m), not navigation.
// 2026 NFL and MLB venue lists, NFL International Games schedule, MapsMaker
// NFL stadiums map, and individual stadium coordinates on Wikipedia.
// Roof describes field coverage. Retractable does not assert today's position.
// Match only explicit names: nominal home teams can be playing at neutral sites.
const WeatherVenues=(()=>{
 const byName=new Map()
 const key=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/&amp;/g,'&').replace(/&/g,'and').replace(/[^a-z0-9]/g,'')
 function add(roof,rows,prefix=''){
  for(const [lat,lon,name,...aliases] of rows){
   const venue=Object.freeze({lat,lon,roof,name})
   for(const alias of [name,...aliases])byName.set(prefix+key(alias),venue)
  }
 }

 // NFL. SoFi's canopy covers the field, though the sides are open.
 add('fixed',[
  [36.091,-115.183,'Allegiant Stadium'],
  [29.951,-90.081,'Caesars Superdome','Mercedes-Benz Superdome','Louisiana Superdome'],
  [42.340,-83.046,'Ford Field'],
  [33.953,-118.339,'SoFi Stadium'],
  [44.974,-93.258,'U.S. Bank Stadium']
 ])
 add('retractable',[
  [32.747,-97.095,'AT&T Stadium','Cowboys Stadium'],
  [39.760,-86.164,'Lucas Oil Stadium'],
  [33.755,-84.401,'Mercedes-Benz Stadium'],
  [29.685,-95.411,'Reliant Stadium','NRG Stadium'],
  [33.528,-112.263,'State Farm Stadium','University of Phoenix Stadium']
 ])
 add('open',[
  [40.447,-80.016,'Acrisure Stadium','Heinz Field'],
  [39.049,-94.484,'Arrowhead Stadium','GEHA Field at Arrowhead Stadium','GEHA Field at Arrowhead'],
  [35.226,-80.853,'Bank of America Stadium'],
  [39.744,-105.020,'Empower Field at Mile High','Sports Authority Field at Mile High'],
  [30.324,-81.637,'EverBank Stadium','TIAA Bank Field','EverBank Field'],
  [42.091,-71.264,'Gillette Stadium'],
  [25.958,-80.239,'Hard Rock Stadium'],
  [42.773,-78.792,'Highmark Stadium','New Highmark Stadium','Highmark Stadium (Orchard Park)'],
  [41.506,-81.700,'Huntington Bank Field','Cleveland Browns Stadium','FirstEnergy Stadium (Cleveland)'],
  [44.501,-88.062,'Lambeau Field'],
  [37.403,-121.970,"Levi's Stadium"],
  [39.901,-75.168,'Lincoln Financial Field'],
  [47.595,-122.332,'Lumen Field','CenturyLink Field'],
  [39.278,-76.623,'M&T Bank Stadium'],
  [40.814,-74.075,'MetLife Stadium'],
  [36.167,-86.771,'Nissan Stadium','Nissan Stadium (Nashville)'],
  [38.908,-76.865,'Northwest Stadium','FedExField','Commanders Field'],
  [39.095,-84.516,'Paycor Stadium','Paul Brown Stadium'],
  [27.976,-82.503,'Raymond James Stadium'],
  [41.862,-87.617,'Soldier Field']
 ])

 // MLB. Sacramento hosts the Athletics. The Rays have returned to Tropicana.
 add('fixed',[[27.768,-82.653,'Tropicana Field']])
 add('retractable',[
  [43.028,-87.971,'American Family Field','Miller Park'],
  [33.445,-112.067,'Chase Field'],
  [29.757,-95.356,'Daikin Park','Minute Maid Park'],
  [32.751,-97.083,'Globe Life Field'],
  [25.778,-80.220,'loanDepot park','Marlins Park'],
  [43.641,-79.389,'Rogers Centre','SkyDome'],
  [47.591,-122.333,'T-Mobile Park','Safeco Field']
 ])
 add('open',[
  [33.800,-117.883,'Angel Stadium','Angel Stadium of Anaheim'],
  [38.623,-90.193,'Busch Stadium'],
  [40.757,-73.846,'Citi Field'],
  [39.906,-75.166,'Citizens Bank Park'],
  [42.339,-83.049,'Comerica Park'],
  [39.756,-104.994,'Coors Field'],
  [34.074,-118.240,'Dodger Stadium'],
  [42.346,-71.098,'Fenway Park'],
  [39.098,-84.507,'Great American Ball Park'],
  [39.051,-94.481,'Kauffman Stadium'],
  [38.873,-77.008,'Nationals Park'],
  [37.779,-122.389,'Oracle Park','AT&T Park'],
  [39.284,-76.622,'Oriole Park at Camden Yards','Camden Yards'],
  [32.707,-117.157,'Petco Park'],
  [40.447,-80.006,'PNC Park'],
  [41.496,-81.685,'Progressive Field'],
  [41.830,-87.634,'Rate Field','Guaranteed Rate Field'],
  [38.580,-121.514,'Sutter Health Park','Raley Field'],
  [44.982,-93.278,'Target Field'],
  [33.890,-84.468,'Truist Park','SunTrust Park'],
  [41.948,-87.656,'Wrigley Field'],
  [40.829,-73.926,'Yankee Stadium']
 ])

 // Grapefruit and Cactus leagues, including Tampa's 2025 temporary park.
 add('open',[
  [27.980,-82.507,'George M. Steinbrenner Field','Steinbrenner Field'],
  [27.972,-82.732,'BayCare Ballpark'],
  [26.548,-81.763,'JetBlue Park at Fenway South','JetBlue Park'],
  [27.034,-82.320,'CoolToday Park'],
  [26.999,-82.182,'Charlotte Sports Park'],
  [27.486,-82.570,'LECOM Park'],
  [28.075,-81.951,'Publix Field at Joker Marchant Stadium','Joker Marchant Stadium'],
  [27.348,-82.517,'Ed Smith Stadium'],
  [28.004,-82.786,'TD Ballpark'],
  [27.325,-80.404,'Clover Park'],
  [26.891,-80.116,'Roger Dean Chevrolet Stadium','Roger Dean Stadium'],
  [26.755,-80.113,'CACTI Park of the Palm Beaches','The Ballpark of the Palm Beaches'],
  [26.538,-81.842,'Lee Health Sports Complex','Hammond Stadium','Hammond Stadium at Lee Health Sports Complex'],
  [33.429,-112.390,'Goodyear Ballpark'],
  [33.628,-112.378,'Surprise Stadium'],
  [33.438,-111.830,'Hohokam Stadium'],
  [33.488,-111.921,'Scottsdale Stadium'],
  [33.514,-112.296,'Camelback Ranch - Glendale','Camelback Ranch'],
  [33.546,-111.885,'Salt River Fields at Talking Stick'],
  [33.632,-112.233,'Peoria Stadium','Peoria Sports Complex'],
  [33.492,-112.173,'American Family Fields of Phoenix'],
  [33.431,-111.882,'Sloan Park'],
  [33.401,-111.970,'Tempe Diablo Stadium']
 ])

 // College bowls, NFL exhibition and international fixtures.
 add('fixed',[[29.417,-98.479,'Alamodome']])
 add('open',[
  [35.067,-106.628,'University Stadium (NM)','University Stadium (Albuquerque)'],
  [21.294,-157.818,'Clarence T.C. Ching Athletics Complex'],
  [30.697,-88.192,'Hancock Whitney Stadium'],
  [33.426,-111.933,'Mountain America Stadium','Sun Devil Stadium'],
  [38.985,-76.507,'Navy-Marine Corps Memorial Stadium'],
  [32.784,-117.123,'Snapdragon Stadium'],
  [33.528,-86.809,'Protective Stadium'],
  [28.539,-81.403,'Camping World Stadium'],
  [31.773,-106.508,'Sun Bowl','Sun Bowl Stadium'],
  [34.161,-118.168,'Rose Bowl','Rose Bowl Stadium'],
  [32.837,-96.784,'Gerald J. Ford Stadium'],
  [32.229,-110.949,'Casino Del Sol Stadium','Arizona Stadium'],
  [35.121,-89.977,'Simmons Bank Liberty Stadium','Liberty Bowl Memorial Stadium'],
  [40.820,-81.398,'Tom Benson Hall of Fame Stadium'],
  [-37.820,144.983,'Melbourne Cricket Ground','Melbourne Cricket Ground (MCG)'],
  [-22.912,-43.230,'Maracanã Stadium','Maracanã','Estádio do Maracanã'],
  [51.556,-0.279,'Wembley Stadium'], // Moving roof panels cover seating only.
  [48.924,2.360,'Stade de France'],
  [48.219,11.625,'Allianz Arena','FC Bayern Munich Arena'],
  [19.303,-99.151,'Estadio Banorte','Estadio Azteca']
 ])
 add('retractable',[
  [40.453,-3.688,'Santiago Bernabéu','Santiago Bernabéu Stadium','Estadio Santiago Bernabéu','Bernabéu Stadium']
 ])
 // Premier League.
 add('open',[
  [52.509,-1.885,'Villa Park'],
  [51.604,-0.066,'Tottenham Hotspur Stadium'],
  [51.475,-0.222,'Craven Cottage'],
  [52.055,1.145,'Portman Road'],
  [53.425,-3.003,'Hill Dickinson Stadium'],
  [53.746,-0.368,'The MKM Stadium','MKM Stadium'],
  [54.976,-1.622,"St. James' Park"],
  [52.448,-1.496,'Coventry Building Society Arena'],
  [53.463,-2.291,'Old Trafford'],
  [51.398,-0.086,'Selhurst Park'],
  [53.778,-1.572,'Elland Road'],
  [50.862,-0.083,'American Express Stadium','American Express Community Stadium','Amex Stadium','Falmer Stadium'],
  [54.914,-1.388,'Stadium of Light'],
  [52.940,-1.133,'The City Ground','City Ground'],
  [53.431,-2.961,'Anfield'],
  [51.491,-0.289,'Gtech Community Stadium','Brentford Community Stadium'],
  [51.555,-0.108,'Emirates Stadium'],
  [50.735,-1.838,'Vitality Stadium','Dean Court'],
  [51.482,-0.191,'Stamford Bridge'],
  [53.483,-2.200,'Etihad Stadium','City of Manchester Stadium']
 ])
 // CFL. Names shared with other grounds (e.g. Kentucky's former
 // Commonwealth Stadium) require the explicit league, never a team guess.
 add('retractable',[
  [49.277,-123.112,'BC Place','BC Place Stadium','Save-On-Foods Field at BC Place Stadium','Save-On-Foods Field at BC Place']
 ])
 add('open',[
  [43.633,-79.419,'BMO Field'],
  [51.070,-114.121,'McMahon Stadium'],
  [50.451,-104.633,'Mosaic Stadium','New Mosaic Stadium','Mosaic Stadium at Taylor Field'],
  [45.398,-75.684,'TD Place Stadium','TD Place','Frank Clair Stadium'],
  [49.808,-97.143,'Princess Auto Stadium','IG Field','Investors Group Field'],
  [45.510,-73.581,'Percival Molson Memorial Stadium','Percival Molson Stadium','Stade Percival-Molson','Molson Stadium']
 ])
 add('open',[
  [53.558,-113.475,'Commonwealth Stadium','Commonwealth Stadium (Edmonton)','The Brick Field at Commonwealth Stadium','Play Alberta Field at Commonwealth Stadium'],
  [43.252,-79.830,'Hamilton Stadium','Tim Hortons Field']
 ],'cfl:')

 // Australian Big Bash. Historical Docklands sponsorship overlaps with
 // Manchester; use the league-qualified alias in preference to the global one.
 add('open',[
  [-37.856,144.980,'Junction Oval','Junction Oval, Melbourne','St Kilda Cricket Ground'],
  [-33.892,151.225,'Sydney Cricket Ground','Sydney Cricket Ground, Sydney'],
  [-31.951,115.889,'Perth Stadium','Optus Stadium','Optus Stadium, Perth'],
  [-33.843,151.068,'Sydney Showground Stadium','Engie Stadium','Spotless Stadium','GIANTS Stadium, Sydney'],
  [-27.486,153.038,'Brisbane Cricket Ground','Brisbane Cricket Ground, Woolloongabba, Brisbane','The Gabba','Gabba','The Gabba, Brisbane'],
  [-42.877,147.374,'Bellerive Oval','Bellerive Oval, Hobart','Ninja Stadium','Blundstone Arena'],
  [-34.916,138.596,'Adelaide Oval','Adelaide Oval, Adelaide'],
  [-35.318,149.135,'Manuka Oval','Manuka Oval, Canberra']
 ])
 add('open',[
  [-37.820,144.983,'Melbourne Cricket Ground','MCG','Melbourne Cricket Ground, Melbourne'],
  [-33.892,151.225,'Sydney Cricket Ground','SCG'],
  [-33.843,151.068,'Sydney Showground Stadium','GIANTS Stadium']
 ],'bbl:')
 add('retractable',[[-37.816,144.948,'Docklands Stadium','Marvel Stadium','Etihad Stadium']],'bbl:')
 function find(name,leagueId){
  const alias=key(name)
  return byName.get(key(leagueId)+':'+alias)||byName.get(alias)||null
 }
 return Object.freeze({find})
})()
