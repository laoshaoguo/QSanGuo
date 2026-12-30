import * as T from 'three';

// Pooled, allocation-free battlefield effects. All particles of one blend mode share one
// THREE.Points draw call; rings, slashes and pillars come from small fixed pools.

const rgb = hex => [(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255];
const rand = (a,b) => a+Math.random()*(b-a);
const easeOut = t => 1-(1-t)*(1-t);

const pointVertex = `
attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
uniform float uScale;
varying vec3 vColor; varying float vAlpha;
void main(){
  vColor=aColor; vAlpha=aAlpha;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  gl_PointSize=max(1.0,aSize*uScale/-mv.z);
  gl_Position=projectionMatrix*mv;
}`;
const glowFragment = `
varying vec3 vColor; varying float vAlpha;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0; float d=dot(c,c);
  if(d>1.0) discard;
  float a=(1.0-d); a*=a;
  gl_FragColor=vec4(vColor+vec3(pow(1.0-d,8.0))*0.8,a*vAlpha);
}`;
const softFragment = `
varying vec3 vColor; varying float vAlpha;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0; float d=dot(c,c);
  if(d>1.0) discard;
  gl_FragColor=vec4(vColor*(1.0-d*0.25),(1.0-smoothstep(0.45,1.0,d))*vAlpha);
}`;

class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0;
    const f = () => new Float32Array(cap);
    Object.assign(this,{px:f(),py:f(),pz:f(),vx:f(),vy:f(),vz:f(),life:f(),max:f(),s0:f(),s1:f(),cr:f(),cg:f(),cb:f(),a0:f(),grav:f(),drag:f(),wob:f()});
    const g = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
    this.col = new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
    this.size = new T.BufferAttribute(new Float32Array(cap),1).setUsage(T.DynamicDrawUsage);
    this.alpha = new T.BufferAttribute(new Float32Array(cap),1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',this.pos); g.setAttribute('aColor',this.col);
    g.setAttribute('aSize',this.size); g.setAttribute('aAlpha',this.alpha);
    g.setDrawRange(0,0);
    this.material = new T.ShaderMaterial({
      uniforms:{uScale:{value:400}}, vertexShader:pointVertex,
      fragmentShader:additive ? glowFragment : softFragment,
      transparent:true, depthWrite:false, blending:additive ? T.AdditiveBlending : T.NormalBlending
    });
    this.points = new T.Points(g,this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
  }
  spawn(x,y,z,vx,vy,vz,life,s0,s1,hex,alpha=1,grav=0,drag=0,wob=0) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(Math.random()*this.cap);
    else this.n++;
    const [r,g,b] = typeof hex === 'number' ? rgb(hex) : hex;
    this.px[i]=x; this.py[i]=y; this.pz[i]=z; this.vx[i]=vx; this.vy[i]=vy; this.vz[i]=vz;
    this.life[i]=life; this.max[i]=life; this.s0[i]=s0; this.s1[i]=s1;
    this.cr[i]=r; this.cg[i]=g; this.cb[i]=b; this.a0[i]=alpha; this.grav[i]=grav; this.drag[i]=drag; this.wob[i]=wob;
  }
  kill(i) {
    const j = --this.n;
    for (const k of ['px','py','pz','vx','vy','vz','life','max','s0','s1','cr','cg','cb','a0','grav','drag','wob']) this[k][i] = this[k][j];
  }
  update(dt, time) {
    const P = this.pos.array, C = this.col.array, S = this.size.array, A = this.alpha.array;
    for (let i=0;i<this.n;) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); continue; }
      const k = Math.max(0,1-this.drag[i]*dt);
      this.vx[i] *= k; this.vz[i] *= k; this.vy[i] = this.vy[i]*k - this.grav[i]*dt;
      if (this.wob[i]) { this.vx[i] += Math.sin(time*2.3+i)*this.wob[i]*dt; this.vz[i] += Math.cos(time*1.7+i*1.3)*this.wob[i]*dt; }
      this.px[i] += this.vx[i]*dt; this.py[i] += this.vy[i]*dt; this.pz[i] += this.vz[i]*dt;
      if (this.py[i] < .03 && this.grav[i] > 0) { this.py[i] = .03; this.vy[i] *= -.35; this.vx[i] *= .6; this.vz[i] *= .6; }
      const p = 1-this.life[i]/this.max[i];
      P[i*3]=this.px[i]; P[i*3+1]=this.py[i]; P[i*3+2]=this.pz[i];
      C[i*3]=this.cr[i]; C[i*3+1]=this.cg[i]; C[i*3+2]=this.cb[i];
      S[i] = this.s0[i] + (this.s1[i]-this.s0[i])*p;
      A[i] = this.a0[i] * (p < .12 ? p/.12 : 1-(p-.12)/.88);
      i++;
    }
    this.points.geometry.setDrawRange(0,this.n);
    for (const a of [this.pos,this.col,this.size,this.alpha]) a.needsUpdate = true;
  }
}

const ringMaterial = () => new T.ShaderMaterial({
  uniforms:{uColor:{value:new T.Vector3(1,1,1)},uAlpha:{value:1},uInner:{value:.9},uWidth:{value:.1},uFill:{value:0}},
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:`uniform vec3 uColor; uniform float uAlpha,uInner,uWidth,uFill; varying vec2 vUv;
  void main(){ vec2 c=vUv*2.0-1.0; float r=length(c); if(r>1.0) discard;
    float ring=1.0-smoothstep(0.0,uWidth,abs(r-uInner));
    float glow=pow(max(0.0,1.0-r),2.0)*uFill;
    float a=max(ring,glow)*uAlpha;
    gl_FragColor=vec4(uColor+vec3(ring*ring*0.35),a); }`,
  transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide
});

function arcGeometry(arc, inner, segments=36) {
  const pos = [], uv = [], index = [];
  for (let i=0;i<=segments;i++) {
    const t = i/segments, a = t*arc;
    for (const [r,v] of [[inner,0],[1,1]]) { pos.push(Math.cos(a)*r,0,-Math.sin(a)*r); uv.push(t,v); }
    if (i) { const k = i*2; index.push(k-2,k-1,k, k-1,k+1,k); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  return g;
}
const slashMaterial = () => new T.ShaderMaterial({
  uniforms:{uColor:{value:new T.Vector3(.3,1,.6)},uAlpha:{value:1}},
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:`uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv;
  void main(){ float head=smoothstep(0.0,0.85,vUv.x)*(1.0-smoothstep(0.93,1.0,vUv.x));
    float edge=pow(vUv.y,3.0);
    vec3 col=mix(uColor,vec3(1.0),pow(vUv.y,10.0)*head);
    gl_FragColor=vec4(col,(edge*0.85+0.15)*head*uAlpha); }`,
  transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide
});
const pillarMaterial = () => new T.ShaderMaterial({
  uniforms:{uColor:{value:new T.Vector3(.4,1,.7)},uAlpha:{value:1},uTime:{value:0}},
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:`uniform vec3 uColor; uniform float uAlpha,uTime; varying vec2 vUv;
  void main(){ float streak=0.6+0.4*sin(vUv.x*62.83+uTime*9.0);
    float a=pow(1.0-vUv.y,1.6)*streak*uAlpha;
    gl_FragColor=vec4(uColor+vec3(0.25)*(1.0-vUv.y),a); }`,
  transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide
});

class Pool {
  constructor(n, make, parent) {
    this.items = Array.from({length:n},()=>{ const m = make(); m.visible = false; parent.add(m); return {mesh:m,life:0,max:1}; });
  }
  take() {
    let best = this.items[0];
    for (const it of this.items) { if (it.life <= 0) return it; if (it.life < best.life) best = it; }
    return best;
  }
}

export class Effects {
  constructor(scene, {quality='high'}={}) {
    this.group = new T.Group();
    scene.add(this.group);
    this.setQuality(quality);
    this.glow = new Particles(1100,true);
    this.soft = new Particles(700,false);
    this.group.add(this.glow.points,this.soft.points);
    const plane = new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
    this.rings = new Pool(18,()=>{ const m = new T.Mesh(plane,ringMaterial()); m.renderOrder = 10; return m; },this.group);
    const arc = arcGeometry(2.7,.62);
    this.slashes = new Pool(5,()=>{ const m = new T.Mesh(arc,slashMaterial()); m.renderOrder = 13; return m; },this.group);
    const tube = new T.CylinderGeometry(1,1,1,20,1,true).translate(0,.5,0);
    this.pillars = new Pool(4,()=>{ const m = new T.Mesh(tube,pillarMaterial()); m.renderOrder = 13; return m; },this.group);
    this.trauma = 0;
    this.shakeOffset = new T.Vector3();
    this.time = 0;
    this.petalClock = 0;
  }

  setQuality(level) {
    this.quality = level;
    this.density = level === 'low' ? .45 : 1;
  }

  count(n) { return Math.max(1,Math.round(n*this.density)); }

  shake(amount) { this.trauma = Math.min(1,this.trauma+amount); }

  ring(x,z,hex,{from=.1,to=1,life=.5,y=.06,width=.12,fill=0,alpha=1}={}) {
    const it = this.rings.take();
    Object.assign(it,{life,max:life,x,z,y,from,to,alpha});
    const u = it.mesh.material.uniforms;
    u.uColor.value.set(...rgb(hex)); u.uWidth.value = width; u.uFill.value = fill;
    it.mesh.position.set(x,y,z);
    it.mesh.visible = true;
  }

  slash(x,z,hex,{radius=4.5,start=0,sweep=Math.PI*2,life=.55,y=.55,tilt=0,delay=0,face=false}={}) {
    const it = this.slashes.take();
    Object.assign(it,{life:life+delay,max:life,delay,x,z,y,radius,start,sweep,tilt,face});
    it.mesh.material.uniforms.uColor.value.set(...rgb(hex));
    it.mesh.position.set(x,y,z);
    it.mesh.visible = false;
  }

  pillar(x,z,hex,{radius=.6,height=4,life=.8}={}) {
    const it = this.pillars.take();
    Object.assign(it,{life,max:life,radius,height});
    it.mesh.material.uniforms.uColor.value.set(...rgb(hex));
    it.mesh.position.set(x,0,z);
    it.mesh.visible = true;
  }

  sparks(x,y,z,hex,n=10,speed=2.4,{size=.18,life=.45,grav=4,up=1.2}={}) {
    for (let i=0,c=this.count(n);i<c;i++) {
      const a = Math.random()*Math.PI*2, s = speed*rand(.4,1);
      this.glow.spawn(x,y,z,Math.cos(a)*s,rand(.2,1)*s*up,Math.sin(a)*s,life*rand(.6,1.2),size,size*.2,hex,1,grav,1.5);
    }
  }

  smoke(x,y,z,hex=0xe9e1d2,n=8,{size=.55,life=.9,speed=.7,alpha=.7}={}) {
    for (let i=0,c=this.count(n);i<c;i++) {
      const a = Math.random()*Math.PI*2, s = speed*rand(.3,1);
      this.soft.spawn(x+Math.cos(a)*.1,y,z+Math.sin(a)*.1,Math.cos(a)*s,rand(.3,.9),Math.sin(a)*s,life*rand(.7,1.2),size*.5,size*rand(1,1.5),hex,alpha,-.2,2.2);
    }
  }

  trail(type,x,y,z) {
    if (type === 'fire') {
      this.glow.spawn(x,y,z,rand(-.35,.35),rand(.25,.9),rand(-.35,.35),.38,.62,.15,Math.random()<.5?0xff4d10:0xffc84a,1,0,1);
      if (Math.random()<.55*this.density) this.soft.spawn(x,y,z,rand(-.1,.1),.4,rand(-.1,.1),.6,.34,.78,0x5a3a2c,.58,-.1,1);
    } else if (type === 'ice') {
      this.glow.spawn(x,y+.06,z,rand(-.2,.2),.12,rand(-.2,.2),.3,.75,.22,0x8cf4ff,.9);
      this.glow.spawn(x,y,z,0,.08,0,.42,.38,.08,0xffffff,.75);
    } else if (type === 'lightning') {
      this.glow.spawn(x+rand(-.1,.1),y+rand(-.08,.08),z+rand(-.1,.1),0,0,0,.15,.46,.08,0xe8f6ff,1);
      this.glow.spawn(x+rand(-.14,.14),y,z+rand(-.14,.14),0,0,0,.16,.32,.05,0x7a6bff,1);
    } else if (type === 'hero') {
      this.glow.spawn(x,y,z,0,.1,0,.22,.48,.1,0x3dff9a,1);
      this.glow.spawn(x,y,z,rand(-.15,.15),rand(0,.2),rand(-.15,.15),.18,.18,.03,0xeafff4,.9);
    } else {
      this.glow.spawn(x,y,z,0,.08,0,.24,.34,.05,0xffe785,1);
      if (Math.random()<.45) this.glow.spawn(x,y,z,0,0,0,.18,.18,.03,0xff5a40,.95);
    }
  }

  impact(type,x,z) {
    if (type === 'fire') {
      this.sparks(x,.28,z,0xff9636,22,3.8,{size:.36,life:.58,grav:5.2});
      for (let i=0,c=this.count(10);i<c;i++) this.glow.spawn(x+rand(-.25,.25),.22,z+rand(-.25,.25),rand(-.6,.6),rand(.7,1.6),rand(-.6,.6),.42,1.0,.32,i%2?0xff5514:0xffd45c,1,0,2.4);
      this.smoke(x,.32,z,0x554840,10,{size:.76,life:1.15,speed:1.1});
      for (let i=0,c=this.count(7);i<c;i++) this.soft.spawn(x,.3,z,rand(-1.8,1.8),rand(1.6,3.2),rand(-1.8,1.8),.92,.16,.12,0x6b4a2f,1,9,0);
      this.ring(x,z,0xff6a24,{from:.2,to:1.35,life:.48,width:.18,fill:.65});
      this.ring(x,z,0xffd66b,{from:.15,to:.85,life:.32,width:.12,fill:.4});
      this.pillar(x,z,0xff7426,{radius:.42,height:1.8,life:.34});
      this.shake(.2);
    } else if (type === 'ice') {
      this.ring(x,z,0xe9fbff,{from:.2,to:1.45,life:.58,width:.09,fill:.2});
      this.ring(x,z,0x34c6eb,{from:.15,to:.95,life:.72,width:.16,fill:.5});
      for (let i=0,c=this.count(8);i<c;i++) this.glow.spawn(x+rand(-.45,.45),.25,z+rand(-.45,.45),rand(-.3,.3),rand(.45,1.1),rand(-.3,.3),.65,.22,.05,i%2?0xb8f6ff:0xffffff,.95,0,1.2);
    } else if (type === 'lightning') {
      this.pillar(x,z,0x7c8cff,{radius:.24,height:2.7,life:.22});
      this.ring(x,z,0x8ea8ff,{from:.12,to:.92,life:.28,width:.12,fill:.45});
      for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]]) {
        this.glow.spawn(x,.45,z,dx*3.8,.45,dz*3.8,.2,.22,.04,0xe8f6ff,1);
        this.glow.spawn(x,.45,z,dx*2.4,.2,dz*2.4,.22,.18,.04,0x8866ff,1);
      }
      this.glow.spawn(x,.55,z,0,0,0,.14,1.1,.28,0xd7ecff,1);
    } else if (type === 'hero') {
      this.slash(x,z,0x3dff9a,{radius:1.05,start:-.4,sweep:Math.PI*1.15,life:.28,y:.65});
      this.sparks(x,.55,z,0x7dffb2,6,2.2,{size:.18,life:.26,grav:1.5});
    } else {
      this.sparks(x,.58,z,0xffe485,10,2.5,{size:.22,life:.3,grav:3.2});
      this.sparks(x,.52,z,0xff523b,5,1.8,{size:.14,life:.24,grav:2.2});
      this.ring(x,z,0xffe796,{from:.06,to:.52,life:.24,width:.11,fill:.75});
    }
  }

  muzzle(type,x,y,z,range) {
    if (type === 'ice') {
      this.ring(x,z,0x7ae8ff,{from:.22,to:range,life:.58,width:.08,alpha:.85});
      this.ring(x,z,0xffffff,{from:.3,to:range*.72,life:.42,width:.06,alpha:.6});
    } else if (type === 'fire') {
      this.smoke(x,y+.15,z,0xd8c8a8,5,{size:.4,life:.55,speed:.6,alpha:.55});
      this.glow.spawn(x,y+.2,z,0,.35,0,.18,.75,.15,0xff8c2e,1);
    } else if (type === 'lightning') {
      this.ring(x,z,0x8c9eff,{from:.12,to:.68,life:.2,y:.95,width:.12,alpha:.85});
      for (const dx of [-.24,0,.24]) this.glow.spawn(x+dx,y+.1,z,0,.22,0,.14,.36,.06,dx===0?0xf4fbff:0x7e6bff,1);
    } else {
      this.glow.spawn(x,y+.18,z,0,.22,0,.15,.65,.12,0xfff2a8,1);
      this.glow.spawn(x,y+.12,z,0,.12,0,.12,.22,.05,0xff523b,1);
    }
  }

  poof(x,z,boss=false) {
    this.smoke(x,.35,z,0xf3ece0,boss?18:12,{size:boss?.95:.58,life:.85,speed:boss?1.5:1.05});
    for (let i=0,c=this.count(boss?16:8);i<c;i++) this.glow.spawn(x+rand(-.15,.15),.5,z+rand(-.15,.15),rand(-.4,.4),rand(1.5,2.6),rand(-.4,.4),.95,.22,.12,0xffd84a,1,3.2,.5);
    this.glow.spawn(x,.5,z,0,1.5,0,.75,.4,.12,0xbfe8ff,.85);
    this.ring(x,z,boss?0xffc04a:0xffe08a,{from:.15,to:boss?2.6:1.15,life:.45,width:.1,fill:boss?.5:.28});
    if (boss) {
      this.sparks(x,.6,z,0xffe08a,26,4,{size:.3,life:.8,grav:3});
      this.shake(.45);
    } else this.shake(.12);
  }

  build(x,z) {
    this.smoke(x,.15,z,0xd9c6a2,10,{size:.45,life:.7,speed:1.3});
    this.ring(x,z,0xffe08a,{from:.3,to:1.1,life:.5,width:.1});
    this.sparks(x,.3,z,0xffe9a0,10,2,{size:.18,life:.6,grav:1.5,up:2});
  }

  upgrade(x,z) {
    this.pillar(x,z,0xffd75a,{radius:.55,height:2.4,life:.7});
    for (let i=0,c=this.count(16);i<c;i++) {
      const a = i/16*Math.PI*2;
      this.glow.spawn(x+Math.cos(a)*.5,.2,z+Math.sin(a)*.5,0,rand(1.5,2.6),0,.8,.2,.05,0xfff0a0,1,0,.6);
    }
    this.ring(x,z,0xffe28a,{from:.2,to:1,life:.6,width:.12,fill:.5});
  }

  gateHit(x,z,boss) {
    this.ring(x,z,0xff4a3a,{from:.2,to:boss?2.4:1.4,life:.5,width:.18,fill:.8});
    this.sparks(x,.8,z,0xff7a5a,boss?24:10,3,{size:.24,life:.45,grav:4});
    this.shake(boss?.6:.25);
  }

  dragonSlash(x,z,radius) {
    const reach = Math.min(radius, 3.15);
    this.pillar(x,z,0x4dffa0,{radius:.55,height:2.6,life:.7});
    this.slash(x,z,0x3dff9a,{radius:2.35,start:-.4,sweep:Math.PI*1.15,life:.7,y:1.25,face:true});
    this.slash(x,z,0xf4fff8,{radius:1.7,start:.2,sweep:Math.PI*.9,life:.55,y:1.35,delay:.06,face:true});
    this.ring(x,z,0x48ffa4,{from:.35,to:reach,life:.8,y:.08,width:.2,fill:.4});
    this.ring(x,z,0xffffff,{from:.2,to:reach*.7,life:.55,y:.1,width:.1,alpha:.9});
    for (let i=0,c=this.count(28);i<c;i++) {
      const a = Math.random()*Math.PI*2, r = rand(.15,.8)*reach;
      this.glow.spawn(x+Math.cos(a)*r*.4,.95,z+Math.sin(a)*r*.4,Math.cos(a)*1.25,rand(.35,1.2),Math.sin(a)*1.25,.5,.26,.04,i%3?0x5dffb0:0xe8fff4,1,.35,1);
    }
    this.shake(.35);
  }

  focusMark(x,z) {
    this.ring(x,z,0xffd35a,{from:.2,to:1.35,life:.55,y:.12,width:.18,fill:.4});
    this.ring(x,z,0xfff6d0,{from:.12,to:.85,life:.4,y:.18,width:.1,fill:.25});
    this.slash(x,z,0xffe08a,{radius:1.15,start:-.2,sweep:Math.PI*1.15,life:.55,y:1.05,face:true});
    this.sparks(x,.7,z,0xffe08a,10,1.4,{size:.16,life:.35,grav:1.2});
  }

  slashHit(x,z) {
    this.glow.spawn(x,.6,z,0,0,0,.25,1.3,.2,0xc0ffe0,1);
    this.sparks(x,.6,z,0x7dffbe,8,3,{size:.22,life:.4,grav:3});
  }

  roar(x,z,radius) {
    this.pillar(x,z,0xff9a3a,{radius:.4,height:3.4,life:.55});
    for (let k=0;k<3;k++) this.ring(x,z,k===1?0xfff1d2:0xff7a2a,{from:.3,to:radius*(1-k*.12),life:.75+k*.15,width:.1,fill:k===0?.35:0,alpha:k===1?.7:1});
    this.smoke(x,.12,z,0xd8c39a,14,{size:.7,life:1,speed:radius*.6,alpha:.5});
    for (let i=0,c=this.count(24);i<c;i++) {
      const a = Math.random()*Math.PI*2;
      this.glow.spawn(x,1.1,z,Math.cos(a)*3.2,rand(-.2,.6),Math.sin(a)*3.2,.5,.3,.05,0xffd27a,1,0,1.5);
    }
    this.shake(.45);
  }

  ambient(dt, bounds, enabled) {
    if (!enabled) return;
    this.petalClock -= dt;
    while (this.petalClock < 0) {
      this.petalClock += .16/this.density;
      const petal = Array.isArray(this.petal) ? this.petal[Math.random()*this.petal.length|0] : (this.petal || (Math.random()<.7?0xffb3c8:0xfff0f4));
      this.soft.spawn(rand(-bounds,bounds),rand(3,4.5),rand(-bounds*.8,bounds*.8),rand(.2,.5),-rand(.35,.6),rand(-.1,.1),7,.13,.11,petal,.95,0,0,.9);
    }
  }

  update(dt, renderer, camera) {
    this.time += dt;
    const h = renderer.getDrawingBufferSize ? renderer.getDrawingBufferSize(this._size ||= new T.Vector2()).y : 600;
    const scale = h/(2*Math.tan(T.MathUtils.degToRad(camera.fov)/2));
    this.glow.material.uniforms.uScale.value = scale;
    this.soft.material.uniforms.uScale.value = scale;
    this.glow.update(dt,this.time);
    this.soft.update(dt,this.time);
    for (const it of this.rings.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.mesh.visible = false; continue; }
      const p = 1-it.life/it.max, r = it.from+(it.to-it.from)*easeOut(p);
      it.mesh.scale.setScalar(r);
      const u = it.mesh.material.uniforms;
      u.uInner.value = 1-u.uWidth.value;
      u.uAlpha.value = it.alpha*Math.pow(1-p,1.3);
    }
    for (const it of this.slashes.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.mesh.visible = false; continue; }
      if (it.life > it.max) continue;
      const p = 1-it.life/it.max;
      it.mesh.visible = true;
      const spin = it.start+it.sweep*easeOut(p);
      if (it.face && camera) {
        it.mesh.lookAt(camera.position);
        it.mesh.rotateX(-Math.PI/2);
        it.mesh.rotateZ(spin);
      } else it.mesh.rotation.set(it.tilt,spin,0);
      it.mesh.scale.setScalar(it.radius*(.55+.45*easeOut(Math.min(1,p*1.6))));
      it.mesh.material.uniforms.uAlpha.value = p<.75 ? 1 : 1-(p-.75)/.25;
    }
    for (const it of this.pillars.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.mesh.visible = false; continue; }
      const p = 1-it.life/it.max;
      it.mesh.scale.set(it.radius*(1+p*.6),it.height*easeOut(Math.min(1,p*3)),it.radius*(1+p*.6));
      const u = it.mesh.material.uniforms;
      u.uAlpha.value = p<.2 ? p/.2 : 1-(p-.2)/.8;
      u.uTime.value = this.time;
    }
    this.trauma = Math.max(0,this.trauma-dt*1.8);
    const s = this.trauma*this.trauma*.32;
    this.shakeOffset.set(rand(-s,s),rand(-s,s)*.6,rand(-s,s));
  }

  get particleCount() { return this.glow.n + this.soft.n; }
}

// DOM overlay: screen flash, skill cut-in banner and floating damage numbers.
export class ScreenFx {
  constructor(container) {
    this.root = document.createElement('div');
    this.root.className = 'fx-layer';
    this.root.setAttribute('aria-hidden','true');
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'fx-flash';
    this.banner = document.createElement('div');
    this.banner.className = 'fx-banner';
    this.banner.innerHTML = '<span class="fx-banner-sub"></span><strong></strong>';
    this.root.append(this.flashEl,this.banner);
    this.numbers = Array.from({length:26},()=>{
      const el = document.createElement('span');
      el.className = 'fx-num';
      this.root.append(el);
      return {el,until:0};
    });
    container.append(this.root);
  }
  restart(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  flash(theme) {
    this.flashEl.dataset.theme = theme;
    this.restart(this.flashEl,'on');
  }
  cutIn(title, sub, theme, brief) {
    this.banner.classList.toggle('brief', !!brief);
    this.banner.dataset.theme = theme;
    this.banner.querySelector('strong').textContent = title;
    this.banner.querySelector('.fx-banner-sub').textContent = sub;
    this.restart(this.banner,'on');
  }
  number(xPct, yPct, text, kind) {
    const now = performance.now();
    let slot = this.numbers.find(n=>n.until<now);
    if (!slot) {
      if (kind === 'small') return;
      slot = this.numbers.reduce((a,b)=>a.until<b.until?a:b);
    }
    slot.until = now + 900;
    const el = slot.el;
    el.textContent = text;
    el.dataset.kind = kind;
    el.style.left = xPct+'%';
    el.style.top = yPct+'%';
    el.style.setProperty('--dx',(Math.random()*24-12).toFixed(0)+'px');
    this.restart(el,'on');
  }
}
