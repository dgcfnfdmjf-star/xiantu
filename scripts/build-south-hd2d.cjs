'use strict';
// Run from the repository root with Playwright Chromium. The standalone demo
// stays self-contained and remains the single source of the southern scenery.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync('games/hd2d-south/index.html','utf8');
const dir='xiantu-v2831-scroll/south-hd2d';
// Keep the original six discoveries (and the two western herb approaches)
// clear of newly planted trunks. Both the atlas and live geometry use this seed.
const spots=require('../art/south-region-v2868101/layout.json').pois
  .filter(p=>p.action==='explore_v2828').map(p=>[p.x,p.y]);
const model=src.slice(src.lastIndexOf('<script>')+8,src.lastIndexOf('</script>'))
  .replace('  function free(x, z, r) {',`
  const clearings = ${JSON.stringify(spots)}.map(([x,y]) => onMap(x,y));
  function free(x, z, r) {
    if (clearings.some(p => hypot(p.x-x,p.z-z) < r+2.8)) return false;
    if (x > -38 && x < -21 && z > 7 && z < 11.8) return false;`);
function span(start,end){
  const i=model.indexOf(start),j=model.indexOf(end,i+start.length);
  if(i<0||j<0)throw Error('Missing scene boundary '+start+' -> '+end);
  return model.slice(i,j);
}
// The game already owns its player, walking NPC, sky controls and input.
const common=span('const { sin,','const walkCamera')+
  'const obstacles = [], bridges = [];\n'+span('function initLight','function pavingStone')+
  span('let water;','  const c = paper(384);').replace('  disk(x, z, 0.38);','')+
  '}\n'+span('function wayStone','// Painted cutout foliage');
const build=span('  initLight();','  seed = 943812;');
const grass=span('function groveAndMeadow','  function tree(');
const scenery=span('  function tree(','const film =');
const target=path.join(dir,'scenery.js');
async function bake(){
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({offline:true});
    await page.setContent('<!doctype html><meta charset="utf-8"><body style="font-family:serif">');
    await page.addScriptTag({path:'xiantu-v2831-scroll/vendor/three-r128.min.js'});
    // Save the PRNG state after painting, so the positions and collision of
    // every tree, rock and fence stay independent of the device and its DPR.
    await page.addScriptTag({content:common+span('function pavingStone','let water;')+
      span('// Painted cutout foliage','const film =').replace(grass,grass+`
        window.atlas = [...pines,pink,elm,...bamboo,...bush,grass].map(m => m.map.image);
        window.afterPaint = seed;
      `)+span('function solid(', 'function floorAt(')+`
      const renderer = new THREE.WebGLRenderer();
      ${build}
      seed = 943812;
      garden();
      const land = [...batches.values()].find(g=>g.mat.userData.ground).mat.map.image;
      finishScenery();
      window.bake = () => {
        const trees = paper(2048,1536);
        atlas.forEach((c,i) => trees.drawImage(c,i%4*512+4,Math.floor(i/4)*512+4,504,504));
        const ground = paper(2464,1892);
        ground.drawImage(land,0,0,2464,1892);
        // Orthographic map. Account for camera tilt so every ground point
        // has the same north-up coordinates as the gameplay map.
        const half = depth/2*0.8;
        const camera = new THREE.OrthographicCamera(-width/2,width/2,half,-half,.1,260);
        camera.position.set(0,100,75);
        camera.lookAt(0,0,0);
        focus.value.y = 200;
        scene.fog = null;
        renderer.setSize(1015,725);
        renderer.render(scene,camera);
        const webp=(c,q)=>c.toDataURL('image/webp',q).split(',')[1];
        return {afterPaint, images:{grove:webp(trees.canvas,.87),garden:webp(ground.canvas,.88),overview:webp(renderer.domElement,.91)}};
      };`});
    return await page.evaluate(()=>window.bake());
  }finally{await browser.close();}
}
async function main(){
  const {images,afterPaint}=await bake();
  fs.mkdirSync(dir,{recursive:true});
  for(const [key,body] of Object.entries(images)){
    const bytes=Buffer.from(body,'base64');
    if(bytes.toString('ascii',8,12)!=='WEBP')throw Error('WebP unavailable');
    fs.writeFileSync(path.join(dir,key+'.webp'),bytes);
    console.log(key+'.webp',bytes.length);
  }
  // One shared texture and material per shadow group instead of eleven passes.
  const plants=`
function groveAndMeadow() {
  const crowns = material(art.grove, false, true);
  const undergrowth = crowns.clone();
  undergrowth.userData.noShadow = true;
  const [a,b,c,pink,elm,d,e,f,g,h,grass] = Array.from({length:11},(_,i)=>{
    const u=i%4/4,v=(2-floor(i/4))/3;
    const uv=uvSquare.map(([s,t])=>[u+(4+s*504)/2048,v+(4+t*504)/1536]);
    return { mat:i<7?crowns:undergrowth, uv };
  });
  const pines=[a,b,c], bamboo=[d,e], bush=[f,g,h];
  seed = ${afterPaint};
`;
  const plant=span('function plant(','function groveAndMeadow')
    .replace('quad(mat, white,','quad(mat.mat, white,').replace('z - h * tilt]);','z - h * tilt], 1, 1, mat.uv);');
  const output=`// Generated from games/hd2d-south/index.html by scripts/build-south-hd2d.cjs.
window.buildSouthScenery = function (THREE, renderer, art, mobile) {
'use strict';
${common.replace('maxTextureSize, 2048','maxTextureSize, mobile ? 1024 : 2048').replace('THREE.PCFSoftShadowMap','mobile ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap')}
function garden() {
  const ground = material(art.garden);
${span('  ground.userData.noShadow','let water;')}
${plant}${plants}${scenery}
${span('function solid(', 'function floorAt(')}
${build}
  garden();
  finishScenery();
  addGlows();
  return {scene, focus, obstacles, bridges, pool, riverX, riverRadius, deckCoords, hill, onMap, scale, width, depth, paths};
};
`;
  fs.writeFileSync(target,output);
  console.log(target, Buffer.byteLength(output));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
