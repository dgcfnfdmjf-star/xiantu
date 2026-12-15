'use strict';
// V28.68.127 P0-4: Versioned save code export/import (checksum + copy fallback + corruption rejection + confirm)
// and key milestone auto-save (combat victory/settlement, breakthrough, story/chapter/task progression, region switch).
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=process.env.XIANTU_TEST_ROOT||path.resolve(__dirname,'..'),fixture=require('./v2858-dom-fixture.cjs');
const files=JSON.parse(fs.readFileSync(root+'/game-v2762.html','utf8').match(/var files=(\[[^;]+\]);/)[1]);
const K='xiantu_save',B='xiantu_save_backup',BR='xiantu_save_before_replace_v2870';

const f=fixture(root);
f.c.console.log=()=>{};
for(const file of files)f.load(file);

const alerts=[],confirms=[],answers=[];
f.c.alert=m=>alerts.push(String(m));
f.c.confirm=m=>{confirms.push(String(m));return answers.length?answers.shift():true;};
const run=s=>f.run(s),J=s=>JSON.parse(run(`JSON.stringify(${s})`));
const clearFeedback=()=>{alerts.length=0;confirms.length=0;answers.length=0;};

function freshLive(name='林青玄'){
 clearFeedback();
 delete f.c.navigator.clipboard;
 for(const id of ['saveManagerV2768','saveCodeModalV2868127','rawSaveTextV2870','saveConflictV2868102'])f.ids.get(id)?.remove();
 f.storage.clear();
 run(`Object.assign(SAVE_SESSION_V2868102,{active:false,raw:null,stale:false});
  resetRuntimeState();
  document.getElementById('playerName').value=${JSON.stringify(name)};
  startGame();
  closeWorldOverlay();
  gameState='exploring';
  player.location='world';`);
}

(async()=>{
// --- 1. UI entry points exist (settings + save manager) ---
freshLive('林青玄');
a(f.ids.has('saveCodeEntryBtnV2868127'),'character settings exposes save code / save manager entry');
run('showSaveManagerV2768()');
const mgrHtml=run("document.getElementById('saveManagerV2768').innerHTML");
for(const token of ['copySaveCodeV2868127()','showCurrentSaveCodeV2868127()','save-code-import-v2868127','XIANTU1:']){
 a(mgrHtml.includes(token),'save manager contains '+token);
}

// --- 2. Export save code: versioned format + checksum + clipboard copy + manual select-all fallback ---
run(`player.daoName='太虚';player.level=3;player.phase=2;player.gold=9876;player.exp=321;
 player.inventory=['小还丹','聚灵丹'];player.equipment.weapon='精钢剑';player.equipmentInventory=['青云冠'];
 player.materials['灵草']=7;player.worldMapId='east';player.storyProgress=2;player.storyCompleted[0]=true;player.storyCompleted[1]=true;
 player.originTraitV2868127='sword_vow';completedAchievements=new Set(['first_kill']);saveGame();`);

const code=run('encodeSaveCodeV2868127()');
a.match(code,/^XIANTU1:\d+:[0-9a-f]{16}:[A-Za-z0-9_-]+$/,'save code carries prefix/version/checksum/base64url');
const [prefix,verStr,digest,payload]=code.split(':');
a.equal(prefix,'XIANTU1');
a.equal(Number(verStr),run('SAVE_VERSION'));
a.equal(digest,run(`saveDigestV2906(${JSON.stringify(`${prefix}:${verStr}:${payload}`)})`));

// One-click clipboard copy succeeds and records export
let copiedText=null;
f.c.navigator.clipboard={writeText:async t=>{copiedText=t;}};
clearFeedback();
const copiedOk=await f.c.copySaveCodeV2868127();
a.equal(copiedOk,true,'one-click clipboard copy resolves true');
a.match(copiedText,/^XIANTU1:\d+:[0-9a-f]{16}:[A-Za-z0-9_-]+$/,'clipboard receives valid XIANTU1 save code');
const stripTs=raw=>{const d=JSON.parse(raw);delete d.timestamp;return d;};
a.deepEqual(stripTs(run(`decodeSaveCodeV2868127(${JSON.stringify(copiedText)})`)),stripTs(run(`decodeSaveCodeV2868127(${JSON.stringify(code)})`)),'clipboard save code decodes to exact same progress');
a(alerts.some(m=>m.includes('存档码已复制')),'user receives copy confirmation');
a(f.storage.has('xiantu_export_v2895'),'clipboard copy marks export timestamp');

// Clipboard failure falls back to manual select-all copy modal
f.c.navigator.clipboard={writeText:async()=>{throw Error('denied');}};
clearFeedback();
const fallbackOk=await f.c.copySaveCodeV2868127();
a.equal(fallbackOk,false,'clipboard failure returns false');
const modal=f.ids.get('saveCodeModalV2868127'),area=f.ids.get('saveCodeTextAreaV2868127');
a(modal&&area,'manual copy modal opens when clipboard fails');
a.match(area.value,/^XIANTU1:\d+:[0-9a-f]{16}:[A-Za-z0-9_-]+$/,'manual textarea contains valid XIANTU1 save code');
a.deepEqual(stripTs(run(`decodeSaveCodeV2868127(${JSON.stringify(area.value)})`)),stripTs(run(`decodeSaveCodeV2868127(${JSON.stringify(code)})`)),'manual fallback code decodes to exact same progress');
a.equal(area.readOnly,true,'manual textarea is read-only');
a.equal(f.c.document.activeElement,area,'manual textarea is focused for manual copy');
modal.remove();

// --- 3. Import save code round-trip: cancel guard + confirm overwrite + reload parity ---
freshLive('原角色');
run('player.gold=111;player.level=0;player.phase=0;saveGame();');
const origBeforeImport=f.storage.get(K);

// Cancel confirmation must keep existing save intact
clearFeedback();answers.push(false);
const wrappedCode=code.slice(0,40)+'\n  '+code.slice(40,90)+'\r\n'+code.slice(90);
run(`importSaveCodeV2868127(${JSON.stringify(wrappedCode)})`);
a.equal(confirms.length,1,'import asks overwrite confirmation');
a(confirms[0].includes('林青玄'),'confirmation previews imported character');
a.equal(f.storage.get(K),origBeforeImport,'cancel leaves localStorage save untouched');
a.equal(run('player.name'),'原角色','cancel leaves live player untouched');
a.equal(f.storage.has(BR),false,'cancel creates no replace archive');

// Confirm import overwrites save, archives previous record, applies live and survives reload
clearFeedback();answers.push(true);
run(`importSaveCodeV2868127(${JSON.stringify(wrappedCode)})`);
a.equal(confirms.length,1);
a.deepEqual(stripTs(f.storage.get(BR)),stripTs(origBeforeImport),'previous save archived before overwrite');
a.equal(run('player.name'),'林青玄');
a.equal(run('player.daoName'),'太虚');
a.equal(run('player.level'),3);
a.equal(run('player.phase'),2);
a.equal(run('player.gold'),9876);
a.equal(run('player.equipment.weapon'),'精钢剑');
a.equal(run('player.worldMapId'),'east');
a.equal(run('player.storyProgress'),2);
a.equal(run('player.originTraitV2868127'),'sword_vow');
a.equal(run("completedAchievements.has('first_kill')"),true);

// Simulated page reload from localStorage produces identical state
const persistedBeforeReload=f.storage.get(K);
run("Object.assign(SAVE_SESSION_V2868102,{active:false,raw:null,stale:false});resetRuntimeState();player=createDefaultPlayer();loadAndStart();");
a.equal(run('player.name'),'林青玄','reloaded name matches');
a.equal(run('player.daoName'),'太虚','reloaded daoName matches');
a.equal(run('player.level'),3,'reloaded realm matches');
a.equal(run('player.phase'),2,'reloaded phase matches');
a.equal(run('player.gold'),9876,'reloaded gold matches');
a.equal(run('player.equipment.weapon'),'精钢剑','reloaded weapon matches');
a.equal(run('player.worldMapId'),'east','reloaded region matches');
a.equal(run('player.storyProgress'),2,'reloaded storyProgress matches');
a.equal(run("completedAchievements.has('first_kill')"),true,'reloaded achievements match');
a.equal(f.storage.get(K),persistedBeforeReload,'reload did not mutate persisted save');

// Also works through paste/file import (unsealImportV2906)
freshLive('文件导入基线');
clearFeedback();answers.push(true);
await f.c.importSaveV2768({size:code.length,text:async()=>code});
a.equal(run('player.name'),'林青玄','importSaveV2768 also accepts XIANTU1 save codes');
a.equal(run('player.gold'),9876);

// --- 4. Corrupted / truncated / wrong-version / tampered codes rejected without touching existing save ---
freshLive('稳妥修士');
run('player.gold=5555;player.level=2;saveGame();showSaveManagerV2768();');
const protectedRaw=f.storage.get(K);

const flipChar=ch=>ch==='A'?'B':'A';
const bitflipPayload=payload.slice(0,12)+flipChar(payload[12])+payload.slice(13);
const forgedXssRaw=JSON.stringify({...JSON.parse(protectedRaw),player:{...JSON.parse(protectedRaw).player,name:'<script>x</script>'}});
const forgedXssPayload=run(`bytesToBase64UrlV2868127(utf8EncodeV2868127(${JSON.stringify(forgedXssRaw)}))`);
const forgedXssDigest=run(`saveDigestV2906(${JSON.stringify(`XIANTU1:${verStr}:${forgedXssPayload}`)})`);
const forged999Raw=JSON.stringify({...JSON.parse(protectedRaw),player:{...JSON.parse(protectedRaw).player,testAccount999:true}});
const forged999Payload=run(`bytesToBase64UrlV2868127(utf8EncodeV2868127(${JSON.stringify(forged999Raw)}))`);
const forged999Digest=run(`saveDigestV2906(${JSON.stringify(`XIANTU1:${verStr}:${forged999Payload}`)})`);

const badCases=[
 ['empty',''],
 ['whitespace','   \n\t  '],
 ['garbage','hello-world-not-a-save'],
 ['truncated',code.slice(0,-12)],
 ['payload-bitflip',`${prefix}:${verStr}:${digest}:${bitflipPayload}`],
 ['bad-checksum',`${prefix}:${verStr}:0000000000000000:${payload}`],
 ['wrong-prefix-v2',`XIANTU2:${verStr}:${digest}:${payload}`],
 ['wrong-schema-ver-future',`XIANTU1:999:${digest}:${payload}`],
 ['wrong-schema-ver-zero',`XIANTU1:0:${digest}:${payload}`],
 ['forged-xss',`XIANTU1:${verStr}:${forgedXssDigest}:${forgedXssPayload}`],
 ['forged-test999',`XIANTU1:${verStr}:${forged999Digest}:${forged999Payload}`]
];
for(const [label,badCode] of badCases){
 clearFeedback();answers.push(true);
 const ok=run(`importSaveCodeV2868127(${JSON.stringify(badCode)})`);
 a.equal(ok,false,`${label}: rejected`);
 a.equal(confirms.length,0,`${label}: never asks overwrite confirm`);
 a(alerts.length===1&&alerts[0].includes('失败'),`${label}: shows clear error (${alerts[0]})`);
 a.equal(f.storage.get(K),protectedRaw,`${label}: localStorage save completely unchanged`);
 a.equal(run('player.name'),'稳妥修士',`${label}: live player name unchanged`);
 a.equal(run('player.gold'),5555,`${label}: live player gold unchanged`);
}

// Combat guard rejects even a valid save code
clearFeedback();answers.push(true);
run("gameState='combat'");
a.equal(run(`importSaveCodeV2868127(${JSON.stringify(code)})`),false,'combat blocks save code import');
a.equal(f.storage.get(K),protectedRaw,'combat guard preserves save');
run("gameState='exploring'");

// --- 5. Key milestone auto-save (combat victory, breakthrough, story/chapter & task advance, region switch) ---
freshLive('节点校验');
// 5a. Prologue / story chapter advance auto-saves immediately
const storyCount0=run('MILESTONE_AUTOSAVE_V2868127.count');
run('handleChoice(0)'); // prologue_accept -> originTrait + exp + advanceStory()
a(run('MILESTONE_AUTOSAVE_V2868127.count')>storyCount0,'story chapter advance triggers milestone auto-save');
a.equal(run('MILESTONE_AUTOSAVE_V2868127.lastReason'),'story_advance');
const savedAfterStory=JSON.parse(f.storage.get(K));
a.equal(savedAfterStory.player.storyProgress,1,'storyProgress=1 persisted immediately');
a.equal(savedAfterStory.player.storyCompleted[0],true,'chapter 0 completion persisted immediately');
a.equal(savedAfterStory.player.originTraitV2868127,'sword_vow','prologue trait persisted immediately');

// 5b. Combat victory / settlement auto-saves immediately
run("closeWorldOverlay();closeTutorialBubble();tutorialState.active=false;player.location='world';gameState='exploring';");
const combatCount0=run('MILESTONE_AUTOSAVE_V2868127.count');
const goldBeforeCombat=run('player.gold');
run("startCombat({name:'山林野狼',hp:40,maxHp:40,atk:5,def:1,gold:35,exp:20,_realmLevel:0,_realmPhase:0},false,false,null);currentEnemy.hp=0;checkBattleEnd();completeCombatFinishV2764();");
a(run('MILESTONE_AUTOSAVE_V2868127.count')>combatCount0,'combat victory triggers milestone auto-save');
const savedAfterCombat=JSON.parse(f.storage.get(K));
a(savedAfterCombat.player.gold>goldBeforeCombat,'combat victory gold persisted immediately in xiantu_save');
a.equal(savedAfterCombat.interruptedBattleV286812,undefined,'settled victory clears interruptedBattle flag');

// 5c. Breakthrough auto-saves immediately
const btCount0=run('MILESTONE_AUTOSAVE_V2868127.count');
run("player.exp=getCurrentExpNeed()+10;player.breakthrough.cooldownDays=0;triggerBreakthrough(true);");
a(run('MILESTONE_AUTOSAVE_V2868127.count')>btCount0,'breakthrough triggers milestone auto-save');
const savedAfterBt=JSON.parse(f.storage.get(K));
a.equal(savedAfterBt.player.level,0);
a.equal(savedAfterBt.player.phase,1,'breakthrough phase persisted immediately in xiantu_save');

// 5d. Main task progression auto-saves immediately
const taskCount0=run('MILESTONE_AUTOSAVE_V2868127.count');
run(`acceptTask('main_01',true);const st=getCurrentTaskStep('main_01');if(st)completeTaskStep('main_01',st.action);`);
a(run('MILESTONE_AUTOSAVE_V2868127.count')>taskCount0,'main task progression triggers milestone auto-save');
const savedAfterTask=JSON.parse(f.storage.get(K));
a(savedAfterTask.player.tasks.active.main_01.currentStep>=1||savedAfterTask.player.tasks.completed.includes('main_01'),'main task progress persisted immediately');

// 5e. Region switch auto-saves immediately
run("player.level=2;player.phase=0;gameState='exploring';closeWorldOverlay();");
const regionCount0=run('MILESTONE_AUTOSAVE_V2868127.count');
run("travelToWorldMap('east')");
a(run('MILESTONE_AUTOSAVE_V2868127.count')>regionCount0,'region switch triggers milestone auto-save');
a.equal(run('MILESTONE_AUTOSAVE_V2868127.lastReason'),'region_switch');
const savedAfterRegion=JSON.parse(f.storage.get(K));
a.equal(savedAfterRegion.player.worldMapId,'east','switched region persisted immediately in xiantu_save');
a.equal(savedAfterRegion.version,run('SAVE_VERSION'),'uses existing save format and version');

// Also verify save manager form submit wires straight into importSaveCodeV2868127
freshLive('表单导入');
run('player.gold=222;saveGame();showSaveManagerV2768();');
const formEl=run("document.getElementById('saveManagerV2768').querySelector('.save-code-import-v2868127')");
const fieldEl=formEl.querySelector('textarea[name="saveCode"]');
fieldEl.value=code;
clearFeedback();answers.push(true);
f.ids.get('saveManagerV2768').listeners.submit[0]({target:formEl,preventDefault(){}});
a.equal(run('player.name'),'林青玄','save manager form submit imports valid save code');
a.equal(run('player.gold'),9876,'save manager form submit applies imported gold');

a.equal(f.errors.length,0,'no console errors: '+JSON.stringify(f.errors));
console.log(`PASS v2868127 save code & milestone autosave: XIANTU1 round-trip & reload parity, ${badCases.length} invalid/corrupt/wrong-version codes rejected safely, clipboard + manual fallback, combat/breakthrough/story/task/region autosave verified`);
})().catch(e=>{console.error(e);process.exitCode=1;});
