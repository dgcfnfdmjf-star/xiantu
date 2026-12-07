const fs=require('fs'),vm=require('vm');
module.exports=function(root){
 const ids=new Map(),timers=new Map(),events={},errors=[];let timerId=0,active=null;
 class El{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.dataset={};this.attributes={};this.style={setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}};this._classes=new Set();this.classList={add:(...xs)=>xs.forEach(x=>this._classes.add(x)),remove:(...xs)=>xs.forEach(x=>this._classes.delete(x)),contains:x=>this._classes.has(x),toggle:(x,b)=>{b=b==null?!this._classes.has(x):b;b?this._classes.add(x):this._classes.delete(x);return b}};this._id='';this._html='';this.disabled=false;this.value='';this.scrollLeft=this.scrollTop=0;this.listeners={};}
  set id(v){if(this._id)ids.delete(this._id);this._id=v;if(v)ids.set(v,this);}get id(){return this._id;}
  set className(v){this._classes=new Set(String(v).split(/\s+/).filter(Boolean));}get className(){return [...this._classes].join(' ');}
  set innerHTML(v){this.children.slice().forEach(x=>x.remove());this._html=v;const stack=[this];for(const m of v.matchAll(/<\/?([a-z][\w-]*)\b([^>]*)>/gi)){if(m[0][1]==='/'){if(stack.length>1)stack.pop();continue;}const e=new El(m[1]);for(const a of m[2].matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))e.setAttribute(a[1],a[2]??a[3]??a[4]??'');stack.at(-1).appendChild(e);if(!['INPUT','IMG','BR','HR','META','LINK','PROGRESS'].includes(e.tagName)&&!m[0].endsWith('/>'))stack.push(e);}}
  get innerHTML(){return this._html;}set textContent(v){this._text=String(v);}get textContent(){return this._text||'';}
  setAttribute(k,v){this.attributes[k]=v;if(k==='style'){for(const part of String(v).split(';')){const [name,value]=part.split(':');if(name&&value)this.style[name.trim().replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=value.trim();}}else if(k==='id')this.id=v;else if(k==='class')this.className=v;else if(k==='disabled')this.disabled=true;else if(k==='checked')this.checked=true;else if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;else this[k]=v;}
  getAttribute(k){return this.attributes[k]??null;}
  appendChild(e){if(e.parentNode)e.parentNode.children=e.parentNode.children.filter(x=>x!==e);this.children.push(e);e.parentNode=this;return e;}append(...es){es.forEach(e=>this.appendChild(e));}prepend(e){this.appendChild(e);this.children.unshift(this.children.pop());}insertBefore(e,b){this.appendChild(e);this.children.pop();this.children.splice(Math.max(0,this.children.indexOf(b)),0,e);}insertAdjacentElement(pos,e){(this.parentNode||this).appendChild(e);}
  replaceChildren(...es){this.children.slice().forEach(e=>e.remove());this.append(...es);}
  remove(){for(const e of this.children.slice())e.remove();if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null;if(this.id)ids.delete(this.id);}get isConnected(){return !!this.parentNode;}
  matches(sel){if(sel.includes(':not([disabled])')&&this.disabled)return false;sel=sel.replace(':not([disabled])','');const attr=sel.match(/\[([\w-]+)(?:="([^"]*)")?\]/);if(attr&&!(attr[1] in this.attributes))return false;if(attr&&attr[2]!=null&&this.attributes[attr[1]]!==attr[2])return false;sel=sel.replace(/\[[^\]]*\]/g,'');if(sel.startsWith('#'))return this.id===sel.slice(1);if(sel.startsWith('.'))return sel.slice(1).split('.').every(c=>this._classes.has(c));return !sel||this.tagName===sel.toUpperCase();}
  querySelectorAll(sel){if(sel.includes(', '))return sel.split(', ').flatMap(s=>this.querySelectorAll(s));if(sel.includes(' > ')||sel.includes(' '))return [];const out=[];const walk=n=>{for(const e of n.children){if(e.matches(sel))out.push(e);walk(e)}};walk(this);return out;}querySelector(sel){return this.querySelectorAll(sel)[0]||null;}closest(sel){return this.matches(sel)?this:this.parentNode?.closest(sel);}contains(e){return this===e||this.children.some(c=>c.contains(e));}
  focus(){active=this;}click(){this.onclick?.({target:this,preventDefault(){},stopPropagation(){}})}scrollTo(x,y){this.scrollLeft=x;this.scrollTop=y;}addEventListener(k,f){(this.listeners[k]||=[]).push(f);}removeEventListener(){}getBoundingClientRect(){return {width:390,height:700,left:0,top:0,right:390,bottom:700};}getClientRects(){return [this.getBoundingClientRect()]};get clientWidth(){return 390}get clientHeight(){return 700}get offsetWidth(){return 390}get firstChild(){return this.children[0]}get lastElementChild(){return this.children.at(-1)}getContext(){return context2d;}setPointerCapture(){}releasePointerCapture(){}
 }
 const context2d=new Proxy({canvas:{width:390,height:700},measureText:t=>({width:String(t).length*10}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>k in o?o[k]:()=>{}});
 const body=new El('body'),head=new El('head'),html=new El('html');html.append(body,head);body.innerHTML=fs.readFileSync(root+'/game-v2762.html','utf8').split('<script>')[0];
 const storage=new Map();const document={body,head,documentElement:html,readyState:'loading',hidden:false,visibilityState:'visible',getElementById:id=>ids.get(id)||null,createElement:t=>new El(t),querySelector:s=>html.querySelector(s),querySelectorAll:s=>html.querySelectorAll(s),get activeElement(){return active},addEventListener(k,f){(events[k]||=[]).push(f)},removeEventListener(){}};
 let battleBackdrop;
 const c={document,console:{log:console.log,warn:()=>{},error:(...x)=>errors.push(x)},navigator:{userAgent:'iPhone',hardwareConcurrency:4,deviceMemory:4},location:{protocol:'https:',pathname:'/xiantu-v2831-scroll/game-v2762.html',search:'',href:'https://example.test/'},innerWidth:390,innerHeight:844,devicePixelRatio:2,performance:{now:()=>1000},Date,Math,JSON,Set,Map,WeakMap,WeakSet,Array,Object,Number,String,Boolean,Promise,URL,Blob,Uint8Array,Float32Array,ArrayBuffer,
 localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size}},
 setTimeout:(f,delay=0)=>{const id=++timerId;timers.set(id,{f,delay});return id},clearTimeout:id=>timers.delete(id),setInterval:()=>++timerId,clearInterval(){},requestAnimationFrame:()=>++timerId,cancelAnimationFrame(){},getComputedStyle:()=>({getPropertyValue:()=>'',display:'block'}),matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(k,f){(events[k]||=[]).push(f)},removeEventListener(){},dispatchEvent(e){for(const f of events[e.type]||[])f(e)},CustomEvent:class{constructor(type){this.type=type}},Image:class{constructor(){this.complete=false;this.naturalWidth=0;this.listeners={}}addEventListener(k,f){this.listeners[k]=f}set src(v){this._src=v;if(v==='./scroll-landscape-v2831.webp')battleBackdrop=this;}get src(){return this._src}},MutationObserver:class{observe(){}disconnect(){}},ResizeObserver:class{observe(){}disconnect(){}},confirm:()=>true,alert:()=>{},fetch:()=>Promise.reject(Error('offline test')),screen:{orientation:{addEventListener(){}}}};
 c.window=c;c.globalThis=c;vm.createContext(c);
 function run(code){return vm.runInContext(code,c)}
 // Synchronous gameplay and VFX suites exercise a fully loaded game. Browser
 // tests exercise the actual network boundary, cold start, aborts and late arrivals.
 function load(name,beforeDir){
  const archived=beforeDir&&beforeDir+'/'+name;
  const path=archived&&fs.existsSync(archived)?archived:root+'/'+name;
  const result=vm.runInContext(fs.readFileSync(path,'utf8'),c,{filename:name});
  if(name==='xiantu-v2868124-battle-loader.js'){
   load('xiantu-v2855-skill-fx.js',beforeDir);
   // Older duel snapshots already contain the renderer.
   if(!beforeDir||!fs.existsSync(beforeDir+'/xiantu-v28684-duel.js'))load('xiantu-v2868124-duel-scene.js');
  }
  return result;
 }
 return {c,ids,El,storage,timers,events,errors,run,load,warmDuel(){
  // Existing VFX tests require already-loaded action art. Trigger it through the real lazy path.
  run("(()=>{const host=document.createElement('div');document.body.appendChild(host);const scene=XiantuDuel25D.create(host,()=>({active:true,playerHp:100,playerMax:100,enemyHp:100,enemyMax:100}));scene.destroy();host.remove();})()");
  battleBackdrop.naturalWidth=1536;battleBackdrop.complete=true;battleBackdrop.onload?.();
 },flush(delay){for(const [id,t] of [...timers])if(t.delay===delay){timers.delete(id);t.f();}}};
};
