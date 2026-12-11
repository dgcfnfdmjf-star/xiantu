// A model-space pose for the original 864 x 1152 Garp artwork.
// The blue sleeve contains shoulder and elbow; the separate hand texture
// contains a bare forearm, the wrist and a closed fist. All coordinates
// below use the rig's own canvas, so camera zoom, pan and DPR stay native.
const DURATION = 1.36;
const REST = [[280,266], [217,376], [162,472], [123,535], [94,578]];
const GUARD = [[288,277], [183,337], [157,366], [163,342], [176,311]];
const STRIKE = [[290,255], [246,324], [302,311], [0,0], [401,271]];
const frames = [
  // seconds, gather, extension, recoil
  [0,0,0,0], [.34,1,0,0], [.42,1,0,0], [.585,0,1,0],
  [.685,0,1,0], [.84,.03,.77,.55], [1.09,.25,.10,.18], [DURATION,0,0,0]
];
let start = -Infinity, queued = false;
const clamp = t => Math.max(0,Math.min(1,t));
const ease = t => t*t*(3-2*t);
const smooth = (a,b,t) => ease(clamp((t-a)/(b-a)));
const mix = (a,b,t) => a+(b-a)*t;

function play() {
  const now = performance.now()/1000;
  if (now < start+DURATION) { queued = true; return; }
  start = now; queued = false;
}
function reset() { start = -Infinity; queued = false; }

function bone(from, to, a, b, girth) {
  const dx=to[0]-from[0], dy=to[1]-from[1], length=Math.hypot(dx,dy);
  const tx=b[0]-a[0], ty=b[1]-a[1], span=Math.hypot(tx,ty);
  const ux=dx/length, uy=dy/length, vx=tx/span, vy=ty/span;
  return {
    a: (tx/length)*ux+girth*vy*uy, b: (ty/length)*ux-girth*vx*uy,
    c: (tx/length)*uy-girth*vy*ux, d: (ty/length)*uy+girth*vx*ux,
    sx:from[0], sy:from[1], x:a[0], y:a[1]
  };
}
function affine(m,x,y,out) {
  const dx=x-m.sx, dy=y-m.sy;
  out[0]=m.x+m.a*dx+m.c*dy; out[1]=m.y+m.b*dx+m.d*dy;
}
function rigid(center,target,angle,sx,sy) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return {a:c*sx,b:s*sx,c:-s*sy,d:c*sy,sx:center[0],sy:center[1],x:target[0],y:target[1]};
}

// Perspective compresses the heel of the hand behind the front knuckles.
function palm(p,x,y,out) {
  affine(p.fist,x,y,out);
  const along = -(x-REST[3][0])*.559 + (y-REST[3][1])*.829;
  const depth = 1 - .54*p.extend*(1-smooth(-9,43,along));
  out[0]=mix(p.fist.x,out[0],depth); out[1]=mix(p.fist.y,out[1],depth);
}
function sample(t) {
  let index=1;
  while(index<frames.length-1 && frames[index][0]<t) index++;
  const a=frames[index-1], b=frames[index];
  const u=ease(clamp((t-a[0])/(b[0]-a[0])));
  const gather=mix(a[1],b[1],u), extend=mix(a[2],b[2],u), rebound=mix(a[3],b[3],u);
  const arm=REST.map((p,i)=>[
    p[0]+gather*(GUARD[i][0]-p[0])+extend*(STRIKE[i][0]-p[0]),
    p[1]+gather*(GUARD[i][1]-p[1])+extend*(STRIKE[i][1]-p[1])
  ]);
  // Rotate the knuckles toward the lens. The original palm stays a single
  // scaled drawing; the forearm attaches to its rotated wrist landmark.
  const fist=rigid(REST[4],arm[4], -2.24*gather-2.36*extend+.05*rebound,
    1+.12*gather+1.36*extend,1+.08*gather+1.08*extend);
  const wrist=[0,0]; palm({fist,extend},REST[3][0],REST[3][1],wrist);
  const result={ gather,extend,rebound,weight:Math.min(1,gather+extend+.3*rebound),fist,
    bicep:bone(REST[0],REST[1],arm[0],arm[1],1+.12*gather+.23*extend),
    sleeve:bone(REST[1],REST[2],arm[1],arm[2],1+.09*gather+.29*extend),
    forearm:bone(REST[2],REST[3],arm[2],wrist,1+.08*gather+.40*extend),
    // The left arm counterbalances the right shoulder and keeps a bent guard.
    guard:rigid([584,275],[584,275],.085*gather+.31*extend,1-.04*extend,1-.17*extend)
  };
  result.headSin=Math.sin(-.048*gather+.056*extend);
  result.headCos=Math.cos(-.048*gather+.056*extend);
  return result;
}

function frame(packId, now) {
  if(packId!=='garp') return null;
  if(now>=start+DURATION && queued) {start=now; queued=false;}
  if(now<start || now>=start+DURATION) return null;
  return sample(now-start);
}

// Two affine bone transforms meet at the same landmark; feather the bend
// through the painted elbow/cuff. The front of the fist stays rigid.
const A=[0,0], B=[0,0];
function rightLimb(p,id,x,y) {
  if(id==='arm_R') {
    affine(p.bicep,x,y,A); affine(p.sleeve,x,y,B);
    const u=smooth(335,404,y);
    A[0]=mix(A[0],B[0],u); A[1]=mix(A[1],B[1],u);
  } else {
    affine(p.forearm,x,y,A); palm(p,x,y,B);
    const along=-(x-REST[3][0])*.559+(y-REST[3][1])*.829;
    const u=smooth(-16,8,along);
    A[0]=mix(A[0],B[0],u); A[1]=mix(A[1],B[1],u);
  }
}

function deform(renderer, part, pose) {
  const rest=part.basePositions, live=part.deformedPositions, id=part.meta.id;
  const right=id==='arm_R'||id==='hand_R', left=id==='arm_L'||id==='hand_L';
  const head=part.meta.zIndex>=13 || id==='back_hair';
  const g=pose.gather,e=pose.extend,r=pose.rebound;
  // The tracking engine supplies breathing and body motion. Suppress only
  // its free arm swing during the punch, retaining the tracked shoulder.
  let ax=0,ay=0;
  if(right||left) {
    const sx=right?280:584;
    renderer.evalBodyPointInPlace(sx,275,1,true);
    ax=renderer.tmpX-sx; ay=renderer.tmpY-275;
  }
  for(let i=0;i<rest.length;i+=2) {
    const x=rest[i], y=rest[i+1];
    let px=live[i], py=live[i+1];
    if(right||left) {
      if(right) rightLimb(pose,id,x,y); else affine(pose.guard,x,y,A);
      const shoulderFade = id.startsWith('arm_') ? smooth(248,330,y) : 1;
      px=mix(px,A[0]+mix(px-x,ax,pose.weight),shoulderFade);
      py=mix(py,A[1]+mix(py-y,ay,pose.weight),shoulderFade);
    }
    const upper=right||left||head ? 1 : 1-smooth(269,1094,y);
    // Weight travels through the waist. Both soles remain on their marks.
    px+=upper*(-24*g+31*e+5*r+(x-432)*(.015*g-.045*e));
    py+=upper*(18*g-11*e+6*r+(x-432)*(.028*g-.043*e));
    if(head) {
      const dx=px-(432+upper*(-24*g+31*e+5*r)),dy=py-(205+upper*(18*g-11*e+6*r));
      px+=(pose.headCos-1)*dx-pose.headSin*dy+7*g-10*e;
      py+=pose.headSin*dx+(pose.headCos-1)*dy+6*g-4*e;
    }
    live[i]=px;live[i+1]=py;
  }
  part.bufferDirty=true;
}

function drawNearArm(renderer) {
  const hand=renderer.partMap.get('hand_R'), arm=renderer.partMap.get('arm_R');
  const draw=(part,mode)=>{
    if(part && part.meta.visible && part.liveOpacity>.004)
      renderer.drawPartMesh(part,part.liveOpacity,part.liveLedGlow,part.liveCheekBlush,part.liveSparkleBoost,mode);
  };
  // Bare arm, cloth cuff, then knuckles. Modes split along the source UVs,
  // keeping every pixel on exactly its original layer at the join.
  draw(arm,5); draw(hand,4); draw(hand,6);
}

export const GarpPunch={play,reset,frame,deform,drawNearArm};
window.GarpPunch=GarpPunch;
