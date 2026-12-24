// Only follow the specific cross-reference published in FightMatrix's HTML.
// No HTTP requests, dynamic code, or arbitrary domains.
export function tapologyURL(html){
  if(typeof html!=='string')return null;
  const urls=new Set();
  for(const m of html.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(https?:\/\/(?:www\.)?tapology\.com\/fightcenter\/fighters\/[a-zA-Z0-9_%-]{1,180}\/?)\1/gi)){
    const url=new URL(m[2]);
    let slug;
    try {slug=decodeURIComponent(url.pathname.split('/')[3]);} catch {continue;}
    if(!/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,179}$/u.test(slug))continue;
    urls.add('https://www.tapology.com/fightcenter/fighters/'+encodeURIComponent(slug));
  }
  return urls.size===1?[...urls][0]:null;
}
