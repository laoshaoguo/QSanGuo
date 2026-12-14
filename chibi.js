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

const SKIN = 0xffe0c4;
const palettes = {
  liu:   {skin:SKIN, hair:0x241e28, robe:0x4c92e4, robe2:0x2f66b4, trim:0xffd56a, pants:0x2d5284, shoe:0x243044},
  guan:  {skin:0xf07858, hair:0x1a161c, robe:0x3cbe78, robe2:0x1f8a52, trim:0xffd56a, pants:0x1d6844, shoe:0x243028},
  zhang: {skin:0xf6c7a4, hair:0x1a1520, robe:0x7a58a4, robe2:0x4a346c, trim:0xf25a48, pants:0x3a314c, shoe:0x2a2434},
  normal:{skin:SKIN, hair:0x5a3828, robe:0xd7a15a, robe2:0xb07c38, trim:0xffe14a, pants:0x7a5a38, shoe:0x4a321f},
  fast:  {skin:SKIN, hair:0x4a3024, robe:0xe87440, robe2:0xc45428, trim:0xffe14a, pants:0x8a5430, shoe:0x4a321f},
  armor: {skin:SKIN, hair:0x3a2c28, robe:0xb7c4d4, robe2:0x7d8b9c, trim:0xffd56a, pants:0x5a6270, shoe:0x343840},
  boss:  {skin:0xffe8d0, hair:0xfff6ea, robe:0xffd04a, robe2:0xe09020, trim:0xc44838, pants:0xa86a28, shoe:0x6a401c}
};
const STEEL = 0xdfe8ee, WOOD = 0x8a5a34, GOLD = 0xffcc4d, INK = 0x1c1620, WHITE = 0xffffff, BLUSH = 0xff8f98;

function face(p, {eyes='round', brows=null, mouth='smile', ears=1}={}) {
  const out = [];
  const y = .25, z = .232;
  for (const s of [-1,1]) {
    out.push(bake(sphere(.05*ears,8,6), p.skin, [s*.23,.2,.02], [0,0,s*.25], [.62,1,.5]));
    if (eyes === 'slit') {
      out.push(bake(torus(.042,.011,4,10,Math.PI*.85), INK, [s*.09,y+.01,z], [0,0,s*-.2]));
      out.push(bake(sphere(.012,5,4), WHITE, [s*.07,y+.02,z+.02]));
    } else if (eyes === 'happy') {
      out.push(bake(torus(.036,.011,4,10,Math.PI), INK, [s*.09,y,z]));
    } else {
      const big = eyes === 'big' ? 1.4 : 1.18;
      out.push(bake(sphere(.058*big,10,8), WHITE, [s*.09,y,z-.01], [0,s*.45,0], [.9,1.08,.42]));
      out.push(bake(sphere(.036*big,8,6), INK, [s*.096,y-.006,z+.006], [0,s*.45,0], [.72,1.05,.38]));
      out.push(bake(sphere(.014*big,6,4), WHITE, [s*.08,y+.018,z+.02]));
    }
    out.push(bake(sphere(.042,8,6), BLUSH, [s*.155,y-.07,z-.04], [0,s*.55,0], [1.15,.5,.28]));
    if (brows) out.push(bake(box(.078,.014,.014), INK, [s*.09,y+.062,z+.01], [0,0,s*(brows==='angry'?-.48:.26)]));
  }
  out.push(bake(sphere(.016,6,5), 0xee9d90, [0,y-.04,z+.02], [0,0,0], [.7,.55,.45]));
  if (mouth === 'smile') out.push(bake(torus(.028,.007,4,10,Math.PI*.8), 0xd2655c, [0,y-.095,z+.012], [0,0,Math.PI]));
  else if (mouth === 'shout') out.push(bake(sphere(.022,8,6), 0xd2655c, [0,y-.09,z+.012], [0,0,0], [1.15,.75,.4]));
  else out.push(bake(box(.04,.01,.012), 0xd2655c, [0,y-.09,z+.014]));
  return out;
}

function hairCap(p, tilt=-.6, r=.262, theta=1.35) {
  return bake(sphere(r,14,8,0,Math.PI*2,0,theta), p.hair, [0,.22,0], [tilt,0,0]);
}

const headgear = {
  liu: p => [
    hairCap(p,-.7,.25,1.2),
    bake(cyl(.16,.18,.06,14), 0x2a4e86, [0,.4,-.02]),
    bake(box(.34,.03,.16), 0x1c3a68, [0,.44,-.02]),
    bake(box(.22,.018,.1), GOLD, [0,.45,.02]),
    ...[-1,1].map(s=>bake(cyl(.01,.01,.1,5), GOLD, [s*.12,.36,.1])),
    ...[-1,1].map(s=>bake(sphere(.02,6,5), 0xff5a5a, [s*.12,.3,.1])),
  ],
  guan: p => [
    bake(sphere(.26,14,8,0,Math.PI*2,0,1.25), 0x2faf6a, [0,.24,-.02], [-.35,0,0]),
    bake(sphere(.045,8,6), 0xffe07a, [0,.4,.12]),
    bake(cone(.045,.16,6), INK, [0,.08,.22], [1.15,0,0]),
    bake(cone(.05,.26,6), INK, [0,-.02,.16], [2.5,0,0]),
    ...[-1,1].map(s=>bake(cone(.028,.2,5), INK, [s*.045,.02,.18], [2.3,0,s*.35])),
  ],
  zhang: p => [
    hairCap(p,-.4,.26,1.35),
    bake(sphere(.075,8,6), p.hair, [0,.46,-.02]),
    bake(torus(.07,.016,4,10), p.trim, [0,.4,-.02], [Math.PI/2,0,0]),
    bake(sphere(.1,10,8), p.hair, [0,.06,.18], [0,0,0], [1.15,.7,.55]),
    ...[-1,0,1].map(i=>bake(cone(.028,.08,5), p.hair, [i*.045,.02,.22], [2.5,0,i*.2])),
  ],
  normal: p => [
    hairCap(p,-.55,.24,1.15),
    bake(torus(.27,.05,6,16), p.trim, [0,.28,0], [Math.PI/2+.15,0,0]),
    bake(box(.08,.16,.02), p.trim, [0,.16,-.28]),
    bake(sphere(.04,6,5), p.trim, [0,.08,-.3]),
  ],
  fast: p => [
    hairCap(p,-.55,.24,1.15),
    bake(cone(.32,.14,12), 0xf0d090, [0,.44,0]),
    bake(torus(.26,.014,4,14), 0xc4a060, [0,.38,0], [Math.PI/2,0,0]),
    bake(torus(.25,.028,5,14), p.trim, [0,.28,0], [Math.PI/2+.15,0,0]),
  ],
  armor: p => [
    bake(sphere(.27,14,8,0,Math.PI*2,0,1.15), 0x9aa8b8, [0,.24,0], [-.2,0,0]),
    bake(torus(.26,.028,5,16), p.trim, [0,.3,0], [Math.PI/2+.15,0,0]),
    bake(cone(.04,.18,6), 0xe24b3b, [0,.52,0]),
    bake(sphere(.045,8,6), 0xe24b3b, [0,.6,-.02]),
    ...[-1,1].map(s=>bake(box(.04,.1,.08), 0x7e8b9a, [s*.22,.16,.04])),
  ],
  boss: p => [
    hairCap(p,-.5,.25,1.2),
    bake(cyl(.1,.14,.22,10), 0xffe14a, [0,.48,-.02]),
    bake(box(.28,.04,.14), 0xffe14a, [0,.58,-.02]),
    bake(sphere(.035,8,6), 0xe24b3b, [0,.46,.12]),
    bake(cone(.07,.24,6), p.hair, [0,.02,.2], [2.6,0,0]),
  ]
};

const faces = {
  liu:{eyes:'big', mouth:'smile', ears:1.45}, guan:{eyes:'slit', brows:'calm', mouth:'smile'}, zhang:{eyes:'big', brows:'angry', mouth:'shout'},
  normal:{eyes:'round', brows:'angry', mouth:'flat'}, fast:{eyes:'round', brows:'angry', mouth:'smile'},
  armor:{eyes:'round', brows:'angry', mouth:'flat'}, boss:{eyes:'slit', brows:'angry', mouth:'flat'}
};

// Weapons are gripped at the origin. Polearms and the axe run along +Y so a rest
// pose can stand them upright in the fist; swords and the sabre point along +Z.
const weapons = {
  twinSword: () => [
    bake(cyl(.016,.018,.08,6), 0x6b3a22, [0,.04,0]),
    bake(box(.1,.018,.026), GOLD, [0,.09,0]),
    bake(box(.022,.2,.014), STEEL, [0,.2,0]),
    bake(cone(.016,.07,5), STEEL, [0,.32,0]),
    bake(sphere(.014,6,4), 0xe24b3b, [0,.01,0]),
  ],
  guanBlade: () => [
    bake(cyl(.018,.02,.7,6), 0x6a3a22, [0,.22,0]),
    bake(torus(.04,.012,4,10), GOLD, [0,.54,0], [Math.PI/2,0,0]),
    bake(crescent(.1,.18,2.2,.02), STEEL, [.1,.56,0], [0,Math.PI,0]),
    bake(crescent(.07,.11,1.5,.012), 0x3cbe78, [.1,.56,.012], [0,Math.PI,0]),
    bake(sphere(.026,6,5), 0xe0453a, [0,.36,.04]),
    bake(cone(.016,.05,5), GOLD, [0,-.16,0], [Math.PI,0,0]),
  ],
  snakeSpear: () => [
    bake(cyl(.014,.016,.62,6), 0x6a4228, [0,.18,0]),
    bake(torus(.022,.008,4,8), GOLD, [0,.46,0], [Math.PI/2,0,0]),
    ...[0,1,2,3].map(i=>bake(cyl(.01,.016,.08,5), STEEL, [Math.sin(i*1.15)*.028,.5+i*.06,0], [0,0,Math.sin(i*1.2)*.4])),
    bake(cone(.022,.1,5), STEEL, [0,.76,0]),
    bake(sphere(.02,6,5), 0xe24b3b, [0,.42,.03]),
  ],
  spear: () => [
    bake(cyl(.012,.014,.56,6), WOOD, [0,.16,0]),
    bake(cone(.026,.16,5), STEEL, [0,.5,0]),
    bake(cone(.01,.14,4), STEEL, [0,.5,0], [0,0,0], [2.2,1,.35]),
    bake(sphere(.018,6,5), GOLD, [0,.38,0]),
  ],
  sabre: () => [
    bake(cyl(.016,.018,.07,6), WOOD, [0,.035,0]),
    bake(box(.08,.016,.02), GOLD, [0,.08,0]),
    bake(crescent(.05,.09,1.7,.014), STEEL, [.03,.22,0], [0,0,-.35]),
  ],
  axe: () => [
    bake(cyl(.016,.018,.32,6), WOOD, [0,.1,0]),
    bake(crescent(.06,.13,2.1,.018), STEEL, [.07,.28,0], [0,Math.PI,0]),
    bake(sphere(.016,6,4), GOLD, [0,.28,0]),
  ],
  staff: () => [
    bake(cyl(.016,.018,.64,6), 0x6b3f22, [0,.18,0]),
    bake(torus(.05,.012,5,12), GOLD, [0,.52,0]),
    bake(sphere(.038,10,8), 0xfff2a0, [0,.52,0]),
    ...[-1,1].map(s=>bake(box(.03,.1,.008), 0xfff6c0, [s*.055,.4,0], [0,0,s*.25])),
  ],
  shield: () => [
    bake(cyl(.12,.12,.028,16), 0xc44838, [0,0,0], [Math.PI/2,0,0]),
    bake(torus(.112,.014,4,16), GOLD, [0,0,.018]),
    bake(sphere(.035,8,6), GOLD, [0,0,.02], [0,0,0], [1,.85,.4]),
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
    bake(cyl(.1,.13,.2,12), p.robe, [0,.18,0]),
    bake(cyl(.14,.2,.16,12), p.robe2, [0,.04,0]),
    bake(torus(.145,.016,4,14), p.trim, [0,.12,0], [Math.PI/2,0,0]),
    bake(torus(.095,.018,4,12), p.robe, [0,.28,0], [Math.PI/2,0,0]),
    bake(box(.04,.1,.012), p.trim, [0,.18,.125]),
    bake(sphere(.028,6,5), p.trim, [0,.1,.145]),
  ];
  if (kit.armor) out.push(bake(cyl(.115,.13,.1,8), 0xd5dee8, [0,.2,.02]));
  if (p === palettes.liu) out.push(bake(box(.04,.045,.012), 0xfff0b8, [0,.16,.13]));
  return merge(out);
}

// Pivot is the shoulder. The sleeve runs down to one skin hand; weapons are separate.
function arm(p, metal) {
  const cloth = metal ? 0xc5d0dc : p.robe;
  const cap = metal ? 0x8e9bab : p.robe2;
  return merge([
    bake(sphere(.1,10,8), cap, [0,.01,0]),
    bake(cyl(.074,.052,.2,8), cloth, [0,-.11,0]),
    bake(torus(.055,.012,4,8), p.trim, [0,-.22,0], [Math.PI/2,0,0]),
    bake(sphere(.064,8,6), p.skin, [0,-.34,.02]),
  ]);
}

function leg(p) {
  return merge([
    bake(cyl(.05,.046,.12,8), p.pants, [0,-.06,0]),
    bake(cyl(.058,.066,.05,8), p.shoe, [0,-.14,.02]),
    bake(sphere(.038,6,5), p.shoe, [0,-.15,.07], [0,0,0], [1.15,.55,1.35]),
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
      bake(sphere(.11,10,8), brown, [0,.62,.34], [0,0,0], [.85,.9,1.15]),
      bake(sphere(.07,8,6), cream, [0,.58,.46], [0,0,0], [.95,.8,.85]),
      ...[-1,1].map(s=>bake(sphere(.028,6,5), INK, [s*.05,.66,.46])),
      ...[-1,1].map(s=>bake(sphere(.012,5,4), WHITE, [s*.042,.67,.5])),
      ...[-1,1].map(s=>bake(cone(.028,.07,5), brown, [s*.04,.74,.32])),
      bake(box(.04,.18,.2), dark, [0,.6,.2], [-.5,0,0]),
      bake(cone(.06,.25,6), dark, [0,.33,-.3], [-2.2,0,0]),
      bake(cyl(.19,.19,.06,12), 0xe24b3b, [0,.5,-.02], [0,0,0], [1,1,1.3]),
    ]),
    legs: z => merge([-1,1].map(s=>bake(cyl(.04,.035,.24,6), brown, [s*.09,-.12,z]))
      .concat([-1,1].map(s=>bake(cyl(.045,.045,.04,6), dark, [s*.09,-.25,z]))))
  };
}

const material = new T.MeshToonMaterial({vertexColors:true, gradientMap:(()=>{
  const tex = new T.DataTexture(new Uint8Array([168,214,255]),3,1,T.RedFormat);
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
  body.rotation.set(0,0,0); head.rotation.set(-.24,0,0);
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
    head.rotation.x = -.16;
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
