import * as T from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { SoftwareRenderer } from './software-renderer.js';
import { createChibi, poseChibi, setFlash, chibiKinds, setHeroSprites, faceHeroSprite } from './chibi.js';
import { Effects, ScreenFx } from './effects.js';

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
const slotPosts = [heroSpots.liu, heroSpots.guan, heroSpots.zhang];
const slotFacing = [orientations.liu, orientations.guan, orientations.zhang];
const figureHeights = {liu:1.7, guan:1.82, zhang:1.75, sunjian:1.78, zhaoyun:1.8, huangzhong:1.76, xingbao:1.62, zhuge:1.74, normal:2.28, fast:2.62, armor:2.4, boss:2.95, elite:2.5};
const shadowSize = {liu:.62, guan:.66, zhang:.64, sunjian:.66, zhaoyun:.64, huangzhong:.64, xingbao:.92, zhuge:.62, normal:.7, fast:1.05, armor:.78, boss:1.12, elite:.82};
const heroKinds = ['liu','guan','zhang','sunjian','zhaoyun','huangzhong','xingbao','zhuge'];
const chapterPrefix = ['hj','td','qx','hz','yl','bf'];
const enemyRoles = ['normal','fast','armor','elite','boss'];
function lookRole(kind) { return kind.includes('-') ? kind.split('-')[1] : kind; }
function lookHeight(kind) {
  const role = lookRole(kind);
  const prefix = kind.includes('-') ? kind.split('-')[0] : '';
  if (role === 'boss') return 2.95;
  if (role === 'elite') return prefix === 'td' || prefix === 'hz' ? 2.72 : 2.5;
  if (role === 'fast') return prefix === 'td' || prefix === 'hz' ? 2.72 : 2.32;
  if (role === 'armor') return 2.42;
  if (role === 'normal') return 2.28;
  return figureHeights[kind] || 2.28;
}
function lookShadow(kind) {
  const role = lookRole(kind);
  const prefix = kind.includes('-') ? kind.split('-')[0] : '';
  if (role === 'boss') return 1.12;
  if (role === 'fast' || role === 'elite' && (prefix === 'td' || prefix === 'hz')) return 1.05;
  if (role === 'armor' || role === 'elite') return .82;
  return shadowSize[role] || .7;
}
function enemyLook(enemy, chapter) {
  const prefix = chapterPrefix[Math.max(0, Math.min(5, chapter|0))];
  return prefix + '-' + (enemy.elite ? 'elite' : enemy.kind);
}
const heroAura = {liu:0x6fb4ff, guan:0x4dffa0, zhang:0xffa64d, sunjian:0xff6a55, zhaoyun:0xdfe8ff, huangzhong:0xffc45a, xingbao:0x7dff9a, zhuge:0xfff1c2};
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
// One mood per chapter. Stages in a chapter share it. Colors stay light enough that the road center reads.
const chapterMoods = [
  {sky:['#5fb8ec','#c6e8a4','#f3f4c2','#fff1b0'], fog:0xe7f3c4, clear:0xcfe6a4, hemi:[0xfff6d0,0x6f8f38], sun:0xffe8a8,
    lush:0xc6c44a, deep:0x8a9a32, worn:0xddd06a, soil:[0xa8aa3c,0xb07a4a,0x8a5a36,0x6c4a34],
    road:[0xb5834f,0xecd39b], stone:[0xd8d2c4,0xbdb5a6], grass:[.16,.55,.46],
    flowers:[0xffd84a,0xf0c020,0xfff1a0,0xe6b018,0xffe56a], petal:[0xffe08a,0xfff6c4],
    peach:0xfff0c4, peachGlow:0x000000, pine:0xe4f0a8, rocks:0xffffff, wall:0xffffff, banner:0xffffff,
    water:[0x54bddb,0x9ee6f5], lily:0x7aaa3a, mountain:0xd5e2a8, cloud:0xfff8e4, cloudGlow:0x8a9aa8, lantern:0xffffff, lanternGlow:0x3a0d08},
  {sky:['#8ea4b4','#c8bba6','#e6d6bc','#f0e2cc'], fog:0xe4d6c2, clear:0xd2c4b0, hemi:[0xf3e6d0,0x7a6844], sun:0xffd7b0,
    lush:0xb4a278, deep:0x8a7350, worn:0xcbb892, soil:[0x9a8458,0xb09668,0x6e5840,0x4a3c30],
    road:[0x8d7348,0xe4d2a4], stone:[0xc8c0b0,0xa8a090], grass:[.12,.28,.42],
    flowers:[0xd8c8a0,0xc8b890,0xe0d4b8,0xb8a888,0xddd0b4], petal:[0xe4d4b4,0xf0e6d0],
    peach:0xd2c2a4, peachGlow:0x000000, pine:0xc8c0a4, rocks:0xc8c0b0, wall:0xc8c4bc, banner:0xa82828,
    water:[0x6a8a90,0xa8c4c4], lily:0x6a8a58, mountain:0xc8c4b8, cloud:0xe6e0d6, cloudGlow:0x8a8478, lantern:0xe8d8c0, lanternGlow:0x2a1a10},
  {sky:['#5c6a98','#c48a78','#f0a878','#ffd0a4'], fog:0xf0c8a8, clear:0xe8b898, hemi:[0xffd8c0,0x5a7040], sun:0xffc090,
    lush:0x8aaa58, deep:0x5e7840, worn:0xc4a06a, soil:[0x6e8a40,0xa07848,0x6a4830,0x4a3428],
    road:[0x8a6840,0xe6c898], stone:[0xd0c0a4,0xb09878], grass:[.2,.4,.4],
    flowers:[0xe09060,0xd8b070,0xc07050,0xf0c080,0xb88858], petal:[0xffc090,0xffe0c0],
    peach:0xe0b898, peachGlow:0x000000, pine:0xa8b070, rocks:0xd0c0a8, wall:0xf0e6d8, banner:0xc45028,
    water:[0x3a7890,0x88c0c8], lily:0x5a9048, mountain:0xc8b0a0, cloud:0xf0d0c0, cloudGlow:0x8a6870, lantern:0xffe0c0, lanternGlow:0x6a2808},
  {sky:['#7aa4c4','#b7c8d2','#d5e0e4','#e7eeea'], fog:0xd0dce0, clear:0xc5d4dc, hemi:[0xe4eef4,0x5a6858], sun:0xd8e4ee,
    lush:0x8aa088, deep:0x5e7064, worn:0xb4b8ae, soil:[0x6a7a70,0x8a8070,0x5a5048,0x3e3834],
    road:[0x7e8680,0xd5dbd4], stone:[0xc8cec8,0xa8b0aa], grass:[.28,.18,.4],
    flowers:[0xd0d8dc,0xb8c8c0,0xe8eee8,0xa8b8c0,0xc8d0c8], petal:[0xe8eef0,0xf4f7f6],
    peach:0xc5d0c8, peachGlow:0x000000, pine:0x9eb4a8, rocks:0xb0b8b4, wall:0xd8ddd8, banner:0x6a7880,
    water:[0x4a88a0,0xb8d8e0], lily:0x6a9870, mountain:0xb0bcc4, cloud:0xf4f7f8, cloudGlow:0x8a98a4, lantern:0xd8e0e4, lanternGlow:0x1a2428},
  {sky:['#6a2818','#d05028','#f08838','#ffc070'], fog:0xf0a060, clear:0xe88840, hemi:[0xffc090,0x5a4028], sun:0xffa060,
    lush:0x8a6840, deep:0x5a4030, worn:0xa07848, soil:[0x6a5030,0x8a5830,0x5a3828,0x3a2820],
    road:[0x6a4030,0xd2b48a], stone:[0xc8a888,0xa08060], grass:[.08,.45,.32],
    flowers:[0xff6a28,0xffb040,0xe04820,0xffd080,0xc04020], petal:[0xff6a22,0xffd080],
    peach:0x4a3028, peachGlow:0x3a1408, pine:0x5a4030, rocks:0x8a7060, wall:0xd8c0b0, banner:0xff6a28,
    water:[0x8a5040,0xe09060], lily:0x6a8040, mountain:0xc09080, cloud:0xf0c0a0, cloudGlow:0x8a5040, lantern:0xffb070, lanternGlow:0xa03010},
  {sky:['#9ec6e4','#d5e6f0','#eef3f4','#f7f6f2'], fog:0xe7eef2, clear:0xd5e2ea, hemi:[0xf4f8fc,0x8a9898], sun:0xe4eef8,
    lush:0xdfe6e4, deep:0xc5d0cc, worn:0xe7e2d4, soil:[0xc5cec8,0xb0a898,0x8a847c,0x5a564e],
    road:[0xaeb6bc,0xf7f5f2], stone:[0xf0f2f2,0xd0d6d8], grass:[.2,.06,.78],
    flowers:[0xf7f8f8,0xe4e8ea,0xffffff,0xd5dce0,0xf0f2f0], petal:[0xffffff,0xe4f0f8],
    peach:0xf4f7f8, peachGlow:0x000000, pine:0xd5e0e2, rocks:0xeef2f2, wall:0xe8ecee, banner:0xd5dde2,
    water:[0x8ec4d8,0xe4f4f8], lily:0xd8e4d8, mountain:0xd5dee4, cloud:0xffffff, cloudGlow:0xa8b4bc, lantern:0xe8eef2, lanternGlow:0x243038}
];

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


function spriteUrl(kind, view) {
  const root = (globalThis.__MG_SPRITE_ROOTS && globalThis.__MG_SPRITE_ROOTS[kind]) || globalThis.__MG_SPRITE_ROOT || './sprites/';
  return root + kind + '-' + view + '.png';
}
function spriteAvailable(kind) {
  if (!globalThis.__MG_SPRITE_ROOTS) return true;
  return !!globalThis.__MG_SPRITE_ROOTS[kind];
}

export class Battlefield {
  constructor(canvas, buttons, heroPads=[]) {
    this.canvas = canvas;
    this.buttons = buttons;
    this.heroPads = heroPads;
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
    this.hemi = new T.HemisphereLight(0xfff6e0,0x5f8f4c,1.55);
    this.scene.add(this.hemi);
    this.sun = new T.DirectionalLight(0xffe4b5,2.5);
    this.sun.position.set(-6,12,7);
    this.scene.add(this.sun);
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
      iron:basic(0x889cff), nick:basic(0xf4fbff),
      drumIn:wave(0xf7fdff,.95), drumMid:wave(0x7ef0ff,.78), drumOut:wave(0x2ec4de,.55),
      blade:basic(0x12a356), bladeEdge:basic(0xf3fff8),
      trail:new T.MeshBasicMaterial({color:0xfff1b0,transparent:true,opacity:.75,depthWrite:false}),
      dust:new T.MeshBasicMaterial({color:0xff7a22,transparent:true,opacity:.68,depthWrite:false}),
      streak:new T.MeshBasicMaterial({color:0x9eb8ff,transparent:true,opacity:.88,depthWrite:false}),
      ribbon:new T.MeshBasicMaterial({color:0x5dffb0,transparent:true,opacity:.75,depthWrite:false}),
      bowWood:new T.MeshLambertMaterial({color:0x6b3e22}),
      bowGold:basic(0xf7ca59),
      coil:basic(0x8c9eff),
      tierRing:wave(0xffd966,.82)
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

  makeShot(type, level = 1) {
    const group = new T.Group();
    const add = (geo, mat, x, y, z) => {
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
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
      add(this.shotGeo.spark, this.shotMat.rockHot, .16, .2, .12).scale.setScalar(1.8);
      add(this.shotGeo.spark, this.shotMat.bowGold, -.12, .14, -.14).scale.setScalar(1.2);
      puff(this.shotMat.dust, .62, 2.8);
      puff(this.shotMat.dust, 1.1, 1.8);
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
        const z = x === 0 ? -.06 : .1;
        add(this.shotGeo.quarrel, this.shotMat.iron, x, 0, z);
        add(this.shotGeo.quarrelTip, this.shotMat.nick, x, 0, z-.46);
      }
      puff(this.shotMat.streak, .52, 1.7);
      puff(this.shotMat.coil, .95, 1.0);
    } else {
      const offsets = level >= 3 ? [-.22, 0, .22] : level === 2 ? [-.14, .14] : [0];
      for (const ox of offsets) {
        const oz = ox === 0 ? 0 : .12;
        add(this.shotGeo.shaft, this.shotMat.shaft, ox, 0, oz);
        add(this.shotGeo.head, this.shotMat.head, ox, 0, oz-.7);
        add(this.shotGeo.fletch, this.shotMat.fletch, ox, 0, oz+.66);
      }
      puff(this.shotMat.trail, .95, 1.6);
      puff(this.shotMat.fletch, 1.15, .75);
    }
    return group;
  }

  skyTexture() {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    this.skyCanvas = c;
    this.skyCtx = c.getContext('2d');
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    this.skyTex = tex;
    this.paintSky(chapterMoods[0].sky);
    return tex;
  }

  paintSky(stops) {
    const g = this.skyCtx;
    const grad = g.createLinearGradient(0,0,0,256);
    stops.forEach((stop,i)=>grad.addColorStop(i/(stops.length-1), stop));
    g.fillStyle = grad;
    g.fillRect(0,0,4,256);
    if (this.skyTex) this.skyTex.needsUpdate = true;
  }

  async load(onProgress) {
    const manager = new T.LoadingManager();
    if (window.__embeddedModels) {
      manager.setURLModifier(url=>window.__embeddedModels[url.replace(/^\.\//,'')]||url);
    }
    const loader = new GLTFLoader(manager);
    let loaded = 0;
    const assetRoot = (globalThis.__MG_ASSET_ROOT || './assets/');
    const entries = await Promise.all(Object.entries(assetFiles).map(async ([key,name]) => {
      const asset = await loader.loadAsync(assetRoot+name+'.glb');
      onProgress(++loaded,Object.keys(assetFiles).length);
      return [key,asset];
    }));
    this.models = Object.fromEntries(entries);
    const texLoader = new T.TextureLoader();
    const maps = {};
    this.spriteMaps = maps;
    this.texLoader = texLoader;
    const spriteKinds = [...heroKinds];
    const wanted = spriteKinds.filter(kind => spriteAvailable(kind));
    await Promise.all(wanted.flatMap(kind => ['front','side','back'].map(async view => {
      const tex = await texLoader.loadAsync(spriteUrl(kind, view));
      tex.colorSpace = T.SRGBColorSpace;
      (maps[kind] ||= {})[view] = tex;
    })));
    setHeroSprites(maps);
    this.buildMap();
    this.buildOverlays();
    this.heroes = Object.fromEntries(heroKinds.map(kind => {
      const spot = heroSpots[kind] || heroSpots.liu;
      const figure = this.addFigure(kind, spot[0], spot[1], .07);
      figure.placement.visible = kind==='liu';
      return [kind, figure];
    }));
    this.lineupKey = '';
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
    const geo = new T.PlaneGeometry(17,14,68,56).rotateX(-Math.PI/2);
    const pos = geo.attributes.position, colours = new Float32Array(pos.count*3);
    const lush = new T.Color(0x86d45e), deep = new T.Color(0x5daa45), worn = new T.Color(0xb3c967), c = new T.Color();
    this.groundN = new Float32Array(pos.count);
    this.groundRoad = new Float32Array(pos.count);
    this.groundJitter = new Float32Array(pos.count);
    for (let i=0;i<pos.count;i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const d = segmentDistance(x,z), pd = padDistance(x,z), wd = Math.hypot(x-pond.x,z-pond.z);
      const n = Math.sin(x*.9+1.3)*Math.cos(z*.7)*.5+.5*Math.sin(x*.35-z*.5);
      const edge = Math.min(8.5-Math.abs(x),7-Math.abs(z));
      const lift = Math.min(1,Math.max(0,(d-1.05)/1.1)) * Math.min(1,Math.max(0,(pd-.85)/.8)) * Math.min(1,Math.max(0,(wd-pond.r-.3)/.8)) * Math.min(1,edge/.6);
      pos.setY(i,Math.max(0,n)*.16*lift);
      this.groundN[i] = n;
      this.groundJitter[i] = (rnd()-.5)*.035;
      this.groundRoad[i] = d < 1.15 ? (1.15-d)/1.15*.7 : 0;
      c.copy(deep).lerp(lush,.5+.5*n).offsetHSL(0,0,this.groundJitter[i]);
      if (this.groundRoad[i] > 0) c.lerp(worn,this.groundRoad[i]);
      colours.set([c.r,c.g,c.b],i*3);
    }
    geo.setAttribute('color',new T.BufferAttribute(colours,3));
    geo.computeVertexNormals();
    this.terrain = new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
    this.world.add(this.terrain);
    const layers = [[17.1,.1,14.1,-.055,0x5aa043],[17,.42,14,-.31,0xb07a4a],[16.7,.16,13.7,-.6,0x8a5a36],[16.2,.22,13.2,-.78,0x6c4a34]];
    this.soil = [];
    for (const [w,h,d,y,col] of layers) {
      const slab = new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:col}));
      slab.position.y = y;
      this.soil.push(slab.material);
      this.world.add(slab);
    }
  }

  buildRoad() {
    this.roadMats = [];
    for (const [width,y,color] of [[1.16,.012,0xb5834f],[.94,.024,0xecd39b]]) {
      const road = new T.MeshLambertMaterial({color});
      this.roadMats.push(road);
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
    this.stoneRnd = [];
    const rnd = seeded(11);
    for (let i=0;i<path.length-1;i++) {
      const [ax,az] = path[i], [bx,bz] = path[i+1];
      const len = Math.hypot(bx-ax,bz-az), nx = -(bz-az)/len, nz = (bx-ax)/len;
      for (let t=.3;t<len-.3;t+=.42) for (const s of [-1,1]) {
        const x = ax+(bx-ax)*t/len+nx*s*.62, z = az+(bz-az)*t/len+nz*s*.62;
        if (segmentDistance(x,z) < .5) continue;
        const tint = rnd();
        stones.push([x,z,.06+rnd()*.05,tint]);
        this.stoneRnd.push(tint);
      }
    }
    this.stoneMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({color:0xffffff}),stones.length);
    stones.forEach(([x,z,s,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,.02,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,r*6),this.tmp.s.set(s*1.3,s*.6,s));
      this.stoneMesh.setMatrixAt(i,this.tmp.m);
      this.stoneMesh.setColorAt(i,this.tmp.c.set(r<.5?0xd8d2c4:0xbdb5a6));
    });
    this.world.add(this.stoneMesh);
  }

  buildWater() {
    if (this.mode !== 'WebGL 2') {
      this.flatWater = new T.MeshLambertMaterial({color:0x5ec4dc});
      const water = new T.Mesh(new T.CircleGeometry(pond.r,24),this.flatWater);
      water.rotation.x = -Math.PI/2;
      water.position.set(pond.x,.03,pond.z);
      this.world.add(water);
    } else {
      this.waterMaterial = new T.ShaderMaterial({
        uniforms:{uTime:{value:0}, uDeep:{value:new T.Color(0x54bddb)}, uLite:{value:new T.Color(0x9ee6f5)}},
        vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader:`uniform float uTime; uniform vec3 uDeep; uniform vec3 uLite; varying vec2 vUv;
        void main(){ vec2 c=vUv*2.0-1.0; float r=length(c);
          float w=sin(r*22.0-uTime*2.2)*0.5+0.5; float w2=sin((c.x+c.y)*14.0+uTime*1.3)*0.5+0.5;
          vec3 col=mix(uDeep,uLite,w*0.35+w2*0.25);
          col=mix(col,vec3(1.0),smoothstep(0.86,0.97,r)*0.7);
          gl_FragColor=vec4(col,1.0); }`
      });
      const water = new T.Mesh(new T.CircleGeometry(pond.r,40),this.waterMaterial);
      water.rotation.x = -Math.PI/2;
      water.position.set(pond.x,.03,pond.z);
      this.world.add(water);
    }
    this.pondRim = new T.MeshLambertMaterial({color:0xcfc6b3});
    const rim = new T.Mesh(new T.TorusGeometry(pond.r+.04,.09,5,40),this.pondRim);
    rim.rotation.x = -Math.PI/2;
    rim.scale.z = .5;
    rim.position.set(pond.x,.04,pond.z);
    this.world.add(rim);
    this.lilies = new T.InstancedMesh(new T.CircleGeometry(.14,10).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x4fa34a}),5);
    [[-.6,.3],[.5,-.5],[.2,.7],[-.3,-.7],[.8,.2]].forEach(([dx,dz],i)=>{
      this.tmp.m.makeTranslation(pond.x+dx,.045,pond.z+dz);
      this.lilies.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(this.lilies);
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
    this.grass = new T.InstancedMesh(blade,new T.MeshLambertMaterial({color:0xffffff}),tufts.length);
    this.grassRnd = tufts.map(t=>t[3]);
    tufts.forEach(([x,z,s,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,r*6.3),this.tmp.s.setScalar(s));
      this.grass.setMatrixAt(i,this.tmp.m);
      this.grass.setColorAt(i,this.tmp.c.setHSL(.27+r*.05,.5,.42+r*.1));
    });
    this.world.add(this.grass);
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
    this.flowers = new T.InstancedMesh(bloom,new T.MeshLambertMaterial({vertexColors:true}),flowerSpots.length);
    this.flowerRnd = flowerSpots.map(t=>t[2]);
    flowerSpots.forEach(([x,z,r],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.identity(),this.tmp.s.setScalar(1.2+r*.6));
      this.flowers.setMatrixAt(i,this.tmp.m);
      this.flowers.setColorAt(i,this.tmp.c.set(palette[Math.floor(r*palette.length)]));
    });
    this.world.add(this.flowers);

    const peach = mergeGeometries([
      coloured(new T.CylinderGeometry(.07,.11,.7,6).translate(0,.35,0),0x7a4a2c),
      coloured(new T.CylinderGeometry(.04,.05,.35,5).rotateZ(.8).translate(.15,.6,0),0x7a4a2c),
      coloured(new T.IcosahedronGeometry(.42,1).translate(0,.95,0),0xffa6c4),
      coloured(new T.IcosahedronGeometry(.32,1).translate(.3,.85,.12),0xffc4d6),
      coloured(new T.IcosahedronGeometry(.3,1).translate(-.28,.88,-.1),0xff93b6),
      coloured(new T.IcosahedronGeometry(.26,1).translate(.05,1.22,.05),0xffd6e3)
    ]);
    const peachSpots = [[-5.6,5.9,1.15],[-7.2,-4.6,1],[1.2,5.65,1.1],[3.6,-5.8,1.05],[-3.4,-5.95,.95],[7.3,4.85,1.1],[-7.4,.6,.9]];
    this.peaches = new T.InstancedMesh(peach,new T.MeshLambertMaterial({vertexColors:true}),peachSpots.length);
    peachSpots.forEach(([x,z,s],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,i*1.7),this.tmp.s.setScalar(s));
      this.peaches.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(this.peaches);
    this.peachSpots = peachSpots;

    const lantern = mergeGeometries([
      coloured(new T.CylinderGeometry(.03,.035,1.1,6).translate(0,.55,0),0x5a3a24),
      coloured(new T.BoxGeometry(.3,.03,.04).translate(.12,1.08,0),0x5a3a24),
      coloured(new T.SphereGeometry(.12,10,8).scale(1,1.2,1).translate(.24,.9,0),0xe5392f),
      coloured(new T.CylinderGeometry(.06,.06,.04,8).translate(.24,1.05,0),0xffc94a),
      coloured(new T.CylinderGeometry(.06,.06,.04,8).translate(.24,.75,0),0xffc94a)
    ]);
    const lanternSpots = [[5.3,-3.05,0],[5.3,-.95,0],[-6.4,-2.1,Math.PI],[-.9,3.95,Math.PI/2],[2.6,3.95,Math.PI/2]];
    this.lanterns = new T.InstancedMesh(lantern,new T.MeshLambertMaterial({vertexColors:true,emissive:0x3a0d08}),lanternSpots.length);
    lanternSpots.forEach(([x,z,yaw],i)=>{
      this.tmp.m.compose(this.tmp.p.set(x,0,z),this.tmp.q.setFromAxisAngle(T.Object3D.DEFAULT_UP,yaw),this.tmp.s.setScalar(1));
      this.lanterns.setMatrixAt(i,this.tmp.m);
    });
    this.world.add(this.lanterns);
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
    this.mountains = new T.Mesh(mergeGeometries(peaks),new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    this.world.add(this.mountains);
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
    this.walls = [gate];
    for (const z of [-4.31,-5.85,.3,1.83]) this.walls.push(this.place('wall',.86,6.4,z,0,-Math.PI/2));
    this.walls.push(this.place('wall',.86,7.68,-6.6));
    this.place('rack',.9,7.75,.06,0,-Math.PI/2);
    this.banners = [];
    for (const [x,z,yaw] of [[-6.6,-4.15,.1],[7.5,-3.2,-.2],[7.5,-.8,.25]]) this.banners.push(this.place('banner',1.42,x,z,0,yaw));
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
    this.pines = pines.map(([x,z],i) => this.place('tree',.62+(i%4)*.12,x,z,0,i*1.9));
    this.place('pavilion',1.75,pond.x+.1,pond.z+.6);
    this.place('crossbowman',.9,5.65,-2.9,0,-1.57);
    this.place('crossbowman',.9,5.65,-1.1,0,-1.57);
    this.rocks = [[-5.9,-5.4],[-7,2.6],[-3.7,4.65],[-.6,-3.75],[2.4,-5.8],[5.65,4.45],[7,3.5],[7.55,-5.6]].map(([x,z]) => this.place('rocks',.31,x,z,0,x));
    this.buildLandmarks();
    this.setChapter(0);
  }

  tintPlaced(list, hex) {
    const tint = new T.Color(hex), next = new T.Color();
    for (const item of list) item.placement.traverse(obj => {
      const mats = obj.material ? [].concat(obj.material) : [];
      for (const mat of mats) {
        if (!mat.color) continue;
        if (!mat.userData.baseColor) mat.userData.baseColor = mat.color.clone();
        mat.color.copy(next.copy(mat.userData.baseColor).multiply(tint));
      }
    });
  }

  buildLandmarks() {
    this.flames = [];
    const flame = (parent, x, y, z, s, hot) => {
      const mesh = new T.Mesh(
        hot ? new T.SphereGeometry(.14,7,6) : new T.ConeGeometry(.16,.5,7),
        new T.MeshLambertMaterial({color:hot?0xffe08a:0xff6a1a, emissive:hot?0xffb040:0xff4a10})
      );
      mesh.position.set(x,y,z);
      mesh.userData.s = s;
      mesh.scale.setScalar(s);
      parent.add(mesh);
      this.flames.push(mesh);
    };
    const standard = new T.Group();
    const pole = new T.Mesh(new T.CylinderGeometry(.055,.07,2.5,6), new T.MeshLambertMaterial({color:0x6a3a18}));
    pole.position.y = 1.25;
    const cloth = new T.Mesh(new T.PlaneGeometry(1.55,1.05), new T.MeshLambertMaterial({color:0xf2c31a, emissive:0x8a5a00, side:T.DoubleSide}));
    cloth.position.set(.85,1.85,0);
    const stripe = new T.Mesh(new T.PlaneGeometry(1.55,.18), new T.MeshLambertMaterial({color:0xa31818, side:T.DoubleSide}));
    stripe.position.set(.85,1.55,.02);
    const finial = new T.Mesh(new T.SphereGeometry(.11,8,6), new T.MeshLambertMaterial({color:0xffe56a, emissive:0x6a4a00}));
    finial.position.y = 2.55;
    standard.add(pole, cloth, stripe, finial);
    standard.position.set(-2.55,0,5.35);
    standard.rotation.y = .15;

    const siege = new T.Group();
    const engine = this.place('catapult',1.15,0,0,0,Math.PI,siege);
    engine.placement.traverse(obj => {
      if (obj.material) obj.material = obj.material.clone();
    });
    const rubbleMat = new T.MeshLambertMaterial({color:0x8d8578});
    for (const [x,z,s] of [[.7,.35,.26],[-.55,.4,.2],[.15,-.5,.16]]) {
      const rock = new T.Mesh(new T.DodecahedronGeometry(s,0), rubbleMat);
      rock.position.set(x,.1,z);
      siege.add(rock);
    }
    siege.position.set(4.2,0,4.45);

    const camp = new T.Group();
    const canvas = new T.MeshLambertMaterial({color:0xc4a06a});
    const canvasDark = new T.MeshLambertMaterial({color:0x6a4028});
    const tent = (x,z,s) => {
      const group = new T.Group();
      const roof = new T.Mesh(new T.ConeGeometry(.5*s,.62*s,4), canvas);
      roof.position.y = .48*s;
      roof.rotation.y = Math.PI/4;
      const flap = new T.Mesh(new T.BoxGeometry(.16,.26,.04), canvasDark);
      flap.position.set(0,.16,.26*s);
      group.add(roof, flap);
      group.position.set(x,0,z);
      return group;
    };
    camp.add(tent(0,0,1.7), tent(1.05,.34,1.25), tent(-.95,.36,1.1));
    const logMat = new T.MeshLambertMaterial({color:0x5a3218});
    const logA = new T.Mesh(new T.BoxGeometry(.5,.08,.12), logMat);
    const logB = new T.Mesh(new T.BoxGeometry(.42,.08,.12), logMat);
    logA.position.set(.35,.06,.85);
    logB.position.set(.35,.06,.85);
    logB.rotation.y = 1.1;
    camp.add(logA, logB);
    flame(camp, .35, .28, .85, 1, false);
    flame(camp, .35, .46, .85, .7, true);
    camp.position.set(-2.7,0,5.55);

    const peak = new T.Group();
    const rockMat = new T.MeshLambertMaterial({color:0x8a9390});
    const snowMat = new T.MeshLambertMaterial({color:0xf7f8f8});
    const spire = new T.Mesh(new T.ConeGeometry(.62,2.35,6), rockMat);
    spire.position.y = 1.15;
    const cap = new T.Mesh(new T.ConeGeometry(.24,.5,6), snowMat);
    cap.position.y = 2.35;
    const shoulder = new T.Mesh(new T.DodecahedronGeometry(.38,0), rockMat);
    shoulder.position.set(.55,.22,.15);
    const shoulderSnow = new T.Mesh(new T.SphereGeometry(.16,7,6), snowMat);
    shoulderSnow.position.set(.55,.42,.15);
    peak.add(spire, cap, shoulder, shoulderSnow);
    peak.position.set(5.25,0,4.85);

    const pyre = new T.Group();
    const char = new T.MeshLambertMaterial({color:0x3a2418});
    for (const yaw of [0,.7,1.4]) {
      const log = new T.Mesh(new T.BoxGeometry(.7,.1,.14), char);
      log.position.y = .08;
      log.rotation.y = yaw;
      pyre.add(log);
    }
    flame(pyre, 0, .42, 0, 1.35, false);
    flame(pyre, .08, .7, 0, .85, true);
    pyre.position.set(-3.9,0,5.35);
    flame(pyre, 8.9, .85, -.15, 1.2, false);
    flame(pyre, 8.95, 1.1, -.15, .7, true);

    const pass = new T.Group();
    const postMat = new T.MeshLambertMaterial({color:0x9aa3a6});
    const post = x => {
      const group = new T.Group();
      const shaft = new T.Mesh(new T.CylinderGeometry(.18,.22,1.7,6), postMat);
      shaft.position.y = .85;
      const snow = new T.Mesh(new T.SphereGeometry(.26,8,6), snowMat);
      snow.scale.y = .55;
      snow.position.y = 1.7;
      group.add(shaft, snow);
      group.position.x = x;
      return group;
    };
    const beam = new T.Mesh(new T.BoxGeometry(1.35,.08,.08), new T.MeshLambertMaterial({color:0xe7eef2}));
    beam.position.y = 1.45;
    beam.rotation.z = -.08;
    const drift = new T.Mesh(new T.SphereGeometry(.55,8,6), snowMat);
    drift.scale.set(1.4,.28,.8);
    drift.position.y = .08;
    pass.add(post(-.55), post(.55), beam, drift);
    pass.position.set(5.15,0,4.9);

    this.landmarks = [standard, siege, camp, peak, pyre, pass];
    for (const landmark of this.landmarks) {
      landmark.visible = false;
      this.world.add(landmark);
    }
  }

  setChapter(index) {
    const mood = chapterMoods[Math.max(0, Math.min(chapterMoods.length-1, index|0))];
    if (!mood || !this.terrain) return;
    this.chapter = index|0;
    this.paintSky(mood.sky);
    if (this.scene.fog) this.scene.fog.color.set(mood.fog);
    this.renderer.setClearColor(mood.clear);
    this.hemi.color.set(mood.hemi[0]);
    this.hemi.groundColor.set(mood.hemi[1]);
    this.sun.color.set(mood.sun);
    const lush = new T.Color(mood.lush), deep = new T.Color(mood.deep), worn = new T.Color(mood.worn), c = this.tmp.c;
    const colours = this.terrain.geometry.attributes.color;
    for (let i=0;i<this.groundN.length;i++) {
      c.copy(deep).lerp(lush,.5+.5*this.groundN[i]).offsetHSL(0,0,this.groundJitter[i]);
      if (this.groundRoad[i] > 0) c.lerp(worn, this.groundRoad[i]);
      colours.setXYZ(i, c.r, c.g, c.b);
    }
    colours.needsUpdate = true;
    this.soil.forEach((mat,i)=>mat.color.set(mood.soil[i]));
    this.roadMats.forEach((mat,i)=>mat.color.set(mood.road[i]));
    this.stoneRnd.forEach((r,i)=>this.stoneMesh.setColorAt(i, c.set(r<.5?mood.stone[0]:mood.stone[1])));
    if (this.stoneMesh.instanceColor) this.stoneMesh.instanceColor.needsUpdate = true;
    const [h,s,l] = mood.grass;
    this.grassRnd.forEach((r,i)=>this.grass.setColorAt(i, c.setHSL(h+r*.04, s, l+r*.08)));
    this.grass.instanceColor.needsUpdate = true;
    this.flowerRnd.forEach((r,i)=>this.flowers.setColorAt(i, c.set(mood.flowers[Math.floor(r*mood.flowers.length)])));
    this.flowers.instanceColor.needsUpdate = true;
    this.peaches.material.color.set(mood.peach);
    this.peaches.material.emissive.set(mood.peachGlow);
    this.lanterns.material.color.set(mood.lantern);
    this.lanterns.material.emissive.set(mood.lanternGlow);
    this.mountains.material.color.set(mood.mountain);
    this.clouds.material.color.set(mood.cloud);
    this.clouds.material.emissive.set(mood.cloudGlow);
    if (this.waterMaterial) {
      this.waterMaterial.uniforms.uDeep.value.set(mood.water[0]);
      this.waterMaterial.uniforms.uLite.value.set(mood.water[1]);
    }
    if (this.flatWater) this.flatWater.color.set(mood.water[0]);
    this.lilies.material.color.set(mood.lily);
    this.pondRim.color.set(mood.stone[0]);
    this.tintPlaced(this.pines, mood.pine);
    this.tintPlaced(this.rocks, mood.rocks);
    this.tintPlaced(this.walls, mood.wall);
    this.tintPlaced(this.banners, mood.banner);
    this.landmarks.forEach((landmark,i)=>{ landmark.visible = i === this.chapter; });
    if (this.fx) this.fx.petal = mood.petal;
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
    const chibi = createChibi(kind,lookHeight(kind));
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
    const tierRing = new T.Mesh(new T.RingGeometry(.52,.64,24).rotateX(-Math.PI/2),this.shotMat.tierRing);
    tierRing.position.y = .04;
    tierRing.visible = t.level >= 2;
    placement.add(tierRing);
    visual.tierRing = tierRing;
    if (t.type === 'arrow') {
      this.place('loft',.5,0,0,0,0,turret);
      this.place('roof',.68,0,0,.48,0,turret);
      this.place('banner',.42,0,.26,.4,0,turret);
      const bow = new T.Group();
      bow.position.set(0,.98,0);
      const stock = new T.Mesh(new T.BoxGeometry(.1,.08,.56),this.shotMat.bowWood);
      const limb = new T.Mesh(new T.BoxGeometry(.64,.06,.08),this.shotMat.bowWood);
      limb.position.z = .16;
      const tipL = new T.Mesh(new T.SphereGeometry(.055,6,5),this.shotMat.bowGold);
      tipL.position.set(-.32,0,.16);
      const tipR = tipL.clone();
      tipR.position.x = .32;
      const bolt = new T.Mesh(new T.CylinderGeometry(.03,.03,.54,5).rotateX(Math.PI/2),this.shotMat.shaft);
      bolt.position.set(0,.05,.04);
      const head = new T.Mesh(new T.ConeGeometry(.07,.16,6).rotateX(Math.PI/2),this.shotMat.head);
      head.position.set(0,.05,.32);
      const slide = new T.Group();
      slide.add(bolt, head);
      bow.add(stock, limb, tipL, tipR, slide);
      turret.add(bow);
      visual.bowTurret = bow;
      visual.bowSlide = slide;
    } else if (t.type === 'ice') {
      const drum = this.place('drum',.78,0,0,0,Math.PI/2,turret);
      visual.mixer = new T.AnimationMixer(drum.object);
      visual.action = visual.mixer.clipAction(this.models.drum.animations[0]);
      visual.action.setLoop(T.LoopOnce,1);
      visual.action.clampWhenFinished = true;
      visual.action.timeScale = 1.8;
      const halo = new T.Mesh(new T.RingGeometry(.34,.48,24).rotateX(-Math.PI/2),this.shotMat.drumMid.clone());
      halo.position.y = .56;
      halo.visible = false;
      turret.add(halo);
      visual.drumHalo = halo;
    } else {
      const key = t.type === 'fire' ? 'catapult':'ballista';
      const gear = this.place(key,.7,0,0,0,0,turret);
      visual.moving = gear.object.getObjectByName(t.type==='fire' ? 'catapult':'arrow');
      visual.rest = visual.moving.position.clone();
      if (t.type === 'fire' && visual.moving) {
        const payload = new T.Mesh(new T.SphereGeometry(.18,7,6),this.shotMat.rockHot);
        payload.position.set(0,.28,-.18);
        visual.moving.add(payload);
        visual.payload = payload;
      } else if (t.type === 'lightning') {
        const coil = new T.Mesh(new T.OctahedronGeometry(.14,0),this.shotMat.coil);
        coil.position.set(.26,.54,0);
        turret.add(coil);
        visual.coil = coil;
      }
    }
    this.fx.build(x,z);
    return visual;
  }

  disposeFigure(figure) {
    this.world.remove(figure.placement);
  }

  applyLineup(slots) {
    const lineup = Array.isArray(slots) ? slots : ['liu','guan','zhang'];
    const key = lineup.map(kind => kind || '-').join(',');
    if (key === this.lineupKey) return;
    this.lineupKey = key;
    for (const kind of heroKinds) {
      const hero = this.heroes[kind];
      if (!hero) continue;
      const slot = lineup.indexOf(kind);
      const on = slot >= 0;
      hero.placement.visible = on;
      let label = document.getElementById('unit-'+kind);
      const scene = document.getElementById('scene');
      if (!label) {
        label = document.createElement('span');
        label.className = 'unit-label';
        label.id = 'unit-'+kind;
        label.textContent = ({liu:'刘备',guan:'关羽',zhang:'张飞',sunjian:'孙坚',zhaoyun:'赵云',huangzhong:'黄忠',xingbao:'关兴·张苞',zhuge:'诸葛亮'})[kind] || kind;
        scene?.append(label);
      } else if (scene && label.parentElement !== scene) {
        scene.append(label);
      }
      label.hidden = !on;
      if (on) {
        const [x,z] = slotPosts[slot];
        hero.placement.position.set(x,.07,z);
        hero.placement.rotation.y = slotFacing[slot];
      }
    }
    this.auras?.forEach((ring,i)=>{
      const kind = lineup[i];
      const hero = kind && this.heroes[kind];
      ring.visible = !!hero?.placement.visible;
      if (hero) ring.position.set(hero.placement.position.x,.075,hero.placement.position.z);
    });
  }

  project(x,y,z) {
    const p = this.anchor.set(x,y,z).project(this.camera);
    return [50+p.x*50, 50-p.y*50];
  }

  placeUnitLabel(label, lx, ly) {
    const scene = document.getElementById('scene');
    if (!scene || !label || label.hidden) return;
    if (label.parentElement !== scene) scene.append(label);
    label.style.left = lx+'%';
    label.style.top = ly+'%';
    const sceneBox = scene.getBoundingClientRect();
    if (sceneBox.width < 1 || sceneBox.height < 1) return;
    const box = label.getBoundingClientRect();
    let dx = 0, dy = 0;
    const pad = 4;
    if (box.left < sceneBox.left + pad) dx += sceneBox.left + pad - box.left;
    if (box.right > sceneBox.right - pad) dx -= box.right - (sceneBox.right - pad);
    if (box.top < sceneBox.top + pad) dy += sceneBox.top + pad - box.top;
    if (box.bottom > sceneBox.bottom - pad) dy -= box.bottom - (sceneBox.bottom - pad);
    const blockers = ['overlay','muteBtn','homeBtn','reset']
      .map(id => document.getElementById(id))
      .filter(el => el && !el.hidden);
    const shifted = {left:box.left+dx, right:box.right+dx, top:box.top+dy, bottom:box.bottom+dy};
    for (const el of blockers) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const hit = shifted.left < r.right+3 && shifted.right > r.left-3 && shifted.top < r.bottom+3 && shifted.bottom > r.top-3;
      if (!hit) continue;
      const down = r.bottom + 4 - shifted.top;
      if (shifted.bottom + down <= sceneBox.bottom - pad) {
        dy += down;
        shifted.top += down;
        shifted.bottom += down;
      } else {
        const right = r.right + 4 - shifted.left;
        dx += right;
        shifted.left += right;
        shifted.right += right;
      }
    }
    if (!dx && !dy) return;
    const x = (box.left + box.width/2 + dx - sceneBox.left) / sceneBox.width * 100;
    const y = (box.bottom + dy - sceneBox.top) / sceneBox.height * 100;
    label.style.left = x+'%';
    label.style.top = y+'%';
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
          this.screen.number(kx,ky,'+'+(e.gold|| (e.boss?180:12)),'gold');
          this.fx.poof(e.x,e.z,e.boss);
          if (e.combo>=3) this.screen.number(kx,ky-6,'连斩 ×'+e.combo,'combo');
        }
      } else if (e.t === 'combo') {
        const [cx,cy] = this.project(e.x,1.8,e.z);
        this.screen.number(cx,cy,'连斩 ×'+e.n,'combo');
      } else if (e.t === 'skill') {
        this.fx.dragonSlash(e.x,e.z,e.radius);
        if (this.heroes.guan.placement.visible) this.setAction(this.heroes.guan,'skill',game.time);
        if (this.heroes.liu.placement.visible) this.setAction(this.heroes.liu,'cheer',game.time);
        this.screen.cutIn('青龙斩','关羽','jade',true);
        this.punch = .9;
      } else if (e.t === 'order') {
        this.fx.focusMark(e.x,e.z);
        if (this.heroes.liu.placement.visible) this.setAction(this.heroes.liu,'cheer',game.time);
        this.screen.cutIn('集火令','刘备','gold',true);
      } else if (e.t === 'roar') {
        const zp = this.heroes.zhang.placement.position;
        this.fx.roar(zp.x,zp.z,e.radius);
        if (this.heroes.zhang.placement.visible) this.setAction(this.heroes.zhang,'roar',game.time);
        this.screen.cutIn('燕人怒吼','张飞 · 万人敌','ember');
        this.screen.flash('ember');
      } else if (e.t === 'leak') {
        this.fx.gateHit(e.x,e.z,e.boss);
        this.screen.flash('crimson');
      } else if (e.t === 'wave') {
        this.screen.cutIn('第 '+e.wave+' 波',e.boss?'敌将来袭！':'黄巾军来袭','gold');
      } else if (e.t === 'clear') {
        if (this.heroes.liu.placement.visible) this.setAction(this.heroes.liu,'cheer',game.time);
        if (this.heroes.zhang.placement.visible) this.setAction(this.heroes.zhang,'cheer',game.time);
      } else if (e.t === 'victory') {
        this.screen.cutIn('大获全胜',e.stars,'gold');
        this.screen.flash('gold');
        this.punch = 1;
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
    const width = canvas.logicalWidth || canvas.clientWidth, height = canvas.logicalHeight || canvas.clientHeight;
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
    if (this.flames) for (let i=0;i<this.flames.length;i++) {
      const flame = this.flames[i];
      const s = flame.userData.s || 1;
      const w = 1+.16*Math.sin(this.clock*12+i*1.7);
      flame.scale.set(s*w, s*(1.05+.22*Math.sin(this.clock*18+i)), s*w);
    }

    camera.aspect = width/height;
    this.punch = Math.max(0,(this.punch||0)-dt*2.2);
    const portrait = camera.aspect < 1;
    const distance = Math.max(portrait ? 10.6 : 12.4,(portrait ? 10.8 : 15.8)/camera.aspect)*this.zoom*(1-this.punch*this.punch*.06);
    camera.position.set(Math.sin(this.angle)*distance,distance*(portrait ? 1.42 : .86),Math.cos(this.angle)*distance).add(this.fx.shakeOffset);
    camera.lookAt(.05+this.fx.shakeOffset.x*.5,.35,this.fx.shakeOffset.z*.5);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    for (const mixer of this.staticMixers) mixer.update(dt);
    let shadowCount = 0;
    const pushShadow = (x,z,size) => {
      if (shadowCount >= this.shadows.count) return;
      this.tmp.m.compose(this.tmp.p.set(x,.06,z),this.tmp.q.identity(),this.tmp.s.set(size,1,size));
      this.shadows.setMatrixAt(shadowCount++,this.tmp.m);
    };

    this.applyLineup(game.slots);
    const roarActive = game.roarUntil>game.time;
    for (const hero of Object.values(this.heroes)) {
      const label = document.getElementById('unit-'+hero.kind);
      if (!hero.placement.visible) {
        if (label) label.hidden = true;
        continue;
      }
      const [lx,ly] = this.project(hero.placement.position.x,figureHeights[hero.kind]+.62,hero.placement.position.z);
      this.placeUnitLabel(label, lx, ly);
      const busy = game.time < hero.actionUntil;
      const guestHit = hero.kind!=='liu' && hero.kind!=='guan' && hero.kind!=='zhang' && game.time-(game.guestStrike||-100)<.17;
      const shouldAttack = (hero.kind==='guan' && !busy && game.time-game.heroStrike<.17) || (guestHit && !busy);
      if (shouldAttack) {
        const target = game.heroTarget;
        if (target) hero.placement.rotation.y = Math.atan2(hero.placement.position.x-target[0],hero.placement.position.z-target[1]);
        this.setAction(hero,'attack',game.time);
      } else if (hero.kind==='zhang' && roarActive && !busy && hero.state!=='roar') {
        this.setAction(hero,'roar',game.time);
      } else if (game.time>=hero.actionUntil) this.setAction(hero,'idle',game.time);
      poseChibi(hero.chibi,hero.state,this.clock-hero.stateAt,this.clock);
      faceHeroSprite(hero.chibi, camera, hero.placement);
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
      if (tower.target && visual.bowTurret) {
        visual.bowTurret.rotation.y = lerpAngle(visual.bowTurret.rotation.y, Math.atan2(tower.target[0]-x,tower.target[1]-z), Math.min(1,dt*18));
      }
      const elapsed = game.time-tower.lastFire;
      if (visual.bowSlide) {
        visual.bowSlide.position.z = elapsed<.22 ? .18*Math.sin(Math.PI*(elapsed/.22)) - .08 : 0;
        visual.bowSlide.visible = elapsed<0 || elapsed>.12;
      }
      if (visual.moving) {
        if (tower.type==='fire') {
          visual.moving.rotation.z = elapsed<.44 ? -1.18*Math.sin(Math.PI*Math.min(1,elapsed/.44)) : 0;
          if (visual.payload) {
            visual.payload.visible = elapsed < 0 || elapsed > .34;
            if (visual.payload.visible) visual.payload.scale.setScalar(.88 + .16*Math.sin(this.clock*10));
          }
        } else visual.moving.position.x = visual.rest.x + (elapsed<.32 ? .62*Math.sin(Math.PI*elapsed/.32):0);
      }
      if (visual.drumHalo) {
        const active = elapsed >= 0 && elapsed < .45;
        visual.drumHalo.visible = active;
        if (active) {
          const t = elapsed / .45;
          visual.drumHalo.scale.setScalar(.8 + t * 2.1);
          visual.drumHalo.material.opacity = (1 - t) * .85;
        }
      }
      if (visual.coil) {
        const flare = elapsed >= 0 && elapsed < .24 ? 1.85 - elapsed * 3.5 : 1 + .16 * Math.sin(this.clock * 9);
        visual.coil.scale.setScalar(flare);
        visual.coil.rotation.y = this.clock * 3.5;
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
      if (visual.tierRing) {
        visual.tierRing.visible = tower.level >= 2;
        visual.tierRing.scale.setScalar(tower.level >= 3 ? 1.24 : 1.0);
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
      const look = enemyLook(enemy, this.chapter);
      if (this.units.has(enemy.id) && this.units.get(enemy.id).kind !== look) {
        this.disposeFigure(this.units.get(enemy.id));
        this.units.delete(enemy.id);
      }
      if (!this.units.has(enemy.id)) this.units.set(enemy.id,this.addFigure(look,x,z,.07));
      const figure = this.units.get(enemy.id);
      figure.placement.position.set(x,.07,z);
      figure.placement.scale.setScalar(enemy.elite ? 1.08 : 1);
      figure.placement.rotation.y = lerpAngle(figure.placement.rotation.y,enemy.heading,Math.min(1,dt*20));
      const state = enemy.hp<=0 ? 'die' : game.time-enemy.hitAt<.20 ? 'hurt':enemy.leaked ? 'attack':'walk';
      this.setAction(figure,state,game.time);
      setFlash(figure.chibi, enemy.hp>0 && game.time-enemy.hitAt<.07);
      poseChibi(figure.chibi,figure.state,this.clock-figure.stateAt,this.clock);
      faceHeroSprite(figure.chibi, camera, figure.placement);
      if (enemy.hp>0) pushShadow(x,z,lookShadow(look)*2);
      if (enemy.hp>0 && bars < this.barsBack.count) {
        const health = Math.max(0,enemy.hp/enemy.max);
        const w = enemy.kind==='boss' ? 1.25 : .78;
        const y = enemy.kind==='boss' ? 1.88 : enemy.kind==='fast' ? 1.66 : enemy.kind==='armor' || enemy.elite ? 1.54 : 1.38;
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
        const mesh = this.makeShot(shot.type, shot.level || 1);
        this.particles.set(shot,mesh);
        this.world.add(mesh);
      }
      const model = this.particles.get(shot);
      const p = Math.min(1,(game.time-shot.time)/shot.duration);
      const arc = {fire:2.05,ice:.04,lightning:.03,hero:.42,arrow:.54}[shot.type] ?? .36;
      const y0 = {fire:1.25,ice:.28,lightning:1.28,hero:.95,arrow:1.28}[shot.type] ?? 1;
      const y1 = {fire:.62,ice:.18,lightning:.85,hero:.58,arrow:.5}[shot.type] ?? .6;
      const at = q => this.tmp.p.set(T.MathUtils.lerp(shot.x,shot.tx,q),T.MathUtils.lerp(y0,y1,q)+Math.sin(q*Math.PI)*arc,T.MathUtils.lerp(shot.z,shot.tz,q));
      const next = at(Math.min(1,p+.05)).clone();
      model.position.copy(at(p));
      if (shot.type==='fire') model.rotation.set(this.clock*7, this.clock*5, 0);
      else if (shot.type==='ice') {
        const pulse = .75 + p * .78 + .08 * Math.sin(this.clock * 16);
        model.rotation.set(-Math.PI/2, 0, this.clock*4);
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
    const guanHero = this.heroes.guan;
    const skillReady = game.skillCooldown<=0 && !game.ended && !game.paused && guanHero?.placement.visible;
    this.skillRange.visible = skillReady;
    if (skillReady) {
      this.skillRange.position.x = guanHero.placement.position.x;
      this.skillRange.position.z = guanHero.placement.position.z;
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
    slotPosts.forEach(([x,z],i) => {
      const marker = this.heroPads[i];
      if (!marker) return;
      const [px,py] = this.project(x,.08,z);
      marker.style.left = px+'%';
      marker.style.top = py+'%';
      marker.style.zIndex = Math.round(py)+2;
    });
    this.separateHeroPads();
    renderer.render(this.scene,camera);
  }

  separateHeroPads() {
    const scene = this.canvas.getBoundingClientRect();
    if (!scene.width || !scene.height) return;
    const gap = 6;
    const pads = this.buttons.filter(pad => !pad.hidden).map(pad => pad.getBoundingClientRect());
    const placed = [];
    const hits = (a, b) => !(a.right+gap<=b.left || a.left>=b.right+gap || a.bottom+gap<=b.top || a.top>=b.bottom+gap);
    const clear = box => box.left>=scene.left+2 && box.right<=scene.right-2 && box.top>=scene.top+2 && box.bottom<=scene.bottom-2
      && !pads.some(pad => hits(box, pad)) && !placed.some(other => hits(box, other));
    for (const marker of this.heroPads) {
      if (!marker) continue;
      const originLeft = parseFloat(marker.style.left);
      const originTop = parseFloat(marker.style.top);
      marker.style.left = originLeft+'%';
      marker.style.top = originTop+'%';
      let box = marker.getBoundingClientRect();
      if (!clear(box)) {
        let found = false;
        for (let radius=4; radius<=88 && !found; radius+=4) {
          for (let angle=0; angle<360; angle+=20) {
            const rad = angle * Math.PI / 180;
            const left = originLeft + Math.cos(rad)*radius / scene.width * 100;
            const top = originTop + Math.sin(rad)*radius / scene.height * 100;
            marker.style.left = left+'%';
            marker.style.top = top+'%';
            box = marker.getBoundingClientRect();
            if (clear(box)) { found = true; break; }
          }
        }
        if (!found) {
          marker.style.left = originLeft+'%';
          marker.style.top = originTop+'%';
          box = marker.getBoundingClientRect();
        }
      }
      placed.push(box);
    }
  }


  async ensureChapterSprites(chapter) {
    void chapter;
    return;
  }
  async _unusedEnsureChapterSprites(chapter) {
    const prefix = chapterPrefix[Math.max(0, Math.min(5, chapter|0))];
    const kinds = enemyRoles.map(role => prefix+'-'+role).filter(kind => !this.spriteMaps[kind] && spriteAvailable(kind));
    if (!kinds.length) return;
    await Promise.all(kinds.flatMap(kind => ['front','side','back'].map(async view => {
      const tex = await this.texLoader.loadAsync(spriteUrl(kind, view));
      tex.colorSpace = T.SRGBColorSpace;
      (this.spriteMaps[kind] ||= {})[view] = tex;
    })));
    setHeroSprites(this.spriteMaps);
  }

  diagnostics() {
    return {
      models:Object.keys(this.models),
      chibi:chibiKinds,
      animations:Object.fromEntries(Object.entries(this.models).filter(([,v])=>v.animations.length).map(([key,v])=>[key,v.animations.map(clip=>clip.name)])),
      units:[...this.units.values()].map(v=>({clip:v.state,t:this.clock-v.stateAt,kind:v.kind})),
      heroes:Object.values(this.heroes).map(v=>v.state),
      gear:[...this.towers.values()].map(v=>({arm:v.moving?.rotation.z,bolt:v.moving?.position.x,drum:v.action?.time})),
      mode:this.mode, chapter:this.chapter, draws:this.renderer.info.render.calls, triangles:this.renderer.info.render.triangles,
      particles:this.fx.particleCount, quality:this.tier,
      angle:this.angle, canvas:[this.canvas.width,this.canvas.height]
    };
  }
}
