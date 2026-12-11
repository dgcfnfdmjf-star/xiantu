// Keep early casts readable without reviving the legacy particle effects (which
// consume gameplay RNG). The full skill renderer replaces this hook when ready.
window.playInkSkillV2854=function(name,element,side,source){
 const label=document.getElementById('inkFxNameV2854');
 if(label&&gameState==='combat')label.textContent=(source==='passive'?'被动':side==='enemy'?'敌方':'我方')+' · '+name;
 return true;
};

// Idle art uses the same species, positions and foot shadows as the illustrated arena.
const duelStillKeysV2868126=['wolf','frost-wolf','fox','tiger','ape','serpent','spider','eagle','phoenix','dragon','rabbit','turtle','bat','treant','golem','bandit','cultivator','demon-general','ghost','celestial-guard','war-spirit','mist-lord','blood-elder'];
function showDuelStillV2868126(host,key,tribulation){
 const index=duelStillKeysV2868126.indexOf(key);
 if(!host||tribulation)return;
 const stage=document.createElement('div');
 stage.className='duel25-poster';stage.setAttribute('aria-hidden','true');
 if(index>=0){
  const foe=document.createElement('div'),image=document.createElement('img');
  foe.className='duel25-still-foe';
  foe.style.backgroundPosition=(index%5*25)+'% '+(Math.floor(index/5)*25)+'%';
  image.alt='';image.decoding='async';image.draggable=false;
  image.onload=()=>foe.classList.add('detailed');
  image.onerror=()=>image.remove();
  image.src='./duel-stills/'+key+'.webp';
  foe.appendChild(image);stage.appendChild(foe);
  if(key==='wolf'&&typeof monsterStateV2844==='function'&&monsterStateV2844()?.wolfIntent){
   stage.id='duel25WolfStill';stage.dataset.pose='idle';
   const wolf=document.createElement('span');
   wolf.className='duel25-wolf-actor';stage.appendChild(wolf);
  }
 }else{
  // A named fighter keeps the original portrait canvas and its existing renderer.
  host.classList.add('duel25-portrait');
 }
 host.appendChild(stage);
 host.classList.add('duel25-still');
 document.getElementById('combatPanel')?.classList.add('duel25-panel');
}
function syncDuelWolfStillV2868126(){
 const poster=document.getElementById('duel25WolfStill');
 if(!poster)return;
 const state=monsterStateV2844(),pose=state?.wolfPounce||(state?.wolfIntent==='ready'?'ready':'idle');
 if(poster.dataset.pose!==pose)poster.dataset.pose=pose;
}

// Combat starts synchronously. Share pending downloads and retry only confirmed
// network failures on a later battle. Never execute a mismatched module twice.
const loadBattlePresentationV2868124=(()=>{
 const files=['xiantu-v2855-skill-fx.js','xiantu-v2868124-duel-scene.js'];
 const build='28.68.126';
 const requests=new Map();
 const query=document.currentScript?.src.split('?')[1]?.split('&')[0]||'v=2868126-capture-review-trips';
 const matches=name=>window.__xiantuBuildFilesV2814?.[name]===build;
 function load(name){
  if(requests.has(name))return requests.get(name);
  const request=new Promise(resolve=>{
   const script=document.createElement('script');
   script.src='./'+name+'?'+query;
   script.onload=()=>resolve(matches(name));
   script.onerror=()=>{script.remove();requests.delete(name);resolve(false);};
   document.head.appendChild(script);
  });
  requests.set(name,request);
  return request;
 }
 return attach=>{
  if(files.every(matches)){attach(window.XiantuDuel25D);return;}
  Promise.all(files.map(load)).then(results=>{if(results.every(Boolean))attach(window.XiantuDuel25D);});
 };
})();
;window.__xiantuBuildFilesV2814=window.__xiantuBuildFilesV2814||{};window.__xiantuBuildFilesV2814['xiantu-v2868124-battle-loader.js']='28.68.126';
