import * as T from 'three';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';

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
  liu:   {skin:0xffe0c4, hair:0x2a221c, robe:0xf2c14a, robe2:0xc89220, trim:0xfff0b0, pants:0xc4922a, shoe:0x8a5a28},
  guan:  {skin:0xe23c34, hair:0x1a1614, robe:0x218a48, robe2:0x145c32, trim:0xf0c14a, pants:0x1a5c38, shoe:0xc9a24a},
  zhang: {skin:0xf0c4a4, hair:0x1a1418, robe:0x3a3028, robe2:0x241c18, trim:0xe8b040, pants:0x2a2420, shoe:0x1a1614},
  normal:{skin:SKIN, hair:0x5a3828, robe:0xd7a15a, robe2:0xb07c38, trim:0xffe14a, pants:0x7a5a38, shoe:0x4a321f},
  fast:  {skin:SKIN, hair:0x4a3024, robe:0xe87440, robe2:0xc45428, trim:0xffe14a, pants:0x8a5430, shoe:0x4a321f},
  armor: {skin:SKIN, hair:0x3a2c28, robe:0xb7c4d4, robe2:0x7d8b9c, trim:0xffd56a, pants:0x5a6270, shoe:0x343840},
  boss:  {skin:0xffe8d0, hair:0xfff6ea, robe:0xffd04a, robe2:0xe09020, trim:0xc44838, pants:0xa86a28, shoe:0x6a401c}
};
const STEEL = 0xdfe8ee, WOOD = 0x8a5a34, GOLD = 0xffcc4d, INK = 0x1c1620, WHITE = 0xffffff, BLUSH = 0xff8f98;

function face(p, {eyes='round', brows=null, mouth='smile', ears=1, beard=null, y=.3, z=.3}={}) {
  const out = [];
  const red = p === palettes.guan;
  for (const s of [-1,1]) {
    out.push(bake(sphere(.05*ears,8,6), p.skin, [s*.26,.24,.02], [0,0,s*.15], [.7,1.05,.55]));
    if (eyes === 'closed') {
      out.push(bake(torus(.046,.011,4,10,Math.PI*.95), INK, [s*.1,y+.01,z+.01]));
    } else {
      const big = eyes === 'wide' ? 1.2 : eyes === 'big' ? 1.12 : 1;
      out.push(bake(sphere(.05*big,10,8), WHITE, [s*.1,y,z], [0,s*.3,0], [.95,1.08,.48]));
      out.push(bake(sphere(.028*big,8,6), INK, [s*.108,y-.004,z+.012], [0,s*.3,0], [.72,1,.42]));
      out.push(bake(sphere(.011,5,4), WHITE, [s*.09,y+.014,z+.02]));
    }
    if (!red) out.push(bake(sphere(.038,8,6), 0xffa8b0, [s*.16,y-.06,z-.02], [0,s*.45,0], [1.1,.5,.28]));
    if (brows === 'angry') out.push(bake(box(.078,.013,.012), red ? 0x4a1814 : INK, [s*.1,y+.062,z+.02], [0,0,s*-.62]));
    else if (brows) out.push(bake(box(.064,.011,.01), INK, [s*.1,y+.058,z+.02], [0,0,s*.2]));
  }
  out.push(bake(sphere(.014,6,5), red ? 0xc42828 : 0xf0a090, [0,y-.04,z+.03], [0,0,0], [.6,.45,.35]));
  if (mouth === 'grin') {
    out.push(bake(sphere(.038,8,6), 0xc45048, [0,y-.09,z+.015], [0,0,0], [1.35,.65,.32]));
    out.push(bake(box(.048,.01,.01), WHITE, [0,y-.078,z+.032]));
  } else if (mouth === 'shout') {
    out.push(bake(sphere(.042,8,6), 0x6a2030, [0,y-.09,z+.016], [0,0,0], [1.1,.85,.38]));
    out.push(bake(box(.046,.01,.01), WHITE, [0,y-.07,z+.034]));
    out.push(bake(box(.036,.008,.008), WHITE, [0,y-.105,z+.03]));
  } else if (mouth === 'smile') {
    out.push(bake(torus(.03,.007,4,10,Math.PI*.75), 0xd2655c, [0,y-.09,z+.016], [0,0,Math.PI]));
  } else {
    out.push(bake(box(.036,.009,.01), red ? 0x8a2820 : 0xd2655c, [0,y-.08,z+.02]));
  }
  if (beard === 'long') {
    out.push(bake(box(.11,.02,.02), INK, [0,y-.07,z+.02]));
    out.push(bake(cone(.05,.42,8), INK, [0,y-.26,z+.01], [Math.PI,0,0]));
  } else if (beard === 'bush') {
    out.push(bake(box(.14,.03,.03), INK, [0,y-.09,z+.025]));
    out.push(bake(sphere(.07,8,6), INK, [0,y-.15,z+.02], [0,0,0], [1.25,.7,.6]));
  }
  return out;
}

function hairCap(p, tilt=-.55, r=.34, theta=1.2) {
  return bake(sphere(r,14,8,0,Math.PI*2,0,theta), p.hair, [0,.32,0], [tilt,0,0]);
}

const headgear = {
  liu: p => [
    bake(sphere(.08,8,6), p.hair, [0,.22,-.2]),
    bake(box(.28,.04,.14), 0xc99218, [0,.42,-.02]),
    bake(box(.2,.08,.09), 0xffe08a, [0,.48,0]),
    bake(box(.06,.08,.04), 0xfff0b0, [0,.56,.02]),
    bake(sphere(.02,6,5), 0x2f9a62, [0,.52,.05]),
    ...[-1,0,1].map(i=>bake(cyl(.006,.006,.1,4), 0xf0c14a, [i*.07,.34,.08])),
    ...[-1,0,1].map(i=>bake(sphere(.012,5,4), i===0?0x2f9a62:0xe24b3b, [i*.07,.28,.08])),
  ],
  guan: p => [
    bake(box(.18,.07,.14), 0x0f5a30, [0,.4,-.04]),
    bake(box(.1,.045,.02), GOLD, [0,.34,.18]),
    bake(sphere(.024,6,5), 0xffe08a, [0,.4,.16]),
    bake(box(.18,.42,.03), 0x146b38, [0,-.02,-.28]),
    bake(box(.12,.22,.02), 0x0f5a30, [0,-.1,-.3]),
  ],
  zhang: p => [
    ...Array.from({length:9},(_,i)=>{
      const a = i/9*Math.PI*2;
      return bake(cone(.042,.26,5), p.hair, [Math.sin(a)*.18,.46,Math.cos(a)*.12], [Math.cos(a)*.5,0,-Math.sin(a)*.7]);
    }),
    bake(cone(.048,.22,5), p.hair, [0,.6,0]),
  ],
  normal: p => [
    hairCap(p,-.5,.3,1.05),
    bake(torus(.36,.06,6,16), p.trim, [0,.36,0], [Math.PI/2+.12,0,0]),
    bake(sphere(.05,6,5), p.trim, [0,.16,-.36]),
  ],
  fast: p => [
    hairCap(p,-.5,.3,1.05),
    bake(cone(.38,.16,12), 0xf6d7a0, [0,.56,0]),
    bake(torus(.32,.016,4,14), 0xd4b070, [0,.5,0], [Math.PI/2,0,0]),
    bake(torus(.34,.03,5,14), p.trim, [0,.36,0], [Math.PI/2+.12,0,0]),
  ],
  armor: p => [
    bake(sphere(.36,14,8,0,Math.PI*2,0,1.05), 0xb7c6d4, [0,.34,0], [-.15,0,0]),
    bake(torus(.34,.03,5,16), p.trim, [0,.4,0], [Math.PI/2+.1,0,0]),
    bake(sphere(.06,8,6), 0xff6a62, [0,.68,0]),
  ],
  boss: p => [
    hairCap(p,-.42,.33,1.15),
    bake(sphere(.35,14,8,0,Math.PI*2,0,.95), p.robe2, [0,.36,-.01], [-.18,0,0]),
    bake(torus(.34,.04,6,18), p.trim, [0,.42,0], [Math.PI/2+.12,0,0]),
    bake(cyl(.13,.19,.24,10), p.trim, [0,.64,-.02]),
    bake(box(.38,.055,.16), p.trim, [0,.76,-.02]),
    // Dual sweeping golden warlord horns / pheasant plumes
    ...[-1,1].map(s => bake(cone(.055,.36,6), p.trim, [s*.24,.76,-.04], [-.25,0,-s*.52])),
    ...[-1,1].map(s => bake(cone(.036,.32,6), p.cape || 0xdc2626, [s*.36,.96,-.1], [-.4,0,-s*.72])),
    bake(sphere(.065,10,8), p.aura || 0xff4d4f, [0,.56,.2]),
  ]
};

const faces = {
  liu:{eyes:'closed', mouth:'grin', ears:1, y:.18, z:.22},
  guan:{eyes:'round', brows:'angry', mouth:'flat', beard:'long', ears:.5, y:.16, z:.22},
  zhang:{eyes:'wide', brows:'angry', mouth:'shout', beard:'bush', ears:.65, y:.16, z:.22},
  normal:{eyes:'round', brows:'angry', mouth:'flat'}, fast:{eyes:'round', brows:'angry', mouth:'smile'},
  armor:{eyes:'round', brows:'angry', mouth:'flat'}, boss:{eyes:'wide', brows:'angry', mouth:'shout', beard:'bush'}
};

// Weapons are gripped at the origin. Polearms and the axe run along +Y so a rest
// pose can stand them upright in the fist; swords and the sabre point along +Z.
const weapons = {
  twinSword: () => [
    bake(cyl(.018,.02,.1,6), 0x6b3a22, [0,.05,0]),
    bake(box(.12,.02,.03), GOLD, [0,.11,0]),
    bake(box(.026,.26,.016), STEEL, [0,.26,0]),
    bake(cone(.018,.08,5), STEEL, [0,.42,0]),
    bake(sphere(.016,6,4), 0xe24b3b, [0,.01,0]),
  ],
  guanBlade: () => [
    bake(cyl(.02,.022,1.15,6), 0x6a3a22, [0,.42,0]),
    bake(torus(.05,.014,4,10), GOLD, [0,.95,0], [Math.PI/2,0,0]),
    bake(crescent(.12,.24,2.2,.024), 0x1f9a52, [.2,.98,0], [0,Math.PI,0]),
    bake(crescent(.08,.14,1.5,.01), GOLD, [.2,.98,.014], [0,Math.PI,0]),
    bake(sphere(.03,6,5), GOLD, [0,.78,.03]),
    bake(cone(.018,.06,5), GOLD, [0,-.18,0], [Math.PI,0,0]),
  ],
  snakeSpear: () => [
    bake(cyl(.018,.02,1.05,6), 0x5a3824, [0,.36,0]),
    bake(torus(.036,.012,4,8), GOLD, [0,.84,0], [Math.PI/2,0,0]),
    bake(cone(.034,.32,5), STEEL, [0,1.08,0]),
    bake(cone(.024,.22,5), STEEL, [.12,.96,0], [0,0,-.75]),
    bake(cone(.024,.22,5), STEEL, [-.12,.96,0], [0,0,.75]),
    bake(sphere(.026,6,5), 0xe24b3b, [0,.8,.02]),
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
    bake(cyl(.022,.026,.96,6), 0x3b2314, [0,.32,0]),
    bake(torus(.06,.016,5,12), GOLD, [0,.76,0], [Math.PI/2,0,0]),
    bake(cone(.055,.32,6), STEEL, [0,.96,0]),
    bake(crescent(.09,.22,2.1,.022), GOLD, [.15,.8,0], [0,Math.PI,0]),
    bake(crescent(.09,.22,2.1,.022), GOLD, [-.15,.8,0], [0,0,0]),
    bake(sphere(.055,10,8), 0xff5a36, [0,.78,.03]),
    bake(cone(.026,.09,5), GOLD, [0,-.18,0], [Math.PI,0,0]),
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
  boss:{right:'staff', robe:'long', armor:true, boss:true}
};

function torso(p, kit) {
  if (p === palettes.liu) return merge([
    bake(cyl(.1,.16,.2,12), 0xf2c14a, [0,.08,0]),
    bake(cyl(.14,.18,.08,12), 0xc08018, [0,-.02,0]),
    bake(torus(.155,.02,5,16), 0x1f7a42, [0,.05,0], [Math.PI/2,0,0]),
    bake(box(.05,.09,.014), 0xfff6d8, [0,.16,.11]),
    ...[-1,1].map(s=>bake(torus(.04,.012,4,10,Math.PI*1.4), 0xa87418, [s*.06,.04,.12], [0,s*.4,s*.8])),
    bake(box(.16,.02,.012), 0xfff0b0, [0,.02,.13]),
  ]);
  if (p === palettes.guan) return merge([
    bake(cyl(.12,.15,.2,12), 0x1c8a46, [0,.08,0]),
    bake(cyl(.14,.17,.08,12), 0x0f5a30, [0,-.02,0]),
    bake(box(.14,.11,.02), 0xe8c56a, [0,.14,.1]),
    bake(box(.08,.06,.016), 0x146b38, [0,.14,.115]),
    bake(torus(.14,.016,4,12), 0xf0c14a, [0,.04,0], [Math.PI/2,0,0]),
    ...[-1,1].map(s=>bake(sphere(.055,8,6), 0xe8c56a, [s*.14,.16,.02])),
    bake(sphere(.03,6,5), 0xffe08a, [0,.04,.12]),
  ]);
  if (p === palettes.zhang) return merge([
    bake(box(.18,.15,.1), 0x3a3028, [0,.1,0]),
    bake(box(.16,.08,.08), 0x1c1612, [0,0,0]),
    bake(torus(.11,.016,4,10), 0xe8b040, [0,.04,0], [Math.PI/2,0,0]),
    bake(sphere(.04,8,6), 0xc9a24a, [0,.04,.08]),
    bake(box(.06,.04,.016), 0xe24b3b, [0,.18,.06]),
    bake(box(.24,.32,.025), 0xc43830, [0,.02,-.12]),
    bake(box(.16,.2,.018), 0xe24b3b, [.04,-.02,-.135]),
  ]);
  const out = [
    bake(cyl(.08,.1,.12,12), p.robe, [0,.12,0]),
    bake(cyl(.1,.15,.1,12), p.robe2, [0,.02,0]),
    bake(torus(.11,.014,4,14), p.trim, [0,.08,0], [Math.PI/2,0,0]),
    bake(sphere(.032,6,5), p.trim, [0,.06,.12]),
  ];
  if (kit.boss) {
    out.push(
      // Broad armored chestplate & golden belt
      bake(box(.24,.18,.14), p.robe, [0,.12,0]),
      bake(box(.14,.11,.03), p.trim, [0,.14,.08]),
      bake(sphere(.045,8,6), p.aura || 0xff4d4f, [0,.14,.1]),
      // Massive spiked warlord shoulder pauldrons
      ...[-1,1].map(s => bake(sphere(.095,10,8), p.trim, [s*.18,.19,0], [0,0,0], [1.15,.85,1.05])),
      ...[-1,1].map(s => bake(cone(.042,.16,5), p.trim, [s*.26,.28,0], [0,0,-s*.72])),
      // Wide flowing imperial cape
      bake(box(.36,.44,.035), p.cape || 0x991b1b, [0,.02,-.15], [.18,0,0]),
      bake(box(.38,.05,.04), p.trim, [0,-.18,-.19], [.18,0,0]),
      // Back warlord halo ring with orbs
      bake(torus(.28,.022,6,18), p.trim, [0,.36,-.16]),
      ...[0,1,2,3,4].map(i => {
        const a = -Math.PI * 0.25 + i * (Math.PI * 0.375);
        return bake(sphere(.04,8,6), p.aura || 0xffd54f, [Math.cos(a)*.29, .36 + Math.sin(a)*.29, -.16]);
      })
    );
  } else if (kit.armor) out.push(bake(cyl(.09,.1,.07,8), 0xd5dee8, [0,.13,.02]));
  return merge(out);
}

// Pivot is the shoulder. The sleeve runs down to one skin hand; weapons are separate.
function arm(p, style) {
  const cloth = style==='gold' ? 0xf2c14a : style==='plate' ? 0x218a48 : style==='dark' ? 0x3a3028 : style==='metal' ? 0xc5d0dc : p.robe;
  const cap = style==='gold' ? 0xffe08a : style==='plate' ? 0xe8c56a : style==='dark' ? 0xc9a24a : style==='metal' ? 0x8e9bab : p.robe2;
  const cuff = style==='gold' ? 0xfff0b0 : style==='dark' ? 0xe8b040 : p.trim;
  return merge([
    bake(sphere(.08,10,8), cap, [0,0,0]),
    bake(cyl(.052,.044,.14,8), cloth, [0,-.08,0]),
    bake(torus(.048,.01,4,8), cuff, [0,-.15,0], [Math.PI/2,0,0]),
    bake(sphere(.058,8,6), p.skin, [0,-.19,.02]),
  ]);
}

function leg(p) {
  return merge([
    bake(cyl(.048,.044,.08,8), p.pants, [0,-.04,0]),
    bake(sphere(.05,6,5), p.shoe, [0,-.1,.04], [0,0,0], [1.1,.6,1.3]),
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

const HERO_SPRITE_KINDS = new Set(['liu', 'guan', 'zhang', 'sunjian', 'zhaoyun', 'huangzhong', 'xingbao', 'zhuge']);
const CHAPTER_TINTS = {
  hj: { robe: 0xd9a14a, robe2: 0xb07828, trim: 0xffe44d, armorRobe: 0x9aa8b8, armorTrim: 0xffd85a, bossRobe: 0xffce38, bossTrim: 0xd4422a },
  td: { robe: 0xb83830, robe2: 0x7d201c, trim: 0xf4c254, armorRobe: 0x6c6670, armorTrim: 0xe64838, bossRobe: 0x8f1d1d, bossTrim: 0xffcf56 },
  qx: { robe: 0x4a7c68, robe2: 0x2e5446, trim: 0xefd07a, armorRobe: 0x7c8e8a, armorTrim: 0xf2c960, bossRobe: 0xc27b28, bossTrim: 0xfff0a0 },
  hz: { robe: 0x3b5998, robe2: 0x253a66, trim: 0xdfe8f6, armorRobe: 0x5c6e8c, armorTrim: 0x9ec5fe, bossRobe: 0x283e75, bossTrim: 0xffd666 },
  yl: { robe: 0xd4522a, robe2: 0x963216, trim: 0xffdf78, armorRobe: 0x8e5642, armorTrim: 0xffa64d, bossRobe: 0xb82424, bossTrim: 0xffe588 },
  bf: { robe: 0x5e548e, robe2: 0x3c3460, trim: 0xe2e8f0, armorRobe: 0x8894a6, armorTrim: 0xc4b5fd, bossRobe: 0x3d2e68, bossTrim: 0xfacc15 }
};
const BOSS_TIERS = {
  t1: { robe: 0xd97706, robe2: 0x92400e, trim: 0xfde047, cape: 0xb91c1c, aura: 0xff9f1c },
  t2: { robe: 0x6d28d9, robe2: 0x3b0764, trim: 0xfde047, cape: 0x581c87, aura: 0xc084fc },
  t3: { robe: 0xb91c1c, robe2: 0x450a0a, trim: 0xfbbf24, cape: 0x7f1d1d, aura: 0xf43f5e },
  t4: { robe: 0x1e1b2e, robe2: 0x0f0d1a, trim: 0xfacc15, cape: 0x581c87, aura: 0xe879f9 }
};
function parseEnemyKind(kind) {
  if (!kind || !kind.includes('-')) return { prefix: 'hj', role: kind, tier: '' };
  const parts = kind.split('-');
  const prefix = CHAPTER_TINTS[parts[0]] ? parts[0] : 'hj';
  return { prefix, role: parts[1] || 'normal', tier: parts[2] || '' };
}
function paletteFor(kind) {
  if (palettes[kind]) return palettes[kind];
  const { prefix, role, tier } = parseEnemyKind(kind);
  const baseRole = role === 'elite' ? 'armor' : (palettes[role] ? role : 'normal');
  const base = palettes[baseRole];
  if (role === 'boss' && BOSS_TIERS[tier]) {
    const bt = BOSS_TIERS[tier];
    return { ...base, robe: bt.robe, robe2: bt.robe2, trim: bt.trim, cape: bt.cape, aura: bt.aura };
  }
  const tint = CHAPTER_TINTS[prefix];
  if (!tint) return base;
  if (role === 'boss') return { ...base, robe: tint.bossRobe, robe2: tint.robe2, trim: tint.bossTrim, cape: 0x991b1b, aura: 0xff7b29 };
  if (role === 'armor' || role === 'elite') return { ...base, robe: tint.armorRobe, robe2: base.robe2, trim: role === 'elite' ? 0xffd84a : tint.armorTrim };
  if (role === 'fast') return { ...base, robe: tint.robe, robe2: tint.robe2, trim: tint.trim };
  return { ...base, robe: tint.robe, robe2: tint.robe2, trim: tint.trim };
}

const cache = new Map();
function geometryFor(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const { role } = parseEnemyKind(kind);
  const baseRole = role === 'elite' ? 'armor' : (loadout[role] ? role : 'normal');
  const p = paletteFor(kind), kit = loadout[baseRole];
  const shell = kind === 'liu' ? [
    bake(sphere(.22,16,12), p.hair, [0,.22,-.04], [0,0,0], [1.05,.95,.9]),
    bake(sphere(.16,16,12), p.skin, [0,.16,.1]),
  ] : kind === 'guan' ? [
    bake(sphere(.22,16,12), 0x146b38, [0,.24,-.02], [-.15,0,0], [1.05,.95,.88]),
    bake(sphere(.16,16,12), p.skin, [0,.15,.1]),
  ] : kind === 'zhang' ? [
    bake(sphere(.2,16,12), p.hair, [0,.24,-.02]),
    bake(sphere(.15,16,12), p.skin, [0,.15,.1]),
  ] : [
    bake(sphere(.32,18,14), p.skin, [0,.28,0], [0,0,0], [1.05,.98,1]),
  ];
  const extraHead = role === 'elite' ? [
    bake(cone(.05,.24,6), GOLD, [-.16,.66,.02], [0,0,.42]),
    bake(cone(.05,.24,6), GOLD, [.16,.66,.02], [0,0,-.42]),
  ] : [];
  const head = merge([
    ...shell,
    ...face(p, faces[baseRole]),
    ...headgear[baseRole](p),
    ...extraHead,
  ]);
  const set = {
    head, body:torso(p,kit),
    armR:arm(p, kind==='liu'?'gold':kind==='guan'?'plate':kind==='zhang'?'dark':(baseRole==='armor')?'metal':'cloth'),
    armL:arm(p, kind==='liu'?'gold':kind==='guan'?'plate':kind==='zhang'?'dark':(baseRole==='armor')?'metal':'cloth'),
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

let heroSprites = null;
export function setHeroSprites(maps) { heroSprites = maps; }

function createHeroSprite(kind, height) {
  const maps = heroSprites[kind];
  const img = maps.front.image;
  const aspect = img && img.height ? img.width / img.height : .72;
  const mat = new T.MeshBasicMaterial({map:maps.front, transparent:true, alphaTest:.18, depthWrite:true, side:T.DoubleSide});
  const sprite = new T.Mesh(new T.PlaneGeometry(height*aspect, height), mat);
  sprite.position.y = height/2;
  const anim = new T.Group();
  anim.add(sprite);
  const billboard = new T.Group();
  billboard.add(anim);
  const root = new T.Group();
  root.add(billboard);
  return {kind, root, billboard, anim, sprite, maps, baseAspect:aspect, meshes:[sprite], phase:Math.random()*6.28, scale:1, mounted:false, viewKey:''};
}

export function faceHeroSprite(f, camera, placement) {
  if (!f.sprite) return;
  f.root.updateWorldMatrix(true, false);
  f.root.getWorldQuaternion(_parentQ);
  (f.billboard || f.sprite).quaternion.copy(_parentQ).invert().multiply(camera.quaternion);
  const toCam = Math.atan2(camera.position.x-placement.position.x, camera.position.z-placement.position.z);
  let rel = toCam - (placement.rotation.y + Math.PI);
  while (rel > Math.PI) rel -= Math.PI*2;
  while (rel < -Math.PI) rel += Math.PI*2;
  const abs = Math.abs(rel);
  const painted = !!(f.maps && f.maps.side && f.maps.back);
  const view = painted ? (abs < .85 ? 'front' : abs > 2.25 ? 'back' : 'side') : 'front';
  // Side PNGs are painted facing left; flip horizontally when moving/facing right (rel < 0).
  const flip = painted ? view === 'side' && rel < 0 : rel < 0;
  const key = view + (flip ? '1' : '0');
  if (f.viewKey === key) return;
  f.viewKey = key;
  const map = f.maps[view];
  f.sprite.material.map = map;
  f.sprite.material.needsUpdate = true;
  const aspect = map.image && map.image.height ? map.image.width/map.image.height : f.baseAspect;
  f.sprite.scale.x = (flip ? -1 : 1) * aspect / f.baseAspect;
}

export function createChibi(kind, height) {
  if (HERO_SPRITE_KINDS.has(kind) && heroSprites && heroSprites[kind]) return createHeroSprite(kind, height);
  const { role } = parseEnemyKind(kind);
  const baseRole = role === 'elite' ? 'armor' : (loadout[role] ? role : 'normal');
  const g = geometryFor(kind), kit = loadout[baseRole];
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
  f.head = mesh(g.head,f.body,0,.16,0);
  f.armR = mesh(g.armR,f.body,-.1,.1,0);
  f.armL = mesh(g.armL,f.body,.1,.1,0);
  f.meshes.push(f.head,f.armR,f.armL);
  const hand = armMesh => {
    const node = new T.Group();
    node.position.set(0,-.19,.02);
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
  if (baseRole === 'boss') {
    const pBoss = paletteFor(kind);
    const auraMat = new T.MeshBasicMaterial({ color: pBoss.aura || 0xff9f1c, transparent: true, opacity: .68, depthWrite: false, side: T.DoubleSide });
    const auraRing = new T.Mesh(new T.RingGeometry(.38, .54, 32), auraMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = .04;
    rig.add(auraRing);
    f.bossAura = auraRing;
  }
  const natural = kit.mounted ? 3.05 : baseRole === 'boss' ? 1.88 : baseRole === 'armor' ? 2.28 : 2.35;
  rig.scale.setScalar(height/natural);
  f.scale = height/natural;
  return f;
}

export function setFlash(f, on) {
  if (f.flashing === on) return;
  f.flashing = on;
  if (f.sprite) {
    f.sprite.material.color.setHex(on ? 0xfff4f4 : 0xffffff);
    return;
  }
  for (const m of f.meshes) m.material = on ? flashMaterial : material;
}

const clamp01 = v => v<0?0:v>1?1:v;
const ease = t => 1-(1-t)*(1-t);
const _q = new T.Quaternion();
const _parentQ = new T.Quaternion();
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
  if (f.sprite) {
    const height = f.sprite.geometry.parameters.height;
    let bob = 0, tilt = 0, sx = 1, sy = 1;
    f.sprite.material.opacity = 1;
    if (f.bossAura) {
    f.bossAura.rotation.z = t * 1.8;
    const pulse = 1 + Math.sin(t * 5.2) * .12;
    f.bossAura.scale.set(pulse, pulse, 1);
  }
  if (state === 'walk') {
      const freq = /fast/.test(f.kind) ? 14.5 : 11.5;
      const s = Math.sin((time + f.phase) * freq);
      const hop = Math.abs(s);
      bob = hop * .17;
      tilt = s * .14;
      sy = 1 + (hop - .5) * .14;
      sx = 1 / Math.sqrt(sy);
    } else if (state === 'die') {
      const p = clamp01(st / .42);
      sy = 1 - p * .82;
      tilt = p * .85;
      f.sprite.material.opacity = 1 - p;
    } else if (state === 'hurt') {
      sy = .84;
      sx = 1.15;
      tilt = -.14;
    } else if (state === 'attack' || state === 'skill' || state === 'roar') {
      const k = Math.sin(Math.min(1, st / .38) * Math.PI);
      bob = k * .18;
      tilt = k * .2;
      sy = 1 + k * .08;
      sx = 1 / Math.sqrt(sy);
    } else if (state === 'cheer') {
      const k = Math.abs(Math.sin(st * 9));
      bob = k * .14;
      tilt = Math.sin(st * 9) * .1;
    } else {
      const b = Math.sin((time + f.phase) * 2.6);
      sy = 1 + b * .035;
      sx = 1 / Math.sqrt(sy);
    }
    if (f.anim) {
      f.anim.position.y = bob;
      f.anim.rotation.z = tilt;
      f.anim.scale.set(sx, sy, 1);
      f.sprite.position.y = height / 2;
      f.sprite.scale.y = 1;
    } else {
      f.sprite.scale.y = sy;
      f.sprite.position.y = height / 2 * sy + bob;
    }
    return;
  }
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
  if (f.bossAura) {
    f.bossAura.rotation.z = t * 1.8;
    const pulse = 1 + Math.sin(t * 5.2) * .12;
    f.bossAura.scale.set(pulse, pulse, 1);
  }
  if (state === 'walk') {
    const speed = f.mounted ? 14.5 : 11.5;
    const s = Math.sin(t*speed);
    if (f.mount) {
      f.legsF.rotation.x = s*.85; f.legsB.rotation.x = -s*.85;
      f.mount.rotation.x = Math.cos(t*speed)*.11;
      f.mount.position.y = Math.abs(s)*.08;
      armL.rotation.x = armRestL[0] + s*.22;
      armR.rotation.x = armRestR[0] - s*.25;
      body.rotation.x = .08;
    } else {
      legL.rotation.x = s*.98; legR.rotation.x = -s*.98;
      armL.rotation.x = armRestL[0] - s*.55;
      armR.rotation.x = armRestR[0] + s*.55;
      body.position.y = f.baseY + Math.abs(s)*.068;
      body.rotation.x = .14;
      body.rotation.z = s*.09; head.rotation.z = -s*.06;
    }
    head.rotation.x = -.14;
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
  let gripR = 'out', gripL = 'out';
  if (state === 'idle' || state === 'walk') {
    if (f.kind === 'liu') {
      armL.rotation.set(-.45,.12,.72);
      armR.rotation.set(-.5,-.12,-.72);
      gripR = gripL = 'up';
    } else if (f.kind === 'guan') {
      armR.rotation.set(-.35,-.1,-.85);
      armL.rotation.set(-.3,.08,.7);
      gripR = 'up';
    } else if (f.kind === 'zhang') {
      armR.rotation.set(-.4,-.08,-.8);
      armL.rotation.set(-.28,.1,.65);
      gripR = 'up';
    }
  }
  gripWeapon(armR, f.weaponR, gripR);
  gripWeapon(armL, f.weaponL, gripL);
}
