// Decode the approved, seated head sculpt and coat textures for the authoring tools.
const {ready,unpackGLB} = require('../../assets/cats/tests/decode-cat-glb.cjs');
const fs = require('node:fs');
ready.then(() => {
  const [src,out] = process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  for(const kind of ['orange','calico','black','tabby']){
    const file=kind+'-cat.glb';
    fs.writeFileSync(out+'/'+file,unpackGLB(fs.readFileSync(src+'/'+file)));
  }
});
