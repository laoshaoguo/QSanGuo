import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { SoftwareRenderer } from './software-renderer.js';
import { createChibi, poseChibi, setFlash, chibiKinds } from './chibi.js?v=9.2';
import { Effects, ScreenFx } from './effects.js?v=9.5';

export const path = [[-6,-3],[-3.5,-3],[-3.5,0],[0,0],[0,3],[3.5,3],[3.5,-2],[6,-2]];
export const pads = [[-5,-.5],[-5,2.3],[-2,-1.3],[-1.5,2],[1.2,-2],[1.7,1.5],[4.8,.8],[5,-4]];
const assetFiles = {
  gate:'gate', wall:'palace-wall', drum:'drum', rack:'polearm-rack',
  catapult:'siege-catapult', ballista:'siege-ballista', banner:'flag-banner-long',
  base:'tower-square-base', loft:'tower-square-mid-open', roof:'tower-square-roof',
  tree:'nature/td-detail-tree', rocks:'nature/td-detail-rocks',
  hall:'ceremonial-hall', pavilion:'water-pavilion', crossbowman:'crossbowman'
};

// Zhang Fei stands off the build pads so his nameplate does not cover a tower marker.
// Roar radius in game.js is measured from this spot and still covers the north bend.
export const heroSpots = {liu:[4.55,-.75], guan:[-.8,1], zhang:[-2.85,3.35]};
// Face direction matches 关羽's attack turn: world (dx,dz) becomes atan2(-dx,-dz).
const faceToward = (from, to) => {
  const dx = to[0]-from[0], dz = to[1]-from[1], len = Math.hypot(dx, dz)||1;
  return Math.atan2(-dx/len, -dz/len);
};
const orientations = {liu:faceToward(heroSpots.liu,[3.5,3]), guan:-2.35, zhang:2.9};
const figureHeights = {liu:1.7, guan:1.82, zhang:1.75, normal:1.2, fast:1.42, armor:1.3, boss:1.95};
const shadowSize = {liu:.62, guan:.66, zhang:.64, normal:.48, fast:.62, armor:.54, boss:.8};
const heroAura = {liu:0x6fb4ff, guan:0x4dffa0, zhang:0xffa64d};
const towerRange = {arrow:2.7, fire:2.4, ice:2.6, lightning:2.8};
const lerpAngle = (a,b,t) => a + Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

function segmentDistance(x,z) {
  let best = Infinity;
  for (let i=0;i<path.length-1;i++) {
    const [ax,az] = path[i], [bx,bz] = path[i+1];
    const dx = bx-ax, dz = bz-az, len = dx*dx+dz*dz;
    const t = Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len));
    best = Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));
  }
  return best;
}
const padDistance = (x,z) => Math.min(...pads.map(([px,pz])=>Math.hypot(x-px,z-pz)));
const pond = {x:-5.5, z:4.95, r:1.45};

function seeded(seed) {
  let s = seed;
  return () => (s = (s*16807) % 2147483647) / 2147483647;
}

function coloured(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  const c = new T.Color(hex), n = g.attributes.position.count, data = new Float32Array(n*3);
  for (let i=0;i<n;i++) data.set([c.r,c.g,c.b],i*3);
  g.setAttribute('color',new T.BufferAttribute(data,3));
  return g;
}

function deviceTier() {
  const q = new URLSearchParams(location.search);
  if (q.has('low')) return 'low';
  if (q.has('high')) return 'high';
  const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 4;
  return cores <= 4 || memory <= 3 ? 'low' : 'high';
}

export class Battlefield {
  constructor(canvas, buttons) {
    this.canvas = canvas;
    this.buttons = buttons;
    this.tier = deviceTier();
    this.coarse = matchMedia('(pointer: coarse)').matches;
    const context = canvas.getContext('webgl2',{antialias:(window.devicePixelRatio||1) < 2 || this.tier === 'high' && !this.coarse,alpha:false,powerPreference:'high-performance'});
    this.renderer = context ? new T.WebGLRenderer({canvas,context}) : new SoftwareRenderer(canvas);
    this.mode = context ? 'WebGL 2':this.renderer.mode;
    this.renderer.setClearColor(0xbfe6f2);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.camera = new T.PerspectiveCamera(40,1,.1,120);
    this.scene = new T.Scene();
    if (context) {
      this.scene.background = this.skyTexture();
      this.scene.fog = new T.Fog(0xd6eef2,26,58);
    }
    this.scene.add(new T.HemisphereLight(0xfff6e0,0x5f8f4c,1.55));
    const sun = new T.DirectionalLight(0xffe4b5,2.5);
    sun.position.set(-6,12,7);
    this.scene.add(sun);
    this.world = new T.Group();
    this.scene.add(this.world);
    this.models = {};
    this.staticMixers = [];
    this.units = new Map();
    this.towers = new Map();
    this.particles = new Map();
    this.angle = .24;
    this.zoom = 1;
    this.clock = 0;
    this.anchor = new T.Vector3();
    this.fx = new Effects(this.scene,{quality:this.tier});
    this.fx.group.visible = !!context;
    this.screen = new ScreenFx(canvas.parentElement);
    this.frameTimes = [];
    this.lastFrame = 0;
    const basic = color => new T.MeshBasicMaterial({color});
    const wave = (color, opacity) => new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
    this.shotMat = {
      shaft:basic(0xffe28a), head:basic(0xfff8dc), fletch:basic(0xe23b32),
      rock:new T.MeshLambertMaterial({color:0x6d4c32}), rockHot:basic(0xff6a1a),
      iron:basic(0xe7f1ff), nick:basic(0x2f74ff),
      drumIn:wave(0xf7fdff,.9), drumMid:wave(0x7ef0ff,.72), drumOut:wave(0x2ec4de,.5),
      blade:basic(0x12a356), bladeEdge:basic(0xf3fff8),
      trail:new T.MeshBasicMaterial({color:0xfff1b0,transparent:true,opacity:.7,depthWrite:false}),
      dust:new T.MeshBasicMaterial({color:0xff7a22,transparent:true,opacity:.6,depthWrite:false}),
      streak:new T.MeshBasicMaterial({color:0xd7ecff,transparent:true,opacity:.8,depthWrite:false}),
      ribbon:new T.MeshBasicMaterial({color:0x5dffb0,transparent:true,opacity:.75,depthWrite:false})
    };
    const crescent = arc => new T.TorusGeometry(.34,.07,5,12,arc).rotateX(-Math.PI/2);
    this.shotGeo = {
      shaft:new T.CylinderGeometry(.07,.06,1.05,6).rotateX(Math.PI/2),
      head:new T.ConeGeometry(.16,.36,7).rotateX(-Math.PI/2),
      fletch:new T.ConeGeometry(.17,.34,4).rotateX(Math.PI/2),
      rock:new T.DodecahedronGeometry(.38,0),
      chip:new T.DodecahedronGeometry(.16,0),
      spark:new T.SphereGeometry(.08,6,5),
      quarrel:new T.CylinderGeometry(.075,.1,.72,5).rotateX(Math.PI/2),
      quarrelTip:new T.ConeGeometry(.11,.24,5).rotateX(-Math.PI/2),
      drumIn:new T.TorusGeometry(.16,.045,5,14),
      drumMid:new T.TorusGeometry(.32,.03,4,16),
      drumOut:new T.TorusGeometry(.48,.02,4,16),
      blade:crescent(Math.PI*1.15),
      bladeEdge:new T.TorusGeometry(.34,.025,4,12,Math.PI*1.15).rotateX(-Math.PI/2)
    };
    this.tmp = {m:new T.Matrix4(), q:new T.Quaternion(), p:new T.Vector3(), s:new T.Vector3(), c:new T.Color(), right:new T.Vector3()};
  }

  makeShot(type) {
    const group = new T.Group();
    const add = (geo, mat, x, y, z) => {
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    const puff = (mat, z, scale) => {
      const mesh = new T.Mesh(this.shotGeo.spark, mat);
      mesh.position.z = z;
      mesh.scale.setScalar(scale);
      group.add(mesh);
    };
    if (type === 'fire') {
      add(this.shotGeo.rock, this.shotMat.rock, 0, 0, 0);
      add(this.shotGeo.chip, this.shotMat.rock, .22, .08, -.06);
      add(this.shotGeo.spark, this.shotMat.rockHot, .16, .2, .12);
      puff(this.shotMat.dust, .62, 2.4);
      puff(this.shotMat.dust, 1.05, 1.5);
    } else if (type === 'ice') {
      add(this.shotGeo.drumIn, this.shotMat.drumIn, 0, 0, 0);
      add(this.shotGeo.drumMid, this.shotMat.drumMid, 0, 0, 0);
      add(this.shotGeo.drumOut, this.shotMat.drumOut, 0, 0, 0);
    } else if (type === 'hero') {
      const spin = new T.Group();
      group.add(spin);
      const blade = new T.Mesh(this.shotGeo.blade, this.shotMat.blade);
      const edge = new T.Mesh(this.shotGeo.bladeEdge, this.shotMat.bladeEdge);
      spin.add(blade, edge);
      group.userData.spin = spin;
      puff(this.shotMat.ribbon, .55, 1.6);
    } else if (type === 'lightning') {
      for (const x of [-.32, 0, .32]) {
        const z = x === 0 ? 0 : .1;
        add(this.shotGeo.quarrel, this.shotMat.iron, x, 0, z);
        add(this.shotGeo.quarrelTip, this.shotMat.nick, x, 0, z-.46);
      }
      puff(this.shotMat.streak, .62, 1.2);
    } else {
      add(this.shotGeo.shaft, this.shotMat.shaft, 0, 0, 0);
      add(this.shotGeo.head, this.shotMat.head, 0, 0, -.7);
      add(this.shotGeo.fletch, this.shotMat.fletch, 0, 0, .66);
      puff(this.shotMat.trail, .95, 1.5);
      puff(this.shotMat.fletch, 1.15, .7);
    }
    return group;
  }

  skyTexture() {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0,0,0,256);
    grad.addColorStop(0,'#5fb8ec');
    grad.addColorStop(.45,'#aee0f4');
    grad.addColorStop(.75,'#e9f6ef');
    grad.addColorStop(1,'#fff0d2');
    g.fillStyle = grad;
    g.fillRect(0,0,4,256);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  async load(onProgress) {
    const manager = new T.LoadingManager();
    if (window.__embeddedModels) {
      manager.setURLModifier(url=>window.__embeddedModels[url.replace(/^\.\//,'')]||url);
    }
    const loader = new GLTFLoader(manager);
    let loaded = 0;
    const entries = await Promise.all(Object.entries(assetFiles).map(async ([key,name]) => {
      const asset = await loader.loadAsync('./assets/'+name+'.glb');
      onProgress(++loaded,Object.keys(assetFiles).length);
      return [key,asset];
    }));
    this.models = Object.fromEntries(entries);
    this.buildMap();
    this.buildOverlays();
    this.heroes = Object.fromEntries(Object.entries(heroSpots).map(([kind,[x,z]])=>[kind,this.addFigure(kind,x,z,.07)]));
    const rangeMat = (color, opacity) => new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
    this.towerRange = new T.Mesh(new T.RingGeometry(.94,1,48), rangeMat(0xffe08a,.7));
    this.skillRange = new T.Mesh(new T.RingGeometry(.97,1,64), rangeMat(0x7dffc0,.55));
    this.focusRing = new T.Mesh(new T.RingGeometry(.7,.9,32), rangeMat(0xffd35a,.9));
    for (const ring of [this.towerRange,this.skillRange,this.focusRing]) {
      ring.rotation.x = -Math.PI/2;
      ring.position.y = .08;
      ring.visible = false;
      this.world.add(ring);
    }
    this.auras = Object.entries(this.heroes).map(([kind,hero])=>{
      const ring = new T.Mesh(new T.RingGeometry(.42,.56,40),new T.MeshBasicMaterial({color:heroAura[kind],transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
      ring.rotation.x = -Math.PI/2;
      ring.position.set(hero.placement.position.x,.075,hero.placement.position.z);
      this.world.add(ring);
      return ring;
    });
  }

  model(key, height, x=0, z=0, y=0, yaw=0) {
    const object = this.models[key].scene.clone();
    const bounds = new T.Box3().setFromObject(object, true);
    const size = bounds.getSize(new T.Vector3());
    const center = bounds.getCenter(new T.Vector3());
    const placement = new T.Group();
    object.position.set(-center.x,-bounds.min.y,-center.z);
    placement.add(object);
    placement.position.set(x,y,z);
    placement.rotation.y = yaw;
    if (height) placement.scale.setScalar(height / size.y);
    return {placement, object, size};
  }

  place(key, height, x, z, y=0, yaw=0, parent=this.world) {
    const instance = this.model(key,height,x,z,y,yaw);
    parent.add(instance.placement);
    return instance;
  }

  buildTerrain() {
    const rnd = seeded(7);
    const geo = new T.PlaneGeometry(32,36,68,56).rotateX(-Math.PI/2);
    const pos = geo.attributes.position, colours = new Float32Array(pos.count*3);
    const lush = new T.Color(0x86d45e), deep = new T.Color(0x5daa45), worn = new T.Color(0xb3c967), c = new T.Color();
    for (let i=0;i<pos.count;i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const d = segmentDistance(x,z), pd = padDistance(x,z), wd = Math.hypot(x-pond.x,z-pond.z);
      const n = Math.sin(x*.9+1.3)*Math.cos(z*.7)*.5+.5*Math.sin(x*.35-z*.5);
      const edge = Math.min(16-Math.abs(x),18-Math.abs(z));
      const lift = Math.min(1,Math.max(0,(d-1.05)/1.1)) * Math.min(1,Math.max(0,(pd-.85)/.8)) * Math.min(1,Math.max(0,(wd-pond.r-.3)/.8)) * Math.min(1,edge/.6);
      pos.setY(i,Math.max(0,n)*.16*lift);
      c.copy(deep).lerp(lush,.5+.5*n).offsetHSL(0,0,(rnd()-.5)*.035);
      if (d < 1.15) c.lerp(worn,(1.15-d)/1.15*.7);
      colours.set([c.r,c.g,c.b],i*3);
    }
    geo.setAttribute('color',new T.BufferAttribute(colours,3));
    geo.computeVertexNormals();
    const terrain = new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
    this.world.add(terrain);
    const layers = [[32.1,.1,36.1,-.055,0x5aa043],[32,.42,36,-.31,0xb07a4a],[31.6,.16,35.6,-.6,0x8a5a36],[31,.22,35.2,-.78,0x6c4a34]];
    for (const [w,h,d,y,col] of layers) {
      const slab = new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:col}));
      slab.position.y = y;
      this.world.add(slab);
    }
  }

  buildRoad() {
    for (const [width,y,color] of [[1.16,.012,0xb5834f],[.94,.024,0xecd39b]]) {
      const road = new T.MeshLambertMaterial({color});
      const join = new T.CircleGeometry(width/2,20);
      const side = new T.BoxGeometry(width,.018,1);
      for (let i=0;i<path.length;i++) {
        const [x,z] = path[i];
        const corner = new T.Mesh(join,road);
        corner.rotation.x = -Math.PI/2;
        corner.position.set(x,y+.009,z);
        this.world.add(corner);
        if (i === path.length-1) continue;
        const [xx,zz] = path[i+1];
        const tile = new T.Mesh(side,road);
        tile.position.set((x+xx)/2,y,(z+zz)/2);
        tile.rotation.y = Math.atan2(xx-x,zz-z);
        tile.scale.z = Math.hypot(xx-x,zz-z);
        this.world.add(tile);
      }
    }
    const stones = [];
    const rnd = seeded(11);
    for (let i=0;i<path.length-1;i++) {
      const [ax,az] = path[i], [bx,bz] = path[i+1];
      const len = Math.hypot(bx-ax,bz-az), nx = -(bz-az)/len, nz = (bx-ax)/len;
      for (let t=.3;t<len-.3;t+=.42) for (const s of [-1,1]) {
        const x = ax+(bx-ax)*t/len+nx*s*.62, z = az+(bz-az)*t/len+nz*s*.62;
        if (segmentDistance(x,z) < .5) continue;
        stones.push([x,z,.06+rnd()*.05,rnd()]);
      }
    }
    const stoneMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({color:0xffffff}),stones.length);
    stones.forEach(([x,z,s,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,.02,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,r*6),this.tmp.s.set(s*1.3,s*.6,s));
      stoneMesh.setMatrixAt(i,this.tmp.m);
      stoneMesh.setColorAt(i,this.tmp.c.set(r<.5?0xd8d2c4:0xbdb5a6));
    });
    this.world.add(stoneMesh);
  }

  buildWater() {
    if (this.mode !== 'WebGL 2') {
      const water = new T.Mesh(new T.CircleGeometry(pond.r,24),new T.MeshLambertMaterial({color:0x5ec4dc}));
      water.rotation.x = -Math.PI/2;
      water.position.set(pond.x,.03,pond.z);
      this.world.add(water);
    } else {
      this.waterMaterial = new T.ShaderMaterial({
        uniforms:{uTime:{value:0}},
        vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader:`uniform float uTime; varying vec2 vUv;
        void main(){ vec2 c=vUv*2.0-1.0; float r=length(c);
          float w=sin(r*22.0-uTime*2.2)*0.5+0.5; float w2=sin((c.x+c.y)*14.0+uTime*1.3)*0.5+0.5;
          vec3 col=mix(vec3(0.33,0.74,0.86),vec3(0.62,0.9,0.96),w*0.35+w2*0.25);
          col=mix(col,vec3(1.0),smoothstep(0.86,0.97,r)*0.7);
          gl_FragColor=vec4(col,1.0); }`
      });
      const water = new T.Mesh(new T.CircleGeometry(pond.r,40),this.waterMaterial);
      water.rotation.x = -Math.PI/2;
      water.position.set(pond.x,.03,pond.z);
      this.world.add(water);
    }
    const rim = new T.Mesh(new T.TorusGeometry(pond.r+.04,.09,5,40),new T.MeshLambertMaterial({color:0xcfc6b3}));
    rim.rotation.x = -Math.PI/2;
    rim.scale.z = .5;
    rim.position.set(pond.x,.04,pond.z);
    this.world.add(rim);
    const lily = new T.InstancedMesh(new T.CircleGeometry(.14,10).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x4fa34a}),5);
    [[-.6,.3],[.5,-.5],[.2,.7],[-.3,-.7],[.8,.2]].forEach(([dx,dz],i)=>{
      this.tmp.m.makeTranslation(pond.x+dx,.045,pond.z+dz);
      lily.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(lily);
  }

  buildFoliage() {
    const rnd = seeded(23);
    const free = (x,z,clear=.95) => segmentDistance(x,z)>clear && padDistance(x,z)>.9 && Math.hypot(x-pond.x,z-pond.z)>pond.r+.25 && !(x>5.6) && Math.abs(x)<8.2 && Math.abs(z)<6.7;
    const blade = mergeGeometries([0,1,2].map(i=>new T.ConeGeometry(.03,.22,3).translate(0,.11,0).rotateZ((i-1)*.35).rotateY(i*2.1)));
    const tufts = [];
    for (let k=0;tufts.length<(this.tier==='low'?110:190) && k<4000;k++) {
      const x = (rnd()-.5)*16.4, z = (rnd()-.5)*13.4;
      if (free(x,z)) tufts.push([x,z,.7+rnd()*.7,rnd()]);
    }
    const grass = new T.InstancedMesh(blade,new T.MeshLambertMaterial({color:0xffffff}),tufts.length);
    tufts.forEach(([x,z,s,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,r*6.3),this.tmp.s.setScalar(s));
      grass.setMatrixAt(i,this.tmp.m);
      grass.setColorAt(i,this.tmp.c.setHSL(.27+r*.05,.5,.42+r*.1));
    });
    this.world.add(grass);
    const bloom = mergeGeometries([
      coloured(new T.CylinderGeometry(.008,.008,.12,3).translate(0,.06,0),0x4f8f3a),
      coloured(new T.IcosahedronGeometry(.045,0).translate(0,.13,0),0xffffff)
    ]);
    const flowerSpots = [];
    for (let k=0;flowerSpots.length<(this.tier==='low'?45:80) && k<4000;k++) {
      const x = (rnd()-.5)*16.4, z = (rnd()-.5)*13.4;
      if (free(x,z,1.05)) flowerSpots.push([x,z,rnd()]);
    }
    const palette = [0xff8fb1,0xffffff,0xffe066,0xff6b6b,0xc59bff];
    const flowers = new T.InstancedMesh(bloom,new T.MeshLambertMaterial({vertexColors:true}),flowerSpots.length);
    flowerSpots.forEach(([x,z,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.identity(),this.tmp.s.setScalar(1.2+r*.6));
      flowers.setMatrixAt(i,this.tmp.m);
      flowers.setColorAt(i,this.tmp.c.set(palette[Math.floor(r*palette.length)]));
    });
    this.world.add(flowers);

    const peach = mergeGeometries([
      coloured(new T.CylinderGeometry(.07,.11,.7,6).translate(0,.35,0),0x7a4a2c),
      coloured(new T.CylinderGeometry(.04,.05,.35,5).rotateZ(.8).translate(.15,.6,0),0x7a4a2c),
      coloured(new T.IcosahedronGeometry(.42,1).translate(0,.95,0),0xffa6c4),
      coloured(new T.IcosahedronGeometry(.32,1).translate(.3,.85,.12),0xffc4d6),
      coloured(new T.IcosahedronGeometry(.3,1).translate(-.28,.88,-.1),0xff93b6),
      coloured(new T.IcosahedronGeometry(.26,1).translate(.05,1.22,.05),0xffd6e3)
    ]);
    const peachSpots = [[-5.6,5.9,1.15],[-7.2,-4.6,1],[1.2,5.65,1.1],[3.6,-5.8,1.05],[-3.4,-5.95,.95],[7.3,4.85,1.1],[-7.4,.6,.9]];
    const peaches = new T.InstancedMesh(peach,new T.MeshLambertMaterial({vertexColors:true}),peachSpots.length);
    peachSpots.forEach(([x,z,s],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,i*1.7),this.tmp.s.setScalar(s));
      peaches.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(peaches);
    this.peachSpots = peachSpots;

    const lantern = mergeGeometries([
      coloured(new T.CylinderGeometry(.03,.035,1.1,6).translate(0,.55,0),0x5a3a24),
      coloured(new T.BoxGeometry(.3,.03,.04).translate(.12,1.08,0),0x5a3a24),
      coloured(new T.SphereGeometry(.12,10,8).scale(1,1.2,1).translate(.24,.9,0),0xe5392f),
      coloured(new T.CylinderGeometry(.06,.06,.04,8).translate(.24,1.05,0),0xffc94a),
      coloured(new T.CylinderGeometry(.06,.06,.04,8).translate(.24,.75,0),0xffc94a)
    ]);
    const lanternSpots = [[5.3,-3.05,0],[5.3,-.95,0],[-6.4,-2.1,Math.PI],[-.9,3.95,Math.PI/2],[2.6,3.95,Math.PI/2]];
    const lanterns = new T.InstancedMesh(lantern,new T.MeshLambertMaterial({vertexColors:true,emissive:0x3a0d08}),lanternSpots.length);
    lanternSpots.forEach(([x,z,yaw],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,yaw),this.tmp.s.setScalar(1));
      lanterns.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(lanterns);
  }

  buildBackdrop() {
    const rnd = seeded(5);
    const peaks = [];
    for (let i=0;i<22;i++) {
      const a = i/22*Math.PI*2+rnd()*.2, r = 24+rnd()*8, h = 5+rnd()*6, w = 3.5+rnd()*3;
      const x = Math.cos(a)*r, z = Math.sin(a)*r;
      peaks.push(coloured(new T.ConeGeometry(w,h,6).translate(x,h/2-3.2,z),rnd()<.5?0x7fb09a:0x96c2ad));
      peaks.push(coloured(new T.ConeGeometry(w*.32,h*.3,6).translate(x,h-3.2-h*.15+.01,z),0xf4f8f0));
    }
    const mountains = new T.Mesh(mergeGeometries(peaks),new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    this.world.add(mountains);
    const puffs = [];
    for (let i=0;i<26;i++) {
      const a = i/26*Math.PI*2, r = 11+rnd()*3;
      const x = Math.cos(a)*r*1.1, z = Math.sin(a)*r*.95;
      for (let k=0;k<3;k++) puffs.push(new T.IcosahedronGeometry(.7+rnd()*.7,1).scale(1.4,.7,1).translate(x+(rnd()-.5)*1.8,-2.4+rnd()*.5,z+(rnd()-.5)*1.8));
    }
    this.clouds = new T.Mesh(mergeGeometries(puffs),new T.MeshLambertMaterial({color:0xffffff,emissive:0x8a9aa8}));
    this.world.add(this.clouds);
  }

  buildMap() {
    this.buildTerrain();
    this.buildRoad();
    this.buildWater();
    this.buildFoliage();
    this.buildBackdrop();
    for (const [x,z] of pads) {
      const tile = new T.Mesh(new T.CylinderGeometry(.24,.28,.08,16),new T.MeshLambertMaterial({color:0xb7a07a}));
      tile.position.set(x,.04,z);
      this.world.add(tile);
      const rim = new T.Mesh(new T.RingGeometry(.2,.25,16),new T.MeshBasicMaterial({color:0xffd36b}));
      rim.position.set(x,.118,z);
      rim.rotation.x = -Math.PI/2;
      this.world.add(rim);
    }

    const gate = this.place('gate',2.55,6.4,-2,0,-Math.PI/2);
    const mixer = new T.AnimationMixer(gate.object);
    mixer.clipAction(this.models.gate.animations.find(clip=>clip.name==='bell-swing')).play();
    mixer.timeScale = .55;
    this.staticMixers.push(mixer);
    for (const z of [-4.31,-5.85,.3,1.83]) this.place('wall',.86,6.4,z,0,-Math.PI/2);
    this.place('wall',.86,7.68,-6.6);
    this.place('rack',.9,7.75,.06,0,-Math.PI/2);
    for (const [x,z,yaw] of [[-6.6,-4.15,.1],[7.5,-3.2,-.2],[7.5,-.8,.25]]) this.place('banner',1.42,x,z,0,yaw);
    const hall = this.place('hall',2.45,6.3,-5.25);
    const hallOpen = this.models.hall.animations.find(clip=>clip.name.toLowerCase().includes('open'));
    if (hallOpen) {
      const hallMixer = new T.AnimationMixer(hall.object);
      const openAction = hallMixer.clipAction(hallOpen);
      openAction.setLoop(T.LoopOnce,1);
      openAction.clampWhenFinished = true;
      openAction.play();
      this.staticMixers.push(hallMixer);
    }
    const pines = [[-7,-5],[-6.8,4.6],[2.8,5.25],[5.8,5.3],[-5.3,-5.8],[-.7,-5.8],[1.9,-5.4]];
    pines.forEach(([x,z],i) => this.place('tree',.62+(i%4)*.12,x,z,0,i*1.9));
    this.place('pavilion',1.75,pond.x+.1,pond.z+.6);
    this.place('crossbowman',.9,5.65,-2.9,0,-1.57);
    this.place('crossbowman',.9,5.65,-1.1,0,-1.57);
    for (const [x,z] of [[-5.9,-5.4],[-7,2.6],[-3.7,4.65],[-.6,-3.75],[2.4,-5.8],[5.65,4.45],[7,3.5],[7.55,-5.6]]) this.place('rocks',.31,x,z,0,x);
  }

  buildOverlays() {
    const blob = document.createElement('canvas');
    blob.width = blob.height = 64;
    const g = blob.getContext('2d'), grad = g.createRadialGradient(32,32,2,32,32,32);
    grad.addColorStop(0,'rgba(0,0,0,.55)'); grad.addColorStop(.6,'rgba(0,0,0,.3)'); grad.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0,0,64,64);
    const shadowTex = new T.CanvasTexture(blob);
    this.shadows = new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,color:0x1f3a1a}),96);
    this.shadows.renderOrder = 2;
    this.shadows.frustumCulled = false;
    this.world.add(this.shadows);
    const barBack = new T.MeshBasicMaterial({color:0x2a1a12,depthTest:false,transparent:true,opacity:.85});
    const barFill = new T.MeshBasicMaterial({color:0xffffff,depthTest:false,transparent:true});
    this.barsBack = new T.InstancedMesh(new T.PlaneGeometry(1,1),barBack,80);
    this.barsFill = new T.InstancedMesh(new T.PlaneGeometry(1,1).translate(.5,0,0),barFill,80);
    this.barsFill.setColorAt(0,new T.Color());
    for (const bars of [this.barsBack,this.barsFill]) { bars.frustumCulled = false; this.world.add(bars); }
    this.barsBack.renderOrder = 20; this.barsFill.renderOrder = 21;
  }

  addFigure(kind,x,z,y=.05) {
    const chibi = createChibi(kind,figureHeights[kind]);
    const placement = new T.Group();
    placement.position.set(x,y,z);
    placement.rotation.y = orientations[kind] ?? 0;
    placement.add(chibi.root);
    this.world.add(placement);
    const figure = {placement, chibi, kind, state:null, stateAt:0, actionUntil:0, seenDead:false};
    this.setAction(figure, orientations[kind] === undefined ? 'walk':'idle', 0);
    return figure;
  }

  setAction(figure, state, time) {
    if (figure.state === state) return;
    figure.state = state;
    figure.stateAt = this.clock;
    const hold = {attack:.42, skill:.75, roar:.95, cheer:1.2, hurt:.2}[state];
    figure.actionUntil = hold ? time+hold : Infinity;
  }

  addTower(t) {
    const [x,z] = pads[t.pad];
    const placement = new T.Group();
    placement.position.set(x,.12,z);
    this.world.add(placement);
    const base = this.place('base',.26,0,0,0,0,placement);
    base.placement.scale.x *= 2.5;
    base.placement.scale.z *= 2.5;
    const turret = new T.Group();
    turret.position.y = .26;
    placement.add(turret);
    const visual = {placement,turret,lastShot:-10,tower:t,level:t.level};
    if (t.type === 'arrow') {
      this.place('loft',.5,0,0,0,0,turret);
      this.place('roof',.68,0,0,.48,0,turret);
      this.place('banner',.42,0,.26,.4,0,turret);
    } else if (t.type === 'ice') {
      const drum = this.place('drum',.78,0,0,0,Math.PI/2,turret);
      visual.mixer = new T.AnimationMixer(drum.object);
      visual.action = visual.mixer.clipAction(this.models.drum.animations[0]);
      visual.action.setLoop(T.LoopOnce,1);
      visual.action.clampWhenFinished = true;
      visual.action.timeScale = 1.8;
    } else {
      const key = t.type === 'fire' ? 'catapult':'ballista';
      const gear = this.place(key,.7,0,0,0,0,turret);
      visual.moving = gear.object.getObjectByName(t.type==='fire' ? 'catapult':'arrow');
      visual.rest = visual.moving.position.clone();
    }
    this.fx.build(x,z);
    return visual;
  }

  disposeFigure(figure) {
    this.world.remove(figure.placement);
  }

  project(x,y,z) {
    const p = this.anchor.set(x,y,z).project(this.camera);
    return [50+p.x*50, 50-p.y*50];
  }

  consumeEvents(game) {
    if (!game.fx?.length) return;
    for (const e of game.fx.splice(0)) {
      if (e.t === 'hit') {
        const h = figureHeights[e.kind] || 1.2;
        const [sx,sy] = this.project(e.x,h+.35,e.z);
        const value = Math.round(e.amount);
        if (e.src === 'skill') { this.screen.number(sx,sy,value,'crit'); this.fx.slashHit(e.x,e.z); }
        else if (e.src === 'hero') this.screen.number(sx,sy,value,'hero');
        else this.screen.number(sx,sy,value,'small');
        if (e.kill) {
          const [kx,ky] = this.project(e.x,h+.8,e.z);
          this.screen.number(kx,ky,'+'+(e.boss?180:12),'gold');
          this.fx.poof(e.x,e.z,e.boss);
        }
      } else if (e.t === 'skill') {
        this.fx.dragonSlash(e.x,e.z,e.radius);
        this.setAction(this.heroes.guan,'skill',game.time);
        this.setAction(this.heroes.liu,'cheer',game.time);
        this.screen.flash('jade');
        this.screen.cutIn('青龍斬','关羽 · 武圣','jade');
        this.punch = .9;
      } else if (e.t === 'roar') {
        const zp = this.heroes.zhang.placement.position;
        this.fx.roar(zp.x,zp.z,e.radius);
        this.setAction(this.heroes.zhang,'roar',game.time);
        this.screen.cutIn('燕人怒吼','张飞 · 万人敌','ember');
        this.screen.flash('ember');
      } else if (e.t === 'leak') {
        this.fx.gateHit(e.x,e.z,e.boss);
        this.screen.flash('crimson');
      } else if (e.t === 'wave') {
        this.screen.cutIn('第 '+e.wave+' 波',e.boss?'敌将来袭！':'黄巾军来袭','gold');
      } else if (e.t === 'clear') {
        this.setAction(this.heroes.liu,'cheer',game.time);
        this.setAction(this.heroes.zhang,'cheer',game.time);
      } else if (e.t === 'victory') {
        this.screen.cutIn('大获全胜',e.stars,'gold');
        for (const hero of Object.values(this.heroes)) this.setAction(hero,'cheer',game.time);
        for (let i=0;i<5;i++) this.fx.sparks(-4+i*2,1.5,(i%2)*2-1,[0xffd84a,0xff8fb1,0x8dffc4,0x9fd0ff,0xffffff][i],24,3.5,{size:.3,life:1.1,grav:2.5,up:2});
      } else if (e.t === 'defeat') {
        this.screen.cutIn('城寨失守','再整旗鼓','crimson');
      } else if (e.t === 'upgrade') {
        const [x,z] = pads[e.pad];
        this.fx.upgrade(x,z);
      }
    }
  }

  adaptQuality(now) {
    if (this.lastFrame) {
      this.frameTimes.push(now-this.lastFrame);
      if (this.frameTimes.length > 90) this.frameTimes.shift();
    }
    this.lastFrame = now;
    if (this.tier !== 'high' || this.frameTimes.length < 90 || document.hidden) return;
    const avg = this.frameTimes.reduce((a,b)=>a+b,0)/this.frameTimes.length;
    if (avg > 30 && avg < 200) {
      this.tier = 'low';
      this.fx.setQuality('low');
      this.sized = false;
    }
  }

  render(game, dt) {
    const {canvas,camera,renderer} = this;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const now = performance.now();
    this.adaptQuality(now);
    this.clock += dt;
    const deviceRatio = window.devicePixelRatio||1;
    const cap = this.tier === 'low' ? 1.25 : this.coarse ? 1.75 : 2;
    const dpr = this.mode==='WebGL 2' ? Math.min(deviceRatio,cap) : Math.min(1,700/width);
    if (!this.sized || canvas.width!==Math.floor(width*dpr) || canvas.height!==Math.floor(height*dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width,height,false);
      this.sized = true;
    }
    this.consumeEvents(game);
    this.fx.update(dt,renderer,camera);
    this.fx.ambient(dt,7,this.tier==='high');
    if (this.waterMaterial?.uniforms) this.waterMaterial.uniforms.uTime.value = this.clock;
    if (this.clouds) this.clouds.rotation.y = this.clock*.01;

    camera.aspect = width/height;
    this.punch = Math.max(0,(this.punch||0)-dt*2.2);
    const portrait = camera.aspect < 1;
    const distance = Math.max(portrait ? 12.6 : 12.4,(portrait ? 14.4 : 15.8)/camera.aspect)*this.zoom*(1-this.punch*this.punch*.06);
    camera.position.set(Math.sin(this.angle)*distance,distance*(portrait ? 1.12 : .86),Math.cos(this.angle)*distance).add(this.fx.shakeOffset);
    camera.lookAt(.1+this.fx.shakeOffset.x*.5,.21,(portrait ? 1.35 : 0)+this.fx.shakeOffset.z*.5);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    for (const mixer of this.staticMixers) mixer.update(dt);
    let shadowCount = 0;
    const pushShadow = (x,z,size) => {
      if (shadowCount >= this.shadows.count) return;
      this.tmp.m.compose(this.tmp.p.set(x,.06,z),this.tmp.q.identity(),this.tmp.s.set(size,1,size));
      this.shadows.setMatrixAt(shadowCount++,this.tmp.m);
    };

    const roarActive = game.roarUntil>game.time;
    for (const hero of Object.values(this.heroes)) {
      const label = document.getElementById('unit-'+hero.kind);
      const [lx,ly] = this.project(hero.placement.position.x,figureHeights[hero.kind]+.62,hero.placement.position.z);
      label.style.left = lx+'%';
      label.style.top = ly+'%';
      const busy = game.time < hero.actionUntil;
      const shouldAttack = hero.kind==='guan' && !busy && game.time-game.heroStrike<.17;
      if (shouldAttack) {
        const target = game.heroTarget;
        if (target) hero.placement.rotation.y = Math.atan2(hero.placement.position.x-target[0],hero.placement.position.z-target[1]);
        this.setAction(hero,'attack',game.time);
      } else if (hero.kind==='zhang' && roarActive && !busy && hero.state!=='roar') {
        this.setAction(hero,'roar',game.time);
      } else if (game.time>=hero.actionUntil) this.setAction(hero,'idle',game.time);
      poseChibi(hero.chibi,hero.state,this.clock-hero.stateAt,this.clock);
      pushShadow(hero.placement.position.x,hero.placement.position.z,shadowSize[hero.kind]*2);
    }
    this.auras.forEach((ring,i)=>{
      ring.rotation.z = this.clock*(i%2?-.6:.6);
      ring.material.opacity = .35+.2*Math.sin(this.clock*2.4+i);
    });

    const currentTowers = new Set(game.towers);
    for (const [id,visual] of this.towers) if (!currentTowers.has(visual.tower)) {
      visual.mixer?.stopAllAction();
      this.world.remove(visual.placement);
      this.towers.delete(id);
    }
    for (const tower of game.towers) {
      if (!this.towers.has(tower.pad)) this.towers.set(tower.pad,this.addTower(tower));
      const visual = this.towers.get(tower.pad);
      const [x,z] = pads[tower.pad];
      if (tower.target && tower.type !== 'arrow' && tower.type !== 'ice') {
        visual.turret.rotation.y = lerpAngle(visual.turret.rotation.y, Math.atan2(tower.target[1]-z,x-tower.target[0])+Math.PI, Math.min(1,dt*15));
      }
      const elapsed = game.time-tower.lastFire;
      if (visual.moving) {
        if (tower.type==='fire') {
          visual.moving.rotation.z = elapsed<.44 ? -1.18*Math.sin(Math.PI*Math.min(1,elapsed/.44)) : 0;
        } else visual.moving.position.x = visual.rest.x + (elapsed<.32 ? .62*Math.sin(Math.PI*elapsed/.32):0);
      }
      if (visual.lastShot!==tower.lastFire && tower.lastFire>=0) {
        visual.lastShot = tower.lastFire;
        visual.action?.reset().play();
        this.fx.muzzle(tower.type,x,.9,z,towerRange[tower.type]);
      }
      if (visual.level !== tower.level) {
        visual.level = tower.level;
        this.fx.upgrade(x,z);
      }
      visual.mixer?.update(dt);
      const pop = Math.max(0,1-elapsed/.18);
      visual.turret.scale.set(1+(tower.level-1)*.1+pop*.06,1+(tower.level-1)*.1-pop*.05,1+(tower.level-1)*.1+pop*.06);
      pushShadow(x,z,1.7);
    }

    const unitIds = new Set([...game.enemies,...game.fallen].map(e=>e.id));
    for (const [id,figure] of this.units) if (!unitIds.has(id)) {
      this.disposeFigure(figure);
      this.units.delete(id);
    }
    let bars = 0;
    const right = this.tmp.right.set(1,0,0).applyQuaternion(camera.quaternion);
    for (const enemy of [...game.enemies,...game.fallen]) {
      const [x,z] = enemy.pos;
      if (!this.units.has(enemy.id)) this.units.set(enemy.id,this.addFigure(enemy.kind,x,z,.07));
      const figure = this.units.get(enemy.id);
      figure.placement.position.set(x,.07,z);
      figure.placement.rotation.y = lerpAngle(figure.placement.rotation.y,enemy.heading,Math.min(1,dt*20));
      const state = enemy.hp<=0 ? 'die' : game.time-enemy.hitAt<.20 ? 'hurt':enemy.leaked ? 'attack':'walk';
      this.setAction(figure,state,game.time);
      setFlash(figure.chibi, enemy.hp>0 && game.time-enemy.hitAt<.07);
      poseChibi(figure.chibi,figure.state,this.clock-figure.stateAt,this.clock);
      if (enemy.hp>0) pushShadow(x,z,shadowSize[enemy.kind]*2);
      if (enemy.hp>0 && bars < this.barsBack.count) {
        const health = Math.max(0,enemy.hp/enemy.max);
        const w = enemy.kind==='boss' ? 1.25 : .78;
        const y = figureHeights[enemy.kind]+.42;
        this.tmp.m.compose(this.tmp.p.set(x,y,z),camera.quaternion,this.tmp.s.set(w+.08,.16,1));
        this.barsBack.setMatrixAt(bars,this.tmp.m);
        this.tmp.p.set(x,y,z).addScaledVector(right,-w/2);
        this.tmp.m.compose(this.tmp.p,camera.quaternion,this.tmp.s.set(Math.max(.001,w*health),.1,1));
        this.barsFill.setMatrixAt(bars,this.tmp.m);
        this.barsFill.setColorAt(bars,this.tmp.c.setHSL(health*.3,.85,.52));
        bars++;
      }
    }
    this.barsBack.count = this.barsFill.count = bars;
    this.barsBack.instanceMatrix.needsUpdate = this.barsFill.instanceMatrix.needsUpdate = true;
    if (this.barsFill.instanceColor) this.barsFill.instanceColor.needsUpdate = true;
    this.barsBack.count = this.barsFill.count = Math.max(bars,0);
    this.shadows.count = shadowCount;
    this.shadows.instanceMatrix.needsUpdate = true;

    const shots = new Set(game.shots);
    for (const [shot,model] of this.particles) if (!shots.has(shot)) {
      this.world.remove(model);
      this.particles.delete(shot);
      if (game.time-shot.time >= shot.duration*.8) this.fx.impact(shot.type,shot.tx,shot.tz);
    }
    for (const shot of shots) {
      if (!this.particles.has(shot)) {
        const mesh = this.makeShot(shot.type);
        this.particles.set(shot,mesh);
        this.world.add(mesh);
      }
      const model = this.particles.get(shot);
      const p = Math.min(1,(game.time-shot.time)/shot.duration);
      const arc = {fire:1.9,ice:.04,lightning:.05,hero:.42,arrow:.5}[shot.type] ?? .36;
      const y0 = {fire:1.2,ice:.28,lightning:1.45,hero:.95,arrow:1.05}[shot.type] ?? 1;
      const y1 = {fire:.72,ice:.18,lightning:1.2,hero:.58,arrow:.5}[shot.type] ?? .6;
      const at = q => this.tmp.p.set(T.MathUtils.lerp(shot.x,shot.tx,q),T.MathUtils.lerp(y0,y1,q)+Math.sin(q*Math.PI)*arc,T.MathUtils.lerp(shot.z,shot.tz,q));
      const next = at(Math.min(1,p+.05)).clone();
      model.position.copy(at(p));
      if (shot.type==='fire') model.rotation.set(this.clock*6, this.clock*4, 0);
      else if (shot.type==='ice') {
        const pulse = 1+.08*Math.sin(this.clock*16);
        model.rotation.set(-Math.PI/2, 0, 0);
        model.scale.setScalar(pulse);
      } else if (shot.type==='hero') {
        model.rotation.set(0, Math.atan2(next.x-model.position.x, next.z-model.position.z), 0);
        if (model.userData.spin) model.userData.spin.rotation.y = this.clock*14;
      } else model.lookAt(next);
      if (dt>0) {
        this.fx.trail(shot.type,model.position.x,model.position.y,model.position.z);
        if (shot.type!=='arrow') this.fx.trail(shot.type,model.position.x,model.position.y,model.position.z);
      }
    }

    const chosen = game.towers?.find(t=>t.pad===game.selectedPad);
    const showRange = game.selectedPad>=0 && !game.ended;
    this.towerRange.visible = showRange;
    if (showRange) {
      const type = chosen?.type || game.selected || 'arrow';
      const [x,z] = pads[game.selectedPad];
      this.towerRange.position.x = x;
      this.towerRange.position.z = z;
      this.towerRange.scale.setScalar(towerRange[type] || 2.7);
    }
    const skillReady = game.skillCooldown<=0 && !game.ended && !game.paused;
    this.skillRange.visible = skillReady;
    if (skillReady) {
      this.skillRange.position.x = heroSpots.guan[0];
      this.skillRange.position.z = heroSpots.guan[1];
      this.skillRange.scale.setScalar(4.5);
    }
    const marked = game.focusUntil>game.time && game.enemies?.find(e=>e.id===game.focusId && e.hp>0 && !e.leaked);
    this.focusRing.visible = !!marked;
    if (marked) {
      this.focusRing.position.x = marked.pos[0];
      this.focusRing.position.z = marked.pos[1];
    }
    pads.forEach(([x,z],i) => {
      const [px,py] = this.project(x,.15,z);
      const button = this.buttons[i];
      button.style.left = px+'%';
      button.style.top = py+'%';
      button.style.zIndex = Math.round(py);
    });
    renderer.render(this.scene,camera);
  }

  diagnostics() {
    return {
      models:Object.keys(this.models),
      chibi:chibiKinds,
      animations:Object.fromEntries(Object.entries(this.models).filter(([,v])=>v.animations.length).map(([key,v])=>[key,v.animations.map(clip=>clip.name)])),
      units:[...this.units.values()].map(v=>({clip:v.state,t:this.clock-v.stateAt,kind:v.kind})),
      heroes:Object.values(this.heroes).map(v=>v.state),
      gear:[...this.towers.values()].map(v=>({arm:v.moving?.rotation.z,bolt:v.moving?.position.x,drum:v.action?.time})),
      mode:this.mode, draws:this.renderer.info.render.calls, triangles:this.renderer.info.render.triangles,
      particles:this.fx.particleCount, quality:this.tier,
      angle:this.angle, canvas:[this.canvas.width,this.canvas.height]
    };
  }
}
