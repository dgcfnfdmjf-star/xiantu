'use strict';
// node inspect-rig.cjs orange.json rig.webp
// All measurements and both projections come from the same pre-quantized build.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

function inspect({ parts, bind }) {
  const fur = parts.find(p => p.charts.Torso);
  const [start, count] = fur.charts.Torso;
  const shoulder = bind['FrontUpper.R'], hip = bind['RearUpper.R'];
  const end = start + count;
  let H = -Infinity;
  for (const tri of fur.faces) {
    if (tri[0] < start || tri[0] >= end) continue;
    for (let j = 0; j < 3; j++) {
      const a = fur.xyz[tri[j]], b = fur.xyz[tri[(j+1)%3]];
      // Intersect torso edges with the vertical plane through the shoulder.
      if ((a[2] > shoulder[2]) === (b[2] > shoulder[2])) continue;
      H = Math.max(H, a[1] + (b[1]-a[1]) * (shoulder[2]-a[2]) / (b[2]-a[2]));
    }
  }
  assert(Number.isFinite(H) && H > 0);
  const rear = Math.min(...fur.xyz.slice(start, end).map(p => p[2]));
  const histogram = [0,0,0,0];
  for (const part of parts) {
    assert.equal(part.weights.length, part.xyz.length);
    for (const w of part.weights) {
      const entries = Object.entries(w);
      assert(entries.length && entries.length <= 4);
      assert(entries.every(([name, value]) => bind[name] && value > 0));
      assert(Math.abs(entries.reduce((a, [, v]) => a + v, 0) - 1) < 1e-6);
      histogram[entries.length-1]++;
    }
  }
  return { H, rear, shoulder: shoulder[1]/H, hip: hip[1]/H, ratio: (shoulder[2]-rear)/H, histogram };
}

function draw(payload) {
  const { parts, bind, stats } = JSON.parse(payload);
  const sheet = document.createElement('canvas');
  sheet.width = 1520;
  sheet.height = 1880;
  const ctx = sheet.getContext('2d');
  const paper = '#f8f6f0', ink = '#23313d', grey = '#596776';
  const chest = '#b64b1d', rump = '#006d65', blue = '#34578e';
  const palette = [
    ['头颈', /Head|Neck/, [122, 151, 190]],
    ['胸部', /Chest/, [76, 174, 178]],
    ['脊柱与躯干', /Spine|Body/, [130, 108, 184]],
    ['骨盆', /Pelvis/, [210, 108, 133]],
    ['前臂与大腿', /Upper|Haunch/, [247, 159, 74]],
    ['小腿', /Lower/, [220, 92, 61]],
    ['后踝', /Ankle/, [151, 91, 66]],
    ['脚掌', /Paw/, [247, 200, 83]],
    ['尾巴', /Tail/, [100, 169, 121]],
  ];
  const label = (text, x, y, size, color=ink, align='left', weight=500) => {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px "Noto Sans CJK SC",sans-serif';
    ctx.fillText(text, x, y);
  };
  const line = (x, y, x2, y2, color, width, dash=[]) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x2,y2); ctx.stroke();
  };
  const dot = (x, y, color, radius=7) => {
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); ctx.fill();
  };
  ctx.fillStyle=paper; ctx.fillRect(0,0,sheet.width,sheet.height);
  label('橘猫站姿  /  骨架与权重', 72, 88, 50, ink, 'left', 700);
  label('暮色浮岛　·　M3', 1448, 87, 28, grey, 'right');
  line(72,126,1448,126,'#c8d0d0',2);
  label('01　关节位置',72,189,32,ink,'left',700);
  label('正交侧视，左右关节重叠。连线表示解剖位置。',1448,188,26,grey,'right');

  // CPU z-buffer. Barycentric weights interpolate the independently coloured
  // joint influences on the visible triangles, including the UV duplicates.
  function picture(cx, floor, scale, yaw, wire) {
    const layer = document.createElement('canvas');
    const w = layer.width = 1520, h = layer.height = 790;
    const c = layer.getContext('2d'), image = c.createImageData(w,h);
    const zbuf = new Float32Array(w*h).fill(-Infinity);
    const co = Math.cos(yaw), si = Math.sin(yaw);
    for (const part of parts) {
      const verts = part.xyz.map(([x,y,z],i) => {
        const [a,b,d] = part.normal[i];
        const light = .76 + .28*Math.max(0, .71*a+.61*b+.35*d);
        const rgb = [0,0,0];
        for (const [bone,value] of Object.entries(part.weights[i])) {
          const col=palette.find(([,re])=>re.test(bone))[2];
          col.forEach((v,j)=>rgb[j]+=v*value*light);
        }
        return [cx+(x*si-z*co)*scale, h-y*scale, x*co+z*si, ...rgb, light];
      });
      for (const [i,j,k] of part.faces) {
        const a=verts[i], b=verts[j], d=verts[k];
        const dx=b[0]-a[0], dy=b[1]-a[1], ex=d[0]-a[0], ey=d[1]-a[1];
        const den=dx*ey-dy*ex;
        if (Math.abs(den)<1e-6) continue;
        const x0=Math.floor(Math.min(a[0],b[0],d[0])), x1=Math.ceil(Math.max(a[0],b[0],d[0]));
        const y0=Math.floor(Math.min(a[1],b[1],d[1])), y1=Math.ceil(Math.max(a[1],b[1],d[1]));
        const ab=Math.hypot(dx,dy), ad=Math.hypot(ex,ey), bd=Math.hypot(dx-ex,dy-ey);
        for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) {
          const u=((x-a[0])*ey-(y-a[1])*ex)/den, v=((y-a[1])*dx-(x-a[0])*dy)/den, t=1-u-v;
          if (Math.min(u,v,t)<-1e-7 || y>=h) continue;
          const at=y*w+x, mix=n=>t*a[n]+u*b[n]+v*d[n], z=mix(2);
          if (z<zbuf[at]) continue;
          zbuf[at]=z;
          const edge=Math.min(1, Math.abs(den)*Math.min(u/ad,v/ab,t/bd));
          for (let channel=0;channel<3;channel++) {
            image.data[4*at+channel] = wire ? (99+99*edge+channel*6)*mix(6) : mix(3+channel);
          }
          image.data[4*at+3]=wire ? 152 : 255;
        }
      }
    }
    c.putImageData(image,0,0);
    ctx.drawImage(layer,0,floor-h);
  }

  const cx=760, floor=914, scale=810;
  const xy=([,y,z])=>[cx-z*scale, floor-y*scale];
  const pos=name=>xy(bind[name]);
  picture(cx, floor, scale, 0, true);
  line(80,floor,1440,floor,grey,2);
  const [sx,sy]=pos('FrontUpper.R'), [hx,hy]=pos('RearUpper.R');
  const [rear,H]=xy([0,stats.H,stats.rear]);
  function ruler(x, mark, y, color) {
    line(x,y,mark,y,color,2,[8,6]);
    line(x,y,x,floor,color,2.5);
    for (const ht of [y,floor]) line(x-11,ht,x+11,ht,color,3);
  }
  ruler(110,sx,H,blue);
  ruler(349,sx,sy,chest);
  ruler(1310,hx,hy,rump);
  label('肩高 H',74,H-65,26,blue,'left',700);
  label((stats.H*1000).toFixed(0)+' mm',74,H-24,30,blue,'left',700);
  label('肩关节',327,sy+61,27,chest,'right',700);
  label(stats.shoulder.toFixed(2)+' H',327,sy+103,32,chest,'right',700);
  label('髋关节',1334,hy+61,27,rump,'left',700);
  label(stats.hip.toFixed(2)+' H',1334,hy+103,32,rump,'left',700);
  line(sx,H,sx,sy,blue,2,[6,4]); dot(sx,H,blue);
  line(rear,hy+32,rear,970,grey,1.5,[6,7]);
  line(sx,sy,sx,970,grey,1.5,[6,7]);
  line(sx,963,rear,963,grey,2);
  for(const x of [sx,rear]) line(x,953,x,973,grey,2);
  label('肩至臀后缘　'+stats.ratio.toFixed(2)+' H', (sx+rear)/2,1004,27,ink,'center',700);
  const chains = [
    ['Head','Neck','Chest','Spine','Body','Pelvis','TailRoot','TailMid','TailTip'],
    ['Chest','FrontUpper.R','FrontLower.R','FrontPaw.R'],
    ['Pelvis','RearUpper.R','Haunch.R','RearLower.R','RearAnkle.R','RearPaw.R'],
  ];
  for (const chain of chains) for (let i=1;i<chain.length;i++) {
    const a=pos(chain[i-1]), b=pos(chain[i]);
    line(...a,...b,paper,10);
    line(...a,...b,ink,5);
  }
  for(const name of new Set(chains.flat())) {
    dot(...pos(name), paper, 10); dot(...pos(name),ink,6.5);
  }
  for(const [x,y,col] of [[sx,sy,chest],[hx,hy,rump]]) {
    dot(x,y,paper,15); dot(x,y,col,12); dot(x,y,paper,4);
  }

  line(72,1048,1448,1048,'#c8d0d0',2);
  label('02　热扩散与环线平滑',72,1113,32,ink,'left',700);
  label('顶点按各组骨骼的权重混色，渐变表示影响范围交叠。',1448,1112,26,grey,'right');
  picture(607,1774,715,.39,false);
  for (const [i,[name,,rgb]] of palette.entries()) {
    const y=1220+i*62;
    dot(1210,y-10,'rgb('+rgb.join(',')+')',14);
    label(name,1246,y,27);
  }
  line(72,1810,1448,1810,'#c8d0d0',2);
  label(Object.keys(bind).length+' 根骨骼（含根骨）　·　每个顶点最多 '+(stats.histogram.findLastIndex(n=>n>0)+1)+' 根骨骼影响',72,1858,24,grey);
  label('原始网格　'+parts.reduce((n,p)=>n+p.faces.length,0)+' 个三角面',1448,1858,24,grey,'right');
  return sheet.toDataURL('image/webp', .96).split(',')[1];
}

async function main() {
  const [input,output] = process.argv.slice(2);
  const data = JSON.parse(fs.readFileSync(input,'utf8'));
  assert.equal(data.kind,'orange');
  const stats = inspect(data);
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({executablePath, headless:true});
  try {
    const page = await browser.newPage();
    const parts = data.parts.map(({xyz, faces, normal, weights}) => ({ xyz, faces, normal, weights }));
    const bytes = await page.evaluate(draw,JSON.stringify({parts, bind:data.bind, stats}));
    fs.writeFileSync(output,Buffer.from(bytes,'base64'));
    console.log(JSON.stringify(stats));
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e); process.exitCode=1});
