import * as T from 'three';

// A compatibility renderer for browsers that cannot open a WebGL context.
export class SoftwareRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d',{alpha:false});
    if (!this.ctx) throw Error('Canvas 2D unavailable');
    this.mode = 'Canvas 2D · 3D mesh projection';
    this.info = {render:{calls:0,triangles:0}};
    this.cache = new WeakMap();
    this.atlases = new WeakMap();
    this.colorBuffer = null;
    this.worldPoint = new T.Vector3();
    this.mvp = new T.Matrix4();
    this.point = new T.Vector3();
    this.normal = new T.Vector3();
    this.light = new T.Vector3(-.4,.84,.36).normalize();
    this.view = new T.Matrix4();
    this.previousFrame = -Infinity;
  }

  setClearColor() {}
  setPixelRatio(ratio) { this.ratio = ratio; }
  setSize(w,h) {
    this.canvas.width = Math.floor(w*this.ratio);
    this.canvas.height = Math.floor(h*this.ratio);
    this.previousFrame = -Infinity;
    this.image = this.ctx.createImageData(this.canvas.width,this.canvas.height);
    this.colorBuffer = new Uint32Array(this.image.data.buffer);
    this.depth = new Float32Array(this.colorBuffer.length);
    this.sky = new Uint32Array(this.canvas.height);
    for (let y=0;y<this.canvas.height;y++) {
      const t=y/this.canvas.height;
      this.sky[y]=this.color(121+75*t,159+38*t,146+19*t);
    }
  }
  color(r,g,b) { return (255<<24)|(Math.round(b)<<16)|(Math.round(g)<<8)|Math.round(r); }
  dispose() {}

  pixel(map,u,v) {
    if (!map?.image) return [255,255,255];
    if (!this.atlases.has(map)) {
      const bitmap = map.image;
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap,0,0);
      this.atlases.set(map,ctx.getImageData(0,0,canvas.width,canvas.height));
    }
    const img = this.atlases.get(map);
    const x = Math.max(0,Math.min(img.width-1,Math.floor(u*img.width)));
    const y = Math.max(0,Math.min(img.height-1,Math.floor((map.flipY ? 1-v:v)*img.height)));
    return img.data.subarray((y*img.width+x)*4,(y*img.width+x)*4+3);
  }

  prepare(mesh) {
    if (this.cache.has(mesh)) return this.cache.get(mesh);
    const {geometry} = mesh, {position,uv,color} = geometry.attributes, {index} = geometry;
    const groups = geometry.groups.length ? geometry.groups : [{start:0,count:index?.count||position.count,materialIndex:0}];
    const materials = Array.isArray(mesh.material) ? mesh.material:[mesh.material];
    const faces = [];
    for (const group of groups) {
      const material = materials[group.materialIndex] || materials[0];
      const rgb = material.color ? material.color.getHex(T.SRGBColorSpace) : 0xffffff;
      const mr = (rgb>>16)/255, mg = ((rgb>>8)&255)/255, mb = (rgb&255)/255;
      for (let i=group.start;i+2<group.start+group.count;i+=3) {
        const a=index ? index.getX(i):i, b=index ? index.getX(i+1):i+1, c=index ? index.getX(i+2):i+2;
        const tex = uv && material.map ? this.pixel(material.map,(uv.getX(a)+uv.getX(b)+uv.getX(c))/3,(uv.getY(a)+uv.getY(b)+uv.getY(c))/3):[255,255,255];
        const vr = color ? (color.getX(a)+color.getX(b)+color.getX(c))/3 : 1;
        const vg = color ? (color.getY(a)+color.getY(b)+color.getY(c))/3 : 1;
        const vb = color ? (color.getZ(a)+color.getZ(b)+color.getZ(c))/3 : 1;
        faces.push({a,b,c,r:mr*vr*tex[0],g:mg*vg*tex[1],blue:mb*vb*tex[2],
          unlit:material.isMeshBasicMaterial,double:material.side===T.DoubleSide});
      }
    }
    const data = {faces, projected:new Float32Array(position.count*3), world:new Float32Array(position.count*3)};
    this.cache.set(mesh,data);
    return data;
  }

  render(scene,camera) {
    const {canvas,ctx} = this, now=performance.now();
    if (now-this.previousFrame<52) return;
    this.previousFrame = now;
    scene.updateMatrixWorld();
    this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const width=canvas.width, height=canvas.height;
    this.depth.fill(Infinity);
    for (let y=0;y<height;y++) this.colorBuffer.fill(this.sky[y],y*width,(y+1)*width);
    let meshes=0,triangles=0;
    scene.traverseVisible(mesh=>{
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material?.isShaderMaterial) return;
      meshes++;
      const {faces,projected,world} = this.prepare(mesh);
      if (mesh.isSkinnedMesh) mesh.skeleton.update();
      this.mvp.multiplyMatrices(this.view,mesh.matrixWorld);
      for (let i=0,j=0;j<projected.length;i++,j+=3) {
        mesh.getVertexPosition(i,this.point);
        const v = this.worldPoint.copy(this.point).applyMatrix4(mesh.matrixWorld);
        world[j]=v.x; world[j+1]=v.y; world[j+2]=v.z;
        this.point.applyMatrix4(this.mvp);
        projected[j]=(this.point.x*.5+.5)*width;
        projected[j+1]=(.5-this.point.y*.5)*height;
        projected[j+2]=this.point.z;
      }
      for (const face of faces) {
        const a=face.a*3,b=face.b*3,c=face.c*3;
        const ax=projected[a],ay=projected[a+1],bx=projected[b],by=projected[b+1],cx=projected[c],cy=projected[c+1];
        if (!face.double && (bx-ax)*(cy-ay)-(by-ay)*(cx-ax)>=0) continue;
        if (Math.max(ax,bx,cx)<0 || Math.min(ax,bx,cx)>width || Math.max(ay,by,cy)<0 || Math.min(ay,by,cy)>height) continue;
        const source=world;
        let shade=1;
        if (!face.unlit) {
          const ux=source[b]-source[a],uy=source[b+1]-source[a+1],uz=source[b+2]-source[a+2];
          const vx=source[c]-source[a],vy=source[c+1]-source[a+1],vz=source[c+2]-source[a+2];
          this.normal.set(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
          this.normal.normalize();
          shade=.68+Math.max(0,this.normal.dot(this.light))*.32;
        }
        const color=this.color(face.r*shade,face.g*shade,face.blue*shade);
        this.raster(ax,ay,projected[a+2],bx,by,projected[b+2],cx,cy,projected[c+2],color,width,height);
        triangles++;
      }
    });
    ctx.putImageData(this.image,0,0);
    this.info.render.calls=meshes;
    this.info.render.triangles=triangles;
  }

  raster(ax,ay,az,bx,by,bz,cx,cy,cz,color,width,height) {
    const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
    const determinant=ux*vy-uy*vx;
    if (Math.abs(determinant)<.005) return;
    const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)));
    const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxY=Math.min(height-1,Math.ceil(Math.max(ay,by,cy)));
    const du=vy/determinant,dv=-uy/determinant,depth=this.depth,pixels=this.colorBuffer;
    for (let y=minY;y<=maxY;y++) {
      const dy=y+.5-ay,dx=minX+.5-ax;
      let u=(dx*vy-dy*vx)/determinant,v=(ux*dy-uy*dx)/determinant,index=y*width+minX;
      for (let x=minX;x<=maxX;x++,u+=du,v+=dv,index++) {
        if (u<0 || v<0 || u+v>1) continue;
        const z=az+u*(bz-az)+v*(cz-az);
        if (z>=depth[index]) continue;
        depth[index]=z;
        pixels[index]=color;
      }
    }
  }
}
