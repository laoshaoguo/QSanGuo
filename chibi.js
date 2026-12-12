import * as T from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';

// Procedural Q版 (chibi) Three Kingdoms figures. Every part is generated here, baked into
// vertex colours and merged per limb, so one figure costs ~6 draw calls and all figures
// share a single toon material.

const euler = new T.Euler(), quat = new T.Quaternion(), vec = new T.Vector3(), scl = new T.Vector3(), mat = new T.Matrix4();
const colour = new T.Color();

function bake(geometry, hex, pos=[0,0,0], rot=[0,0,0], scale=[1,1,1]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  g.deleteAttribute('uv');
  mat.compose(vec.set(...pos), quat.setFromEuler(euler.set(...rot)), scl.set(...scale));
  g.applyMatrix4(mat);
  colour.set(hex);
  const n = g.attributes.position.count, data = new Float32Array(n*3);
  for (let i=0;i<n;i++) { data[i*3]=colour.r; data[i*3+1]=colour.g; data[i*3+2]=colour.b; }
  g.setAttribute('color', new T.BufferAttribute(data,3));
  return g;
}
const sphere = (r,w=12,h=9,...cap) => new T.SphereGeometry(r,w,h,...cap);
const cyl = (rt,rb,h,s=10,open=false) => new T.CylinderGeometry(rt,rb,h,s,1,open);
const box = (x,y,z) => new T.BoxGeometry(x,y,z);
const cone = (r,h,s=8) => new T.ConeGeometry(r,h,s);
const torus = (r,t,rs=6,ts=14,arc=Math.PI*2) => new T.TorusGeometry(r,t,rs,ts,arc);
const merge = parts => mergeGeometries(parts.filter(Boolean),false);

function crescent(inner, outer, arc, depth=.016) {
  const shape = new T.Shape();
  shape.absarc(0,0,outer,-arc/2,arc/2,false);
  shape.absarc(.03,0,inner,arc/2,-arc/2,true);
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:10});
}

const SKIN = 0xffd9bc;
const palettes = {
  liu:   {skin:SKIN, hair:0x1d1a22, robe:0x3d7fd1, robe2:0x2a5b9e, trim:0xffd35a, pants:0x284a78, shoe:0x2b2f45},
  guan:  {skin:0xe8674e, hair:0x18161c, robe:0x2fa165, robe2:0x1f7449, trim:0xf5c94b, pants:0x245c3e, shoe:0x2a3328},
  zhang: {skin:0xf2c39a, hair:0x141218, robe:0x5c4a7a, robe2:0x3d3152, trim:0xe8503e, pants:0x2f2a3d, shoe:0x24212c},
  normal:{skin:SKIN, hair:0x4a2f22, robe:0xb88a52, robe2:0x8f6a3c, trim:0xffd84a, pants:0x6e5233, shoe:0x3b2a1f},
  fast:  {skin:SKIN, hair:0x3a2a20, robe:0xd36b3c, robe2:0xa44f2a, trim:0xffd84a, pants:0x6b4a30, shoe:0x3b2a1f},
  armor: {skin:SKIN, hair:0x2e2420, robe:0x8d98a8, robe2:0x5f6878, trim:0xffcf3f, pants:0x4a4f5c, shoe:0x2c2f36},
  boss:  {skin:0xffe2c8, hair:0xf3f0e8, robe:0xf3c13a, robe2:0xd28a1e, trim:0x9a3b2a, pants:0x8a5a24, shoe:0x5a3a1a}
};
const STEEL = 0xdfe8ee, WOOD = 0x8a5a34, GOLD = 0xffcc4d, INK = 0x1c1620, WHITE = 0xffffff, BLUSH = 0xff8f98;

function face(p, {eyes='round', brows=null, mouth='smile'}={}) {
  const out = [];
  const y = .2, z = .222;
  for (const s of [-1,1]) {
    if (eyes === 'slit') {
      out.push(bake(box(.075,.016,.02), INK, [s*.088,y+.005,z+.008], [0,s*.18,s*-.12]));
    } else if (eyes === 'happy') {
      out.push(bake(torus(.032,.01,4,8,Math.PI), INK, [s*.088,y-.01,z+.01]));
    } else {
      const big = eyes === 'big' ? 1.15 : 1;
      out.push(bake(sphere(.054*big,10,8), INK, [s*.094,y-.01,z-.004], [0,s*.35,0], [.8,1.1,.5]));
      out.push(bake(sphere(.02*big,6,5), WHITE, [s*.084,y+.014,z+.022]));
    }
    out.push(bake(sphere(.036,8,6), BLUSH, [s*.15,y-.075,z-.03], [0,s*.5,0], [1,.55,.35]));
    if (brows) out.push(bake(box(.075,.018,.02), INK, [s*.09,y+.075,z+.005], [0,0,s*(brows==='angry'?-.42:.22)]));
  }
  if (mouth === 'smile') out.push(bake(torus(.026,.008,4,8,Math.PI), 0x9b3b33, [0,y-.09,z+.004], [0,0,Math.PI]));
  else if (mouth === 'shout') out.push(bake(sphere(.03,8,6), 0x8a2a2a, [0,y-.095,z], [0,0,0], [1.2,1,.5]));
  else out.push(bake(box(.04,.012,.02), 0x9b3b33, [0,y-.095,z]));
  return out;
}

function hairCap(p, tilt=-.6, r=.262, theta=1.35) {
  return bake(sphere(r,14,8,0,Math.PI*2,0,theta), p.hair, [0,.22,0], [tilt,0,0]);
}

const headgear = {
  liu: p => [
    hairCap(p),
    bake(cyl(.17,.19,.08,14), 0x24406b, [0,.43,-.01]),
    bake(torus(.18,.018,5,16), GOLD, [0,.4,-.01], [Math.PI/2,0,0]),
    bake(box(.36,.025,.2), 0x1b2f52, [0,.48,-.01]),
    ...[-1,1].map(s=>bake(cyl(.012,.012,.12,5), GOLD, [s*.16,.42,.09])),
    ...[-1,1].map(s=>bake(sphere(.022,6,5), 0xff5a5a, [s*.16,.35,.09])),
    bake(box(.07,.016,.02), INK, [0,.125,.234]),
  ],
  guan: p => [
    bake(sphere(.275,14,8,0,Math.PI*2,0,1.4), 0x258a52, [0,.22,0], [-.55,0,0]),
    bake(sphere(.05,8,6), 0xffe07a, [0,.43,.17]),
    bake(sphere(.045,8,6), 0x258a52, [0,.25,-.27]),
    bake(cone(.09,.3,8), p.hair, [0,-.02,.18], [2.85,0,0]),
    ...[-1,1].map(s=>bake(cone(.02,.08,5), p.hair, [s*.045,.1,.22], [2.4,0,s*.35])),
  ],
  zhang: p => [
    hairCap(p,-.45,.268,1.45),
    bake(sphere(.07,8,6), p.hair, [0,.48,-.05]),
    bake(torus(.255,.022,5,16), p.trim, [0,.31,-.01], [Math.PI/2+.25,0,0]),
    bake(sphere(.12,10,8), p.hair, [0,.03,.16], [0,0,0], [1.1,.72,.6]),
    ...[-1,0,1].map(i=>bake(cone(.035,.1,5), p.hair, [i*.04,-.01,.2], [2.65,0,i*.18])),
  ],
  normal: p => [
    hairCap(p),
    bake(torus(.258,.045,6,16), p.trim, [0,.29,-.01], [Math.PI/2+.22,0,0]),
    bake(sphere(.055,8,6), p.trim, [0,.24,-.26]),
    ...[-1,1].map(s=>bake(box(.05,.14,.02), p.trim, [s*.05,.16,-.27], [0,0,s*.4])),
  ],
  fast: p => [
    hairCap(p),
    bake(cone(.36,.16,14), 0xe2c27a, [0,.47,0]),
    bake(torus(.3,.015,4,16), 0xa88442, [0,.41,0], [Math.PI/2,0,0]),
    bake(torus(.258,.035,6,16), p.trim, [0,.3,-.01], [Math.PI/2+.22,0,0]),
  ],
  armor: p => [
    bake(sphere(.285,14,8,0,Math.PI*2,0,1.2), 0x7d8796, [0,.22,0], [-.25,0,0]),
    bake(torus(.27,.03,5,16), p.trim, [0,.3,0], [Math.PI/2+.2,0,0]),
    bake(cone(.05,.2,6), 0xe24b3b, [0,.58,-.02]),
    bake(sphere(.05,8,6), 0xe24b3b, [0,.66,-.05]),
    ...[-1,1].map(s=>bake(box(.05,.16,.12), 0x6b7482, [s*.25,.14,.03], [0,0,s*-.12])),
  ],
  boss: p => [
    hairCap(p),
    bake(cyl(.12,.16,.24,10), 0xffd84a, [0,.5,-.02]),
    bake(box(.3,.05,.16), 0xffd84a, [0,.62,-.02]),
    bake(sphere(.04,8,6), 0xe24b3b, [0,.5,.13]),
    bake(cone(.1,.32,8), p.hair, [0,-.04,.18], [2.85,0,0]),
    ...[-1,1].map(s=>bake(cone(.02,.08,5), p.hair, [s*.05,.1,.22], [2.4,0,s*.35])),
  ]
};

const faces = {
  liu:{eyes:'big', mouth:'smile'}, guan:{eyes:'slit', brows:'calm', mouth:'flat'}, zhang:{eyes:'big', brows:'angry', mouth:'shout'},
  normal:{eyes:'round', brows:'angry', mouth:'flat'}, fast:{eyes:'round', brows:'angry', mouth:'smile'},
  armor:{eyes:'round', brows:'angry', mouth:'flat'}, boss:{eyes:'slit', brows:'angry', mouth:'flat'}
};

// Weapons are gripped at the origin. Polearms and the axe run along +Y so a rest
// pose can stand them upright in the fist; swords and the sabre point along +Z.
const weapons = {
  twinSword: () => [
    bake(cyl(.016,.016,.06,6), WOOD, [0,.03,0]),
    bake(box(.12,.022,.032), GOLD, [0,.07,0]),
    bake(box(.05,.24,.022), STEEL, [0,.2,0]),
  ],
  guanBlade: () => [
    bake(cyl(.02,.02,.62,6), 0x7a3b22, [0,.2,0]),
    bake(torus(.038,.012,4,10), GOLD, [0,.48,0], [Math.PI/2,0,0]),
    bake(crescent(.09,.16,2.1,.024), STEEL, [.08,.5,0], [0,Math.PI,0]),
    bake(sphere(.03,6,5), 0xe0453a, [0,.32,.04]),
    bake(cone(.02,.06,5), GOLD, [0,-.14,0], [Math.PI,0,0]),
  ],
  snakeSpear: () => [
    bake(cyl(.016,.016,.55,6), 0x4a3426, [0,.16,0]),
    ...[0,1,2].map(i=>bake(box(.05,.06,.016), STEEL, [(i%2?.018:-.018),.38+i*.05,0], [0,0,(i%2?-.5:.5)])),
    bake(cone(.032,.12,5), STEEL, [0,.56,0]),
    bake(sphere(.028,6,5), 0xe24b3b, [0,.3,0]),
  ],
  spear: () => [
    bake(cyl(.015,.015,.5,6), WOOD, [0,.16,0]),
    bake(cone(.03,.11,5), STEEL, [0,.44,0]),
    bake(sphere(.024,6,5), 0xffd84a, [0,.36,0]),
  ],
  sabre: () => [
    bake(box(.026,.06,.026), WOOD, [0,.03,0]),
    bake(box(.09,.016,.022), GOLD, [0,.07,0]),
    bake(box(.036,.24,.012), STEEL, [0,.2,0], [0,0,-.25]),
  ],
  axe: () => [
    bake(cyl(.018,.018,.28,6), WOOD, [0,.1,0]),
    bake(crescent(.05,.11,2,.02), STEEL, [.06,.26,0], [0,Math.PI,0]),
  ],
  staff: () => [
    bake(cyl(.018,.018,.58,6), 0x6b3f22, [0,.18,0]),
    bake(torus(.055,.012,5,12), GOLD, [0,.48,0]),
    bake(sphere(.042,10,8), 0xfff2a0, [0,.48,0]),
    ...[-1,1].map(s=>bake(box(.035,.08,.008), 0xfff0b0, [s*.06,.38,0], [0,0,s*.2])),
  ],
  shield: () => [
    bake(cyl(.13,.13,.03,14), 0xb33a2a, [0,0,0], [Math.PI/2,0,0]),
    bake(torus(.125,.016,4,16), GOLD, [0,0,.02]),
    bake(sphere(.04,8,6), GOLD, [0,0,.02], [0,0,0], [1,1,.5]),
  ]
};

const loadout = {
  liu:{right:'twinSword', left:'twinSword', robe:'long'},
  guan:{right:'guanBlade', robe:'long'},
  zhang:{right:'snakeSpear', armor:true},
  normal:{right:'spear'},
  fast:{right:'sabre', mounted:true},
  armor:{right:'axe', left:'shield', armor:true},
  boss:{right:'staff', robe:'long'}
};

function torso(p, kit) {
  const out = [
    bake(cyl(.13,.165,.26,12), p.robe, [0,.13,0]),
    bake(cyl(.168,.168,.04,12), p.trim, [0,.06,0]),
    bake(torus(.11,.025,5,12), p.robe2, [0,.265,0], [Math.PI/2,0,0]),
    bake(box(.06,.18,.02), p.trim, [0,.15,.15], [-.12,0,0]),
  ];
  if (kit.robe === 'long') out.push(bake(cyl(.17,.24,.2,12,true), p.robe2, [0,-.03,0]));
  else out.push(bake(cyl(.165,.2,.1,12,true), p.robe2, [0,.0,0]));
  if (kit.armor) out.push(bake(cyl(.14,.17,.12,10), 0x9aa6b5, [0,.16,.02]));
  if (kit.robe === 'long' && p === palettes.liu) out.push(bake(box(.05,.05,.02), 0xffe9a0, [0,.08,.17]));
  return merge(out);
}

// Pivot is the shoulder. The sleeve runs down to one skin hand; weapons are separate.
function arm(p, metal) {
  const cloth = metal ? 0x8d98a8 : p.robe;
  const cap = metal ? 0x6d7886 : p.robe2;
  return merge([
    bake(sphere(.11,10,8), cap, [0,.02,0]),
    bake(cyl(.072,.062,.16,8), cloth, [0,-.08,0]),
    bake(sphere(.062,8,6), cloth, [0,-.16,0]),
    bake(cyl(.06,.052,.14,8), cloth, [0,-.25,0]),
    bake(sphere(.068,8,6), p.skin, [0,-.35,.02]),
  ]);
}

function leg(p) {
  return merge([
    bake(cyl(.055,.05,.12,8), p.pants, [0,-.06,0]),
    bake(sphere(.065,8,6), p.shoe, [0,-.135,.02], [0,0,0], [.9,.6,1.3]),
  ]);
}

function riderLegs(p) {
  return merge([-1,1].map(s=>bake(cyl(.05,.05,.16,8), p.pants, [s*.19,-.04,.04], [0,0,s*.7])));
}

function horse() {
  const brown = 0xa8693a, dark = 0x5a3620, cream = 0xffe9cf;
  return {
    body: merge([
      bake(sphere(.2,12,9), brown, [0,.36,0], [0,0,0], [.8,.72,1.35]),
      bake(cyl(.07,.09,.24,8), brown, [0,.47,.22], [-.7,0,0]),
      bake(sphere(.1,10,8), brown, [0,.6,.33], [0,0,0], [.8,.85,1.2]),
      bake(sphere(.065,8,6), cream, [0,.57,.43], [0,0,0], [.9,.8,.9]),
      ...[-1,1].map(s=>bake(sphere(.02,6,5), INK, [s*.065,.63,.4])),
      ...[-1,1].map(s=>bake(cone(.03,.08,5), brown, [s*.045,.71,.3])),
      bake(box(.04,.18,.2), dark, [0,.6,.2], [-.5,0,0]),
      bake(cone(.06,.25,6), dark, [0,.33,-.3], [-2.2,0,0]),
      bake(cyl(.19,.19,.06,12), 0xe24b3b, [0,.5,-.02], [0,0,0], [1,1,1.3]),
    ]),
    legs: z => merge([-1,1].map(s=>bake(cyl(.04,.035,.24,6), brown, [s*.09,-.12,z]))
      .concat([-1,1].map(s=>bake(cyl(.045,.045,.04,6), dark, [s*.09,-.25,z]))))
  };
}

const material = new T.MeshToonMaterial({vertexColors:true, gradientMap:(()=>{
  const tex = new T.DataTexture(new Uint8Array([120,190,255]),3,1,T.RedFormat);
  tex.minFilter = tex.magFilter = T.NearestFilter;
  tex.needsUpdate = true;
  return tex;
})()});
export const flashMaterial = new T.MeshBasicMaterial({color:0xffffff});

const cache = new Map();
function geometryFor(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const p = palettes[kind], kit = loadout[kind];
  const head = merge([
    bake(sphere(.25,16,12), p.skin, [0,.22,0], [0,0,0], [1.04,.95,.98]),
    ...face(p, faces[kind]),
    ...headgear[kind](p),
  ]);
  const set = {
    head, body:torso(p,kit),
    armR:arm(p,kind==='armor'), armL:arm(p,kind==='armor'),
    legs: kit.mounted ? riderLegs(p) : leg(p),
  };
  if (kit.right) set.weaponR = merge(weapons[kit.right]());
  if (kit.left === 'shield') set.shield = merge(weapons.shield());
  else if (kit.left) set.weaponL = merge(weapons[kit.left]());
  if (kit.mounted) {
    const h = horse();
    set.horse = h.body; set.legsF = h.legs(0); set.legsB = h.legs(0);
  }
  cache.set(kind,set);
  return set;
}

const mesh = (geometry, parent, x=0, y=0, z=0) => {
  const m = new T.Mesh(geometry, material);
  m.position.set(x,y,z);
  parent.add(m);
  return m;
};

export const chibiKinds = Object.keys(palettes);

export function createChibi(kind, height) {
  const g = geometryFor(kind), kit = loadout[kind];
  const root = new T.Group();
  const rig = new T.Group();
  rig.rotation.y = Math.PI;
  root.add(rig);
  const f = {kind, root, rig, meshes:[], phase:Math.random()*6.28, mounted:!!kit.mounted, polearm:/Blade|Spear|spear|staff/.test(kit.right)};
  let seatY = .17;
  if (kit.mounted) {
    f.mount = new T.Group(); rig.add(f.mount);
    const H = 1.35;
    const steed = mesh(g.horse,f.mount);
    steed.scale.setScalar(H);
    f.legsF = mesh(g.legsF,f.mount,0,.27*H,.17*H); f.legsB = mesh(g.legsB,f.mount,0,.27*H,-.17*H);
    f.legsF.scale.setScalar(H); f.legsB.scale.setScalar(H);
    f.meshes.push(steed,f.legsF,f.legsB);
    seatY = .5*H;
  }
  f.body = new T.Group();
  f.body.position.y = f.baseY = seatY;
  (f.mount || rig).add(f.body);
  f.meshes.push(mesh(g.body,f.body));
  f.head = mesh(g.head,f.body,0,.29,0);
  f.armR = mesh(g.armR,f.body,-.12,.2,0);
  f.armL = mesh(g.armL,f.body,.12,.2,0);
  f.meshes.push(f.head,f.armR,f.armL);
  const hand = armMesh => {
    const node = new T.Group();
    node.position.set(0,-.35,.02);
    armMesh.add(node);
    return node;
  };
  f.handR = hand(f.armR);
  f.handL = hand(f.armL);
  if (g.weaponR) { f.weaponR = mesh(g.weaponR,f.handR); f.meshes.push(f.weaponR); }
  if (g.weaponL) { f.weaponL = mesh(g.weaponL,f.handL); f.meshes.push(f.weaponL); }
  if (g.shield) { f.shield = mesh(g.shield,f.armL,0,-.2,.1); f.meshes.push(f.shield); }
  if (kit.mounted) f.meshes.push(mesh(g.legs,f.body,0,0,0));
  else {
    f.legR = mesh(g.legs,rig,-.075,.17,0);
    f.legL = mesh(g.legs,rig,.075,.17,0);
    f.meshes.push(f.legR,f.legL);
  }
  const natural = kit.mounted ? 1.45 : kind === 'boss' ? 1.12 : kind === 'armor' ? 1.02 : kind === 'liu' ? 1.0 : .95;
  rig.scale.setScalar(height/natural);
  f.scale = height/natural;
  return f;
}

export function setFlash(f, on) {
  if (f.flashing === on) return;
  f.flashing = on;
  for (const m of f.meshes) m.material = on ? flashMaterial : material;
}

const clamp01 = v => v<0?0:v>1?1:v;
const ease = t => 1-(1-t)*(1-t);
const _q = new T.Quaternion();
const _flip = new T.Quaternion().setFromEuler(new T.Euler(Math.PI,0,0));

// 'up' plants a polearm vertically in the fist. 'out' sends it past the hand
// along the swing. 'forward' keeps a sword pointing out of the grip.
function gripWeapon(arm, weapon, mode, yaw=0) {
  if (!weapon) return;
  if (mode === 'up') {
    arm.updateWorldMatrix(true,false);
    weapon.quaternion.copy(arm.getWorldQuaternion(_q).invert());
  } else if (mode === 'out') weapon.quaternion.copy(_flip);
  else weapon.quaternion.setFromEuler(euler.set(0,yaw,0));
}

// state: idle | walk | attack | skill | roar | cheer | hurt | die ; st = seconds in state
export function poseChibi(f, state, st, time) {
  const {body, head, armL, armR, legL, legR, rig} = f;
  const t = time + f.phase;
  body.rotation.set(0,0,0); head.rotation.set(0,0,0);
  let armRestL = f.mounted ? [-.95,.15,.72] : [-.35,.08,.78];
  let armRestR = f.mounted ? [-1.15,-.15,-.78] : [-.5,-.08,-.85];
  armL.rotation.set(...armRestL); armR.rotation.set(...armRestR);
  body.position.y = f.baseY; body.scale.set(1,1,1);
  rig.rotation.set(0,Math.PI,0); rig.position.set(0,0,0);
  if (legL) { legL.rotation.set(0,0,0); legR.rotation.set(0,0,0); }
  if (f.mount) { f.mount.rotation.set(0,0,0); f.mount.position.y = 0; f.legsF.rotation.x = 0; f.legsB.rotation.x = 0; }
  rig.scale.setScalar(f.scale);
  if (state === 'walk') {
    const speed = f.mounted ? 13 : 9.5;
    const s = Math.sin(t*speed);
    if (f.mount) {
      f.legsF.rotation.x = s*.7; f.legsB.rotation.x = -s*.7;
      f.mount.rotation.x = Math.cos(t*speed)*.07;
      f.mount.position.y = Math.abs(s)*.05;
      armL.rotation.x = armRestL[0] + s*.15;
      armR.rotation.x = armRestR[0] - s*.15;
    } else {
      legL.rotation.x = s*.75; legR.rotation.x = -s*.75;
      armL.rotation.x = armRestL[0] - s*.35;
      armR.rotation.x = armRestR[0] + s*.35;
      body.position.y = f.baseY + Math.abs(s)*.035;
      body.rotation.z = s*.07; head.rotation.z = -s*.05;
    }
    head.rotation.x = .06;
  } else if (state === 'idle' || state === 'cheer') {
    const b = Math.sin(t*2.4);
    body.scale.set(1-b*.015,1+b*.02,1-b*.015);
    head.rotation.z = Math.sin(t*1.1)*.06;
    head.rotation.y = Math.sin(t*.6)*.25;
    armL.rotation.x = armRestL[0] + b*.06;
    armR.rotation.x = armRestR[0] - b*.06;
    if (state === 'cheer') {
      const w = Math.sin(st*14);
      armL.rotation.set(-2.5+w*.2,0,.55); armR.rotation.set(-2.5-w*.2,0,-.55);
      body.position.y = f.baseY + Math.abs(Math.sin(st*7))*.08;
    }
  } else if (state === 'attack') {
    const p = clamp01(st/.42);
    const swing = p<.38 ? -2.6*ease(p/.38) : -2.6 + 2.3*ease((p-.38)/.62);
    armR.rotation.x = swing;
    armR.rotation.z = -.25;
    body.rotation.x = p<.38 ? -.1 : .18*Math.sin(Math.PI*clamp01((p-.38)/.62));
    body.rotation.y = p<.38 ? .25*p/.38 : .25 - .55*ease((p-.38)/.62);
    if (legL) { legL.rotation.x = -.3; legR.rotation.x = .25; }
  } else if (state === 'skill') {
    const p = clamp01(st/.7);
    rig.rotation.y = Math.PI + ease(p)*Math.PI*4;
    rig.position.y = Math.sin(Math.PI*p)*.35;
    armR.rotation.set(-1.57,0,-.9); armL.rotation.set(-1.2,0,1);
    rig.scale.setScalar(f.scale*(1+.12*Math.sin(Math.PI*p)));
  } else if (state === 'roar') {
    const p = clamp01(st/.9);
    const k = Math.sin(Math.PI*clamp01(p*1.4));
    armL.rotation.set(-2.4*k,0,.9*k); armR.rotation.set(-2.4*k,0,-.9*k);
    head.rotation.x = -.4*k;
    body.scale.setScalar(1+.12*k + Math.sin(st*40)*.02*k);
  } else if (state === 'hurt') {
    const p = clamp01(st/.22);
    body.rotation.x = -.45*(1-p);
    head.rotation.x = -.3*(1-p);
    body.scale.set(1+.12*(1-p),1-.14*(1-p),1+.12*(1-p));
    armL.rotation.z = .6*(1-p); armR.rotation.z = -.6*(1-p);
  } else if (state === 'die') {
    const p = clamp01(st/.38);
    const bounce = p<1 ? ease(p) : 1;
    rig.rotation.x = -1.45*bounce;
    rig.position.y = Math.sin(Math.PI*p)*.25;
    armL.rotation.set(-2.6,0,.7); armR.rotation.set(-2.6,0,-.7);
    const fade = clamp01((st-.55)/.4);
    rig.scale.setScalar(f.scale*(1-fade*.95));
    rig.position.y -= fade*.2;
  }
  gripWeapon(armR, f.weaponR, 'out');
  gripWeapon(armL, f.weaponL, 'out');
}
