/* The four GLBs share the seated sculpt, rig and atlas layout. Keep their
 * detailed head and join its neck loop to the subdivided four-legged body. */
(function (window) {
  'use strict';
  var T = window.THREE, data;
  var boneNames = ['Body','FrontUpperL','FrontLowerL','FrontPawL','RearUpperL','RearLowerL','RearAnkleL','RearPawL',
    'FrontUpperR','FrontLowerR','FrontPawR','RearUpperR','RearLowerR','RearAnkleR','RearPawR','TailRoot','TailMid','TailTip'];
  var kinds = ['orange','calico','black','tabby'];

  function skinData() {
    if (data) return data;
    var bytes = Uint8Array.from(atob('__KITTEN_SKIN__'), function (ch) { return ch.charCodeAt(0); });
    var header = new DataView(bytes.buffer), offset = 10;
    if (header.getUint32(0) !== 0x4b534b32) throw Error('Unknown kitten skin');
    var count = header.getUint16(4,true), faces = header.getUint16(6,true), rim = header.getUint16(8,true);
    function take(Type, n) {
      var array = new Type(bytes.buffer, offset, n);
      offset += n * Type.BYTES_PER_ELEMENT;
      return array;
    }
    data = { count:count, p:take(Int16Array,count*3), walk:take(Int16Array,count*3), joints:take(Uint8Array,count*4), weights:take(Uint8Array,count*4),
      faces:take(Uint16Array,faces*3), rim:take(Uint16Array,rim), normals:take(Int8Array,count*3), colors:kinds.map(function () { return take(Uint8Array,count*3); }) };
    return data;
  }

  function angle(x,z) { return Math.atan2(x,z-.014); }

  function geometry(source, part, kind) {
    var body = skinData(), original = source.attributes, head = original.position, sourceIndex = source.index;
    var index = Array.from(body.faces), keep = new Map(), seam = new Map(), edges = new Map();
    var next = body.count, palette = body.colors[kinds.indexOf(kind)];
    function headVertex(i) {
      if (!keep.has(i)) keep.set(i,next++);
      return keep.get(i);
    }
    // Each UV split along the original neck has an identical position. Build
    // the boundary in geometric vertex space, while preserving every face UV.
    function seamVertex(i) {
      var key = head.getX(i)+','+head.getY(i)+','+head.getZ(i);
      if (!seam.has(key)) seam.set(key,headVertex(i));
      return seam.get(key);
    }
    for (var f=0; f<sourceIndex.count; f+=3) {
      var a=sourceIndex.getX(f), b=sourceIndex.getX(f+1), c=sourceIndex.getX(f+2);
      if ((head.getY(a)+head.getY(b)+head.getY(c))/3 <= .511) continue;
      index.push(headVertex(a),headVertex(b),headVertex(c));
      var tri=[seamVertex(a),seamVertex(b),seamVertex(c)];
      for (var k=0;k<3;k++) {
        var u=tri[k], v=tri[(k+1)%3], edge=Math.min(u,v)+','+Math.max(u,v);
        if (edges.has(edge)) edges.delete(edge); else edges.set(edge,[u,v]);
      }
    }
    var position=new Float32Array(next*3), uv=new Float32Array(next*2);
    var joint=new Uint8Array(next*4), weight=new Float32Array(next*4), color=new Uint8Array(next*3);
    var table=boneNames.map(function (name) {
      var id=part.skeleton.bones.findIndex(function (b) { return b.name===name; });
      if (id<0) throw Error('Missing kitten joint '+name);
      return id;
    });
    // Store the palette in linear space at shader precision. sRGB bytes keep
    // the coal kitten's subtle washes distinguishable in the compact asset.
    var linear=new Float32Array(256);
    for (var l=0;l<256;l++) {
      var srgb=l/255;
      linear[l]=srgb<=.04045 ? srgb/12.92 : Math.pow((srgb+.055)/1.055,2.4);
    }
    for (var i=0;i<body.count*3;i++) { position[i]=body.p[i]/32767; color[i]=palette[i]; }
    for (var j=0;j<body.count*4;j++) { joint[j]=table[body.joints[j]]; weight[j]=body.weights[j]/255; }
    var rim=Array.from(body.rim), p=new T.Vector3(), v4=new T.Vector4();
    var byAngle=function (i) { return angle(position[i*3],position[i*3+2]); };
    var rimAngles=rim.map(byAngle);
    keep.forEach(function (target,id) {
      p.fromBufferAttribute(head,id).toArray(position,target*3);
      uv[target*2]=original.uv.getX(id); uv[target*2+1]=original.uv.getY(id);
      v4.fromBufferAttribute(original.skinIndex,id).toArray(joint,target*4);
      v4.fromBufferAttribute(original.skinWeight,id).toArray(weight,target*4);
      // The short neck collar fades into the original textured face. Continue
      // the local pigment around the circumference, including the calico patches.
      var theta=byAngle(target), lo=rim.length-1, hi=0;
      for (var r=1;r<rim.length;r++) if (theta>=rimAngles[r-1] && theta<rimAngles[r]) { lo=r-1; hi=r; break; }
      var arc=(rimAngles[hi]-rimAngles[lo]+2*Math.PI)%(2*Math.PI);
      var t=((theta-rimAngles[lo]+2*Math.PI)%(2*Math.PI))/arc;
      for (var ch=0;ch<3;ch++) color[target*3+ch]=Math.round((1-t)*palette[rim[lo]*3+ch]+t*palette[rim[hi]*3+ch]);
    });
    // Follow the actual boundary (irregular triangles can double back in
    // azimuth). Join both oriented loops with an advancing strip.
    var neighbor=new Map();
    edges.forEach(function (pair) { neighbor.set(pair[1],pair[0]); });
    var neck=[], first=Array.from(neighbor.keys()).sort(function(a,b){return byAngle(a)-byAngle(b);})[0];
    var cursor=first;
    do { neck.push(cursor); cursor=neighbor.get(cursor); } while (cursor!==first && cursor!==undefined && neck.length<=edges.size);
    if (cursor!==first || neck.length!==edges.size) throw Error('Open kitten neck contour');
    function orient(loop) {
      var sum=0;
      for (var i=0;i<loop.length;i++) {
        var a=loop[i]*3,b=loop[(i+1)%loop.length]*3;
        sum+=position[a+2]*position[b]-position[a]*position[b+2];
      }
      if (sum<0) loop.splice(1,loop.length-1,...loop.slice(1).reverse());
    }
    orient(neck);
    function progress(loop) {
      var length=[0], total=0;
      for (var i=0;i<loop.length;i++) {
        var a=loop[i]*3, b=loop[(i+1)%loop.length]*3;
        total+=Math.hypot(position[a]-position[b],position[a+2]-position[b+2]);
        length.push(total);
      }
      return length.map(function (v) { return v/total; });
    }
    var lowerArc=progress(rim), upperArc=progress(neck);
    var h=0,r=0;
    while (r<rim.length || h<neck.length) {
      var low=rim[r%rim.length], high=neck[h%neck.length];
      if (h===neck.length || (r<rim.length && lowerArc[r+1] < upperArc[h+1])) {
        index.push(low,rim[++r%rim.length],high);
      } else index.push(low,neck[++h%neck.length],high);
    }
    var g=new T.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position',new T.BufferAttribute(position,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setAttribute('skinIndex',new T.BufferAttribute(joint,4));
    g.setAttribute('skinWeight',new T.BufferAttribute(weight,4));
    g.setAttribute('color',new T.BufferAttribute(Float32Array.from(color,function(c){return linear[c];}),3));
    g.computeVertexNormals();
    var normals=g.attributes.normal;
    // Average the collar across UV duplicates. Keep the transferred sculpt
    // normals above the collar so face details and eyelids retain their lighting.
    var sums=new Map();
    keep.forEach(function (target,id) {
      var key=seamVertex(id), sum=sums.get(key);
      if (!sum) { sum=new T.Vector3(); sums.set(key,sum); }
      sum.add(p.fromBufferAttribute(normals,target));
    });
    var authorNormal=new T.Vector3();
    keep.forEach(function (target,id) {
      p.copy(sums.get(seamVertex(id))).normalize();
      authorNormal.fromBufferAttribute(original.normal,id).normalize();
      p.lerp(authorNormal,T.MathUtils.smoothstep(head.getY(id),.505,.55)).normalize();
      normals.setXYZ(target,p.x,p.y,p.z);
    });
    g.setAttribute('l2SeatPosition',g.attributes.position);
    g.setAttribute('l2SeatNormal',normals);
    var walking=position.slice(), walkingNormals=normals.array.slice();
    for (var v=0;v<body.count*3;v++) {
      walking[v]=body.walk[v]/32767;
      // The top ring shares the averaged collar normals with the head.
      if (position[3*Math.floor(v/3)+1]<.44) walkingNormals[v]=body.normals[v]/127;
    }
    g.setAttribute('position',new T.BufferAttribute(walking,3));
    g.setAttribute('normal',new T.BufferAttribute(walkingNormals,3));
    return g;
  }
  window.GardenKittenSkin={geometry:geometry};
})(window);
