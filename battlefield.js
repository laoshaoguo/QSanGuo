import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { SoftwareRenderer } from './software-renderer.js';
import { clone as cloneSkeleton } from './vendor/utils/SkeletonUtils.js';

export const path = [[-6,-3],[-3.5,-3],[-3.5,0],[0,0],[0,3],[3.5,3],[3.5,-2],[6,-2]];
export const pads = [[-5,-.5],[-5,2.3],[-2,-1.3],[-1.5,2],[1.2,-2],[1.7,1.5],[4.8,.8],[5,-4]];
const assetFiles = {
  gate:'gate', wall:'palace-wall', drum:'drum', rack:'polearm-rack',
  catapult:'siege-catapult', ballista:'siege-ballista', banner:'flag-banner-long',
  base:'tower-square-base', loft:'tower-square-mid-open', roof:'tower-square-roof',
  tree:'nature/td-detail-tree', rocks:'nature/td-detail-rocks',
  human:'character', sword:'hero-sword', shield:'hero-shield',
  enemyWarrior:'enemies/enemy-warrior', enemyRogue:'enemies/enemy-rogue',
  hall:'ceremonial-hall', pavilion:'water-pavilion', crossbowman:"crossbowman"
};

const factions = {
  liu:{shirtmaterial:0x2b507a, pantsmaterial:0x22364d, HairMateriall:0x171513, skinmaterial:0xc78868},
  guan:{shirtmaterial:0x2f754e, pantsmaterial:0x394f33, HairMateriall:0x171814, skinmaterial:0xbd795d},
  zhang:{shirtmaterial:0x57405c, pantsmaterial:0x34303b, HairMateriall:0x171419, skinmaterial:0xb47458},
  normal:{shirtmaterial:0xb29141, pantsmaterial:0x644b32, HairMateriall:0x3c2520},
  fast:{shirtmaterial:0xd9b95d, pantsmaterial:0x795f3b, HairMateriall:0x563a2d},
  armor:{shirtmaterial:0x7c6949, pantsmaterial:0x393d42, HairMateriall:0x241d1d},
  boss:{shirtmaterial:0xa04938, pantsmaterial:0x58363b, HairMateriall:0x34261e}
};
const orientations = {liu:-1.85, guan:-2.35, zhang:2.9};
const tint = {arrow:0xffd686, fire:0xff783d, ice:0x9ddbb8, lightning:0xd0c7ff, hero:0xf2fcb2};
const figureHeights = {liu:1.92, guan:2.04, zhang:1.94, normal:1.52, fast:1.24, armor:1.58, boss:2.32};
// normal 步卒 previously fell back to character.glb (OGA hero) + loose sword/shield,
// which read as floating props / brown blobs at battlefield scale. Use Quaternius CC0
// enemy rigs for every attacking soldier kind so bodies and weapons stay intact.
const enemyModelKeys = {normal:'enemyWarrior', fast:'enemyRogue', armor:'enemyWarrior', boss:'enemyWarrior'};
const enemyMaterialTints = {
  normal:{Warrior_Texture:0xe6c86a, Warrior_Sword_Texture:0xd7c49a},
  fast:{Rogue_Texture:0xd3bf78},
  armor:{Warrior_Texture:0xd4bb79},
  boss:{Warrior_Texture:0xc98269}
};
const lerpAngle = (a,b,t) => a + Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

export class Battlefield {
  constructor(canvas, buttons) {
    this.canvas = canvas;
    this.buttons = buttons;
    const context = canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'default'});
    this.renderer = context ? new T.WebGLRenderer({canvas,context}) : new SoftwareRenderer(canvas);
    this.mode = context ? 'WebGL 2':this.renderer.mode;
    this.renderer.setClearColor(0x95b6a8);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.camera = new T.PerspectiveCamera(43,1,.1,100);
    this.scene = new T.Scene();
    this.scene.add(new T.HemisphereLight(0xfff0d0,0x7a8e77,2.1));
    const sun = new T.DirectionalLight(0xffe1b8,2.05);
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
    this.anchor = new T.Vector3();
    this.shotGeo = new T.IcosahedronGeometry(1,1);
    this.fxMaterials = Object.fromEntries(Object.entries(tint).map(([key,color]) => [key,new T.MeshBasicMaterial({color})]));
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
    this.weapons = {guan:this.extractPolearm(-.374),zhang:this.extractPolearm(.131)};
    this.heroes = {
      liu:this.addFigure('liu',4.55,-.75,.07),
      guan:this.addFigure('guan',-.8,1,.17),
      zhang:this.addFigure('zhang',-1.65,2.12,.14)
    };
    this.roarRing = new T.Mesh(new T.RingGeometry(2.25,2.43,48),new T.MeshBasicMaterial({color:0xffd879,transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false}));
    this.roarRing.rotation.x=-Math.PI/2;
    this.roarRing.position.set(-1.65,.08,2.12);
    this.roarRing.visible=false;
    this.world.add(this.roarRing);
  }

  extractPolearm(center) {
    const rack = this.models.rack.scene;
    rack.updateMatrixWorld(true);
    const weapon = new T.Group();
    const point = new T.Vector3();
    for (const name of ['timber','bronze','lacquer']) {
      let source;
      rack.traverse(node=>{if (node.isMesh && node.material.name===name) source=node;});
      const {position} = source.geometry.attributes;
      const {index} = source.geometry;
      const vertices = [];
      for (let i=0;i<(index?.count||position.count);i+=3) {
        const face = [0,1,2].map(j=>point.fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(source.matrixWorld).clone());
        const x = (face[0].x+face[1].x+face[2].x)/3;
        if (Math.abs(x-center)>.123) continue;
        for (const v of face) vertices.push(v.x-center,v.y-1.36,v.z);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geometry.computeVertexNormals();
      const material = source.material.clone();
      if (name==='bronze') material.color.setHex(0xc7b693);
      weapon.add(new T.Mesh(geometry,material));
    }
    weapon.scale.setScalar(center<0 ? 2.25:2);
    return weapon;
  }

  model(key, height, x=0, z=0, y=0, yaw=0, skinned=false) {
    const src = this.models[key].scene;
    const object = skinned ? cloneSkeleton(src) : src.clone();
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

  buildMap() {
    const groundMaterial = new T.MeshStandardMaterial({color:0x657a42,roughness:1});
    const foundation = new T.Mesh(new T.BoxGeometry(17,.48,14),groundMaterial);
    foundation.position.y = -.27;
    this.world.add(foundation);
    const underside = new T.Mesh(new T.BoxGeometry(17.05,.30,14.05),new T.MeshStandardMaterial({color:0x78614b,roughness:1}));
    underside.position.y = -.56;
    this.world.add(underside);
    for (const [width,y,color] of [[1.45,.012,0x886440],[1.25,.023,0xcaa36a]]) {
      const road = new T.MeshStandardMaterial({color,roughness:1});
      const join = new T.CircleGeometry(width/2,16);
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
    for (const [x,z] of pads) {
      const tile = new T.Mesh(new T.CylinderGeometry(.65,.72,.13,32),new T.MeshStandardMaterial({color:0x8f8267,roughness:1}));
      tile.position.set(x,.045,z);
      this.world.add(tile);
      const rim = new T.Mesh(new T.RingGeometry(.55,.61,32),new T.MeshBasicMaterial({color:0xd5b169}));
      rim.position.set(x,.115,z);
      rim.rotation.x = -Math.PI/2;
      this.world.add(rim);
    }

    const gate = this.place('gate',3.6,6.4,-2,0,-Math.PI/2);
    const mixer = new T.AnimationMixer(gate.object);
    mixer.clipAction(this.models.gate.animations.find(clip=>clip.name==='bell-swing')).play();
    mixer.timeScale = .55;
    this.staticMixers.push(mixer);
    for (const z of [-4.31,-5.85,.3,1.83]) this.place('wall',1.12,6.4,z,0,-Math.PI/2);
    this.place('wall',1.12,7.68,-6.6);
    this.place('rack',1.2,7.75,.06,0,-Math.PI/2);
    for (const [x,z,yaw] of [[-6.6,-4.15,.1],[7.5,-3.2,-.2],[7.5,-.8,.25]]) this.place('banner',1.42,x,z,0,yaw);
    const hall = this.place('hall',3.45,6.3,-5.25);
    const hallOpen = this.models.hall.animations.find(clip=>clip.name.toLowerCase().includes('open'));
    if (hallOpen) {
      const hallMixer = new T.AnimationMixer(hall.object);
      const openAction = hallMixer.clipAction(hallOpen);
      openAction.setLoop(T.LoopOnce,1);
      openAction.clampWhenFinished = true;
      openAction.play();
      this.staticMixers.push(hallMixer);
    }

    const trees = [[-7,-5],[-6.8,4.6],[-5.6,5.6],[1.2,5.65],[2.8,5.25],[5.8,5.3],[7.3,4.85],[-5.3,-5.8],[-3.4,-5.95],[-.7,-5.8],[1.9,-5.4],[3.6,-5.8],[-7.4,.4]];
    trees.forEach(([x,z],i) => this.place('tree',.72+(i%5)*.18,x,z,0,i*1.9));
    this.place('pavilion',2.55,-5.4,5.55);
    this.place("crossbowman",1.2,5.65,-2.9,0,-1.57);
    this.place("crossbowman",1.2,5.65,-1.1,0,-1.57);
    for (const [x,z] of [[-5.9,-5.4],[-7,2.6],[-3.7,4.65],[-.6,-3.75],[2.4,-5.8],[5.65,4.45],[7,3.5],[7.55,-5.6]]) this.place('rocks',.31,x,z,0,x);
  }

  addFigure(kind,x,z,y=.05) {
    const modelKey = enemyModelKeys[kind] || 'human';
    const customEnemy = modelKey !== 'human';
    const {placement,object} = this.model(modelKey,figureHeights[kind],x,z,y,orientations[kind]||0,true);
    let skin;
    object.traverse(node => {
      if (!node.isSkinnedMesh) return;
      skin = node;
      node.frustumCulled = false;
      const palette = customEnemy ? enemyMaterialTints[kind] : factions[kind];
      const paint = material => {
        const painted = material.clone();
        if (palette?.[material.name]) painted.color.setHex(palette[material.name]);
        return painted;
      };
      // Keep a single Material for single-material meshes; array only when already multi-material.
      node.material = Array.isArray(node.material) ? node.material.map(paint) : paint(node.material);
    });
    if (orientations[kind] !== undefined) {
      if (this.weapons[kind]) {
        const weapon = this.weapons[kind].clone();
        weapon.position.set(0,.17,-.03);
        weapon.rotation.set(Math.PI*.44,0,kind==='guan' ? -.21:.14);
        object.getObjectByName('handr').add(weapon);
      } else {
        object.updateMatrixWorld(true);
        const sword = this.models.sword.scene.clone(true);
        object.add(sword);
        object.updateMatrixWorld(true);
        object.getObjectByName('handl').attach(sword);
      }
    } else if (!customEnemy) {
      // Original OGA sword and shield were authored in the same scene space as this rig.
      // Preserve that pose when attaching them so the props follow walk/hurt/die clips.
      object.updateMatrixWorld(true);
      for (const [key,boneName] of [['sword','handl'],['shield','handr']]) {
        const prop = this.models[key].scene.clone(true);
        object.add(prop);
        object.updateMatrixWorld(true);
        object.getObjectByName(boneName).attach(prop);
      }
    }
    this.world.add(placement);
    const mixer = new T.AnimationMixer(object);
    let clips;
    if (customEnemy) {
      const animations = this.models[modelKey].animations;
      const find = name => animations.find(clip=>clip.name.toLowerCase().endsWith(name.toLowerCase()));
      clips = {
        idle:find('Idle_Weapon')||find('Attacking_Idle')||find('Idle'),
        walk:kind==='fast' ? find('Run')||find('Walk') : find('Walk')||find('Run'),
        hurt:find('RecieveHit_Attacking')||find('RecieveHit'),
        die:find('Death'),
        attack:find('Sword_Attack')||find('Dagger_Attack')
      };
    } else clips = Object.fromEntries(this.models.human.animations.map(clip=>[clip.name,clip]));
    const figure = {placement, object, skin, mixer, clips, action:null, state:null, actionUntil:0, kind};
    if (orientations[kind] === undefined) {
      const frame = new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x362921,side:T.DoubleSide}));
      const fill = new T.Mesh(new T.PlaneGeometry(.93,.63),new T.MeshBasicMaterial({color:0xf0844d,side:T.DoubleSide}));
      fill.position.z = .005;
      frame.add(fill);
      frame.scale.set(.68,.08,1);
      this.world.add(frame);
      figure.bar = frame;
      figure.fill = fill;
    }
    this.setAction(figure, orientations[kind] === undefined ? 'walk':'idle', 0);
    return figure;
  }

  setAction(figure, state, time) {
    if (figure.state === state) return;
    figure.state = state;
    const clip = figure.clips[state] || figure.clips.idle || figure.clips.walk;
    if (!clip) return;
    const next = figure.mixer.clipAction(clip);
    const repeat = state === 'idle' || state === 'walk';
    next.reset().setEffectiveWeight(1);
    next.setLoop(repeat ? T.LoopRepeat : T.LoopOnce, repeat ? Infinity : 1);
    next.clampWhenFinished = !repeat;
    next.setEffectiveTimeScale(state === 'attack' ? 1.3 : state === 'walk' && figure.kind === 'fast' ? 1.4 : 1);
    if (figure.action) next.crossFadeFrom(figure.action,.11,false);
    next.play();
    figure.action = next;
    figure.actionUntil = repeat ? Infinity : time+Math.min(next.getClip().duration / next.timeScale,.78);
  }

  addTower(t) {
    const [x,z] = pads[t.pad];
    const placement = new T.Group();
    placement.position.set(x,.12,z);
    this.world.add(placement);
    const base = this.place('base',.26,0,0,0,0,placement);
    base.placement.scale.x *= 4.1;
    base.placement.scale.z *= 4.1;
    const turret = new T.Group();
    turret.position.y = .26;
    placement.add(turret);
    const visual = {placement,turret,lastShot:-10,tower:t};
    if (t.type === 'arrow') {
      this.place('loft',.66,0,0,0,0,turret);
      this.place('roof',.9,0,0,.65,0,turret);
      this.place('banner',.6,0,.34,.54,0,turret);
    } else if (t.type === 'ice') {
      const drum = this.place('drum',1.03,0,0,0,Math.PI/2,turret);
      visual.mixer = new T.AnimationMixer(drum.object);
      visual.action = visual.mixer.clipAction(this.models.drum.animations[0]);
      visual.action.setLoop(T.LoopOnce,1);
      visual.action.clampWhenFinished = true;
      visual.action.timeScale = 1.8;
    } else {
      const key = t.type === 'fire' ? 'catapult':'ballista';
      const gear = this.place(key,.94,0,0,0,0,turret);
      visual.moving = gear.object.getObjectByName(t.type==='fire' ? 'catapult':'arrow');
      visual.rest = visual.moving.position.clone();
    }
    return visual;
  }

  disposeFigure(figure) {
    figure.mixer.stopAllAction();
    figure.mixer.uncacheRoot(figure.object);
    this.world.remove(figure.placement,figure.bar);
    const seen = new Set();
    figure.object.traverse(node => {
      if (!node.isSkinnedMesh) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (material && !seen.has(material)) {
          seen.add(material);
          material.dispose();
        }
      }
      if (node.skeleton && !seen.has(node.skeleton)) {
        seen.add(node.skeleton);
        node.skeleton.dispose();
      }
    });
    if (figure.bar) {
      figure.bar.geometry.dispose();
      figure.bar.material.dispose();
      figure.fill.geometry.dispose();
      figure.fill.material.dispose();
    }
  }

  render(game, dt) {
    const {canvas,camera,renderer} = this;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = this.mode==='WebGL 2' ? Math.min(window.devicePixelRatio||1,width<630 ? 1.5:1.75) : Math.min(1,700/width);
    if (!this.sized || canvas.width!==Math.floor(width*dpr) || canvas.height!==Math.floor(height*dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width,height,false);
      this.sized = true;
    }
    camera.aspect = width/height;
    const distance = Math.max(14.6,18.6/camera.aspect);
    camera.position.set(Math.sin(this.angle)*distance,distance*.86,Math.cos(this.angle)*distance);
    camera.lookAt(.1,.21,0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    for (const mixer of this.staticMixers) mixer.update(dt);
    for (const hero of Object.values(this.heroes)) {
      const label = document.getElementById('unit-'+hero.kind);
      const marker = this.anchor.set(hero.placement.position.x,figureHeights[hero.kind]+.26,hero.placement.position.z).project(camera);
      label.style.left = (50+marker.x*50)+'%';
      label.style.top = (50-marker.y*50)+'%';
      const shouldAttack = hero.kind==='guan' && hero.state==='idle' && game.time-game.heroStrike<.17;
      if (shouldAttack) {
        const target = game.heroTarget;
        if (target) hero.placement.rotation.y = Math.atan2(hero.placement.position.x-target[0],hero.placement.position.z-target[1]);
        this.setAction(hero,'attack',game.time);
      } else if (game.time>=hero.actionUntil) this.setAction(hero,'idle',game.time);
      hero.mixer.update(dt);
    }
    const roarActive=game.roarUntil>game.time;
    this.roarRing.visible=roarActive;
    if (roarActive) this.roarRing.scale.setScalar(.76+(1-(game.roarUntil-game.time))*0.52);

    const currentTowers = new Set(game.towers);
    for (const [id,visual] of this.towers) if (!currentTowers.has(visual.tower)) {
      visual.mixer?.stopAllAction();
      this.world.remove(visual.placement);
      this.towers.delete(id);
    }
    for (const tower of game.towers) {
      if (!this.towers.has(tower.pad)) this.towers.set(tower.pad,this.addTower(tower));
      const visual = this.towers.get(tower.pad);
      if (tower.target && tower.type !== 'arrow' && tower.type !== 'ice') {
        const [x,z] = pads[tower.pad];
        visual.turret.rotation.y = lerpAngle(visual.turret.rotation.y, Math.atan2(tower.target[1]-z,x-tower.target[0])+Math.PI, Math.min(1,dt*15));
      }
      const elapsed = game.time-tower.lastFire;
      if (visual.moving) {
        if (tower.type==='fire') {
          visual.moving.rotation.z = elapsed<.44 ? -1.18*Math.sin(Math.PI*Math.min(1,elapsed/.44)) : 0;
        } else visual.moving.position.x = visual.rest.x + (elapsed<.32 ? .62*Math.sin(Math.PI*elapsed/.32):0);
      }
      if (visual.action && visual.lastShot!==tower.lastFire && tower.lastFire>=0) {
        visual.lastShot = tower.lastFire;
        visual.action.reset().play();
      }
      visual.mixer?.update(dt);
      visual.turret.scale.setScalar(1+(tower.level-1)*.1);
    }

    const unitIds = new Set([...game.enemies,...game.fallen].map(e=>e.id));
    for (const [id,figure] of this.units) if (!unitIds.has(id)) {
      this.disposeFigure(figure);
      this.units.delete(id);
    }
    for (const enemy of [...game.enemies,...game.fallen]) {
      const [x,z] = enemy.pos;
      if (!this.units.has(enemy.id)) this.units.set(enemy.id,this.addFigure(enemy.kind,x,z,.07));
      const figure = this.units.get(enemy.id);
      figure.placement.position.set(x,.07,z);
      figure.placement.rotation.y = lerpAngle(figure.placement.rotation.y,enemy.heading,Math.min(1,dt*20));
      const state = enemy.hp<=0 ? 'die' : game.time-enemy.hitAt<.20 ? 'hurt':enemy.leaked ? 'attack':'walk';
      this.setAction(figure,state,game.time);
      figure.mixer.update(dt);
      figure.bar.visible = enemy.hp>0;
      figure.bar.quaternion.copy(camera.quaternion);
      figure.bar.position.set(x,figureHeights[enemy.kind]+.24,z);
      const health = Math.max(0,enemy.hp/enemy.max);
      figure.fill.scale.x = health;
      figure.fill.position.x = -.465*(1-health);
    }

    const shots = new Set(game.shots);
    for (const [shot,model] of this.particles) if (!shots.has(shot)) {
      this.world.remove(model);
      this.particles.delete(shot);
    }
    for (const shot of shots) {
      if (!this.particles.has(shot)) {
        const mesh = new T.Mesh(this.shotGeo,this.fxMaterials[shot.type]);
        this.particles.set(shot,mesh);
        this.world.add(mesh);
      }
      const model = this.particles.get(shot);
      const p = Math.min(1,(game.time-shot.time)/shot.duration);
      model.position.set(T.MathUtils.lerp(shot.x,shot.tx,p),T.MathUtils.lerp(1.02,.65,p)+Math.sin(p*Math.PI)*(shot.type==='fire'?1.55:.36),T.MathUtils.lerp(shot.z,shot.tz,p));
      model.scale.setScalar(shot.type==='fire'?.17:.105);
    }

    pads.forEach(([x,z],i) => {
      const projected = this.anchor.set(x,.15,z).project(camera);
      const button = this.buttons[i];
      button.style.left = (50+projected.x*50)+'%';
      button.style.top = (50-projected.y*50)+'%';
      button.style.zIndex = Math.round((projected.y+1)*-50+100);
    });
    renderer.render(this.scene,camera);
  }

  diagnostics() {
    return {
      models:Object.keys(this.models),
      animations:Object.fromEntries(Object.entries(this.models).filter(([,v])=>v.animations.length).map(([key,v])=>[key,v.animations.map(clip=>clip.name)])),
      units:[...this.units.values()].map(v=>({clip:v.action ? v.state : null,t:v.action?.time ?? 0,kind:v.kind})),
      heroes:Object.values(this.heroes).map(v=>v.state),
      gear:[...this.towers.values()].map(v=>({arm:v.moving?.rotation.z,bolt:v.moving?.position.x,drum:v.action?.time})),
      mode:this.mode, draws:this.renderer.info.render.calls, triangles:this.renderer.info.render.triangles,
      angle:this.angle, canvas:[this.canvas.width,this.canvas.height]
    };
  }
}
