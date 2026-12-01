import * as T from './vendor/three-0.160.0.min.js';
import {mergeParts} from './geometry.js';

const ivory=0xe7d7b1, hoof=0x352e40, gold=0xe8b558;
const unitSphere=new T.SphereGeometry(1,12,8), coarseSphere=new T.SphereGeometry(1,7,5);
const limbSphere=new T.SphereGeometry(1,9,6);
const cone=new T.ConeGeometry(1,1,7), bead=new T.IcosahedronGeometry(1,0);
const ring=new T.TorusGeometry(1,.11,5,12);
const scratch=new T.Object3D();

function part(list,g,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) {
  scratch.position.set(x,y,z);scratch.rotation.set(rx,ry,rz);scratch.scale.set(sx,sy,sz);scratch.updateMatrix();
  list.push({geometry:g,matrix:scratch.matrix.clone(),color:new T.Color(color)});
}

function horn(side) {
  const centers=[[.23,1.98,-.04],[.40,2.16,-.06],[.54,2.37,-.12],[.55,2.54,-.19],[.47,2.69,-.24],[.36,2.76,-.21]];
  const curve=new T.CatmullRomCurve3(centers.map(([x,y,z])=>new T.Vector3(x*side,y,z)));
  const pos=[], colors=[], index=[], tangent=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3();
  const tip=new T.Color(0xf4e1b5), root=new T.Color(0x756783), tint=new T.Color(), n=8, sections=14;
  for(let j=0;j<=sections;j++){
    const t=j/sections, center=curve.getPoint(t), radius=.134*Math.pow(1-t,.75)+.004;
    curve.getTangent(t,tangent);u.set(0,0,1).cross(tangent).normalize();v.crossVectors(tangent,u);
    tint.copy(root).lerp(tip,t*.85+.15).multiplyScalar(j%3===0?.74:1);
    for(let k=0;k<n;k++){
      const a=k*Math.PI*2/n;
      const pt=center.clone().addScaledVector(u,radius*Math.cos(a)).addScaledVector(v,radius*Math.sin(a));
      pos.push(pt.x,pt.y,pt.z);colors.push(tint.r,tint.g,tint.b);
      if(j<sections){const p=j*n+k,b=j*n+(k+1)%n;index.push(p,b,p+n,b,b+n,p+n);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();
  return g;
}
const horns=[horn(-1),horn(1)];
const white=new T.Color(0xffffff), identity=new T.Matrix4();

function wing(side,tint) {
  const outline=[[0,.04,0],[.40,.49,-.03],[1.11,.87,-.10],[1.50,.76,-.17],[1.34,.30,-.21],
    [1.38,-.14,-.16],[1.05,.05,-.11],[.82,-.35,-.12],[.67,-.16,-.05],[.43,-.55,-.04]];
  const pts=outline.map(([x,y,z])=>[x*side,y,z]);
  const p=[],c=[], shade=new T.Color();
  for(let i=0;i<pts.length;i++){
    shade.set(i%2?tint:0x605780);
    const center=[.38*side,.22,.09],a=pts[i],b=pts[(i+1)%pts.length];
    for(const pt of [center,a,b,center,b,a]){
      p.push(...pt);c.push(shade.r,shade.g,shade.b);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
  return g;
}

const palettes={
  normal:[0x61495d,0x9b7781,0x463544], fast:[0x346974,0x67999b,0x263f54],
  flying:[0x474c79,0x777aa1,0x34334f], ice:[0x654e89,0xb39eca,0x44375c],
  golem:[0x648ba2,0xa6d2dc,0x485c76], phantom:[0x514a84,0x95b1c7,0x343650],
  king:[0x673e6d,0xb28aa2,0x4d304e]
};

function mantle(fur,mane,dark) {
  // Overlapping pointed locks make a rough silhouette at the shoulders and along the back.
  const positions=[],colors=[],shades=[new T.Color(fur),new T.Color(mane),new T.Color(dark)];
  const at=(a,r,h)=>[Math.sin(a)*r,h,Math.cos(a)*r*.85];
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7,half=.27,back=(1-Math.cos(a))*.5;
    const left=at(a-half,.386,1.52),right=at(a+half,.386,1.52);
    const crest=at(a,.535,1.38),tip=at(a+.065*Math.sin(i*2),.51+.14*back,1.15-.28*back-.10*(i%3));
    for(const [tri,index] of [[[left,right,crest],1],[[left,crest,tip],i%2?0:1],[[crest,right,tip],2]]){
      const shade=shades[index];
      for(const pt of tri){positions.push(...pt);colors.push(shade.r,shade.g,shade.b);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}

function modelParts(variant) {
  const [fur,mane,dark]=palettes[variant], body=[], low=[], arm=[], leg=[], eyes=[];
  const airborne=variant==='flying'||variant==='phantom';
  function bodyShape(parts,sphere,detailed){
    part(parts,sphere,fur,0,.94,0,.53,.72,.38);
    part(parts,sphere,mane,0,1.22,.24,.39,.36,.21);
    part(parts,sphere,fur,0,1.72,0,.40,.40,.33);
    part(parts,sphere,0x9d8390,0,1.57,.28,.25,.19,.20);
    part(parts,sphere,0x332d3c,0,1.63,.454,.14,.087,.065);
    for(const side of [-1,1]){
      part(parts,cone,fur,side*.395,1.82,-.035,.11,.38,.14,0,0,-side*.99);
      if(detailed) {
        part(parts,sphere,0x987890,side*.405,1.84,.045,.06,.15,.045,0,0,-side*.99);
        part(parts,sphere,dark,side*.16,1.80,.285,.15,.085,.055,0,0,-side*.22);
        part(parts,sphere,mane,side*.185,1.86,.268,.156,.045,.065,0,0,side*.25);
        part(parts,cone,ivory,side*.135,1.48,.414,.045,.12,.045,.10,0,Math.PI);
        for(let j=0;j<3;j++)part(parts,cone,j%2?mane:fur,side*(.31+j*.065),1.42-j*.09,.10,.135,.32,.16,.15,0,Math.PI+side*(.24+j*.14));
      }else{
        part(parts,cone,ivory,side*.36,2.22,-.05,.105,.62,.105,-.13,0,-side*.37);
        part(parts,bead,0xffc55c,side*.15,1.79,.31,.076,.055,.047);
      }
    }
    part(parts,cone,dark,0,1.40,.29,.19,.36,.13,.09,0,Math.PI);
  }
  bodyShape(body,unitSphere,true);bodyShape(low,bead,false);
  body.push({geometry:mantle(fur,mane,dark),matrix:identity,color:white,useColors:true});
  for(const geometry of horns)body.push({geometry,matrix:identity,color:white,useColors:true});
  for(const s of [-1,1]){
    part(eyes,coarseSphere,0xf8b857,s*.156,1.797,.337,.078,.048,.042,0,0,s*.22);
    part(eyes,coarseSphere,0x382f40,s*.145,1.796,.377,.015,.036,.012,0,0,s*.18);
    part(eyes,bead,0xffecc4,s*.167,1.816,.377,.014,.013,.009);
    part(body,cone,mane,s*.258,1.62,.223,.09,.27,.11,.035,0,Math.PI+s*.29);
    part(body,unitSphere,0x593b38,s*.295,1.13,.302,.055,.36,.038,0,0,-s*.24);
    part(body,bead,gold,s*.235,.97,.392,.085,.087,.067);
    part(low,coarseSphere,dark,s*.25,.35,0,.14,.30,.15);
    part(low,coarseSphere,hoof,s*.25,.12,.06,.16,.105,.20);
    part(low,coarseSphere,fur,s*.56,1.05,0,.16,.36,.17,0,0,s*.12);
  }
  part(body,unitSphere,0x7c4d44,0,.84,.32,.42,.085,.075);
  part(body,bead,gold,0,.84,.40,.085,.075,.038);
  part(arm,limbSphere,fur,0,-.22,0,.17,.30,.16);
  part(arm,limbSphere,mane,0,-.06,0,.21,.20,.19);
  part(arm,limbSphere,dark,0,-.48,.015,.15,.21,.15);
  part(arm,ring,gold,0,-.52,.018,.145,.13,.145,Math.PI/2);
  part(arm,coarseSphere,hoof,0,-.66,.062,.15,.155,.15);
  part(leg,limbSphere,fur,0,-.13,0,.175,.25,.17);
  part(leg,coarseSphere,dark,0,-.33,0,.13,.16,.13);
  for(const x of [-.068,.068])part(leg,coarseSphere,hoof,x,-.43,.09,.09,.11,.18,0,x*.8);
  const geometry={body:mergeParts(body),far:mergeParts(low),arm:mergeParts(arm),leg:mergeParts(leg),eyes:mergeParts(eyes)};
  if(airborne){
    geometry.wingL=wing(-1,mane);geometry.wingR=wing(1,mane);
    for(const s of [-1,1]){
      const w=wing(s,mane), transform=new T.Matrix4().makeTranslation(s*.36,1.37,-.17);
      low.push({geometry:w,color:white,matrix:transform,useColors:true});
    }
    geometry.far.dispose();geometry.far=mergeParts(low);
  }
  return geometry;
}

function contactMaterial(){
  const c=document.createElement('canvas');c.width=c.height=32;
  const q=c.getContext('2d'),grad=q.createRadialGradient(16,16,0,16,16,16);
  grad.addColorStop(0,'rgba(25,38,57,.66)');grad.addColorStop(.5,'rgba(35,48,68,.37)');
  grad.addColorStop(1,'rgba(35,48,68,0)');q.fillStyle=grad;q.fillRect(0,0,32,32);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false});
}

export function krampusRenderer(scene,capacity) {
  const common=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
  const membrane=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
  const eyeMaterial=new T.MeshBasicMaterial({vertexColors:true});
  const sets=new Map(), all=[], root=new T.Object3D(), joint=new T.Object3D(), combined=new T.Matrix4();
  const frustum=new T.Frustum(), projection=new T.Matrix4(), bound=new T.Sphere();
  function instances(g,material,slots,shadows){
    const mesh=new T.InstancedMesh(g,material,slots);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;mesh.frustumCulled=false;
    mesh.castShadow=shadows;mesh.receiveShadow=shadows;mesh.matrixAutoUpdate=false;
    all.push(mesh);scene.add(mesh);return mesh;
  }
  const contact=instances(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),contactMaterial(),capacity,false);
  function forVariant(type){
    if(!sets.has(type)){
      const batches={};
      for(const [name,geo] of Object.entries(modelParts(type))){
        const isWing=name.startsWith('wing'), double=name==='arm'||name==='leg';
        batches[name]=instances(geo,isWing?membrane:name==='eyes'?eyeMaterial:common,double?capacity*2:capacity,name!=='eyes');
      }
      sets.set(type,batches);
    }
    return sets.get(type);
  }
  function place(batch,x,y,z,rx=0,ry=0){
    joint.position.set(x,y,z);joint.rotation.set(rx,ry,0);joint.scale.setScalar(1);joint.updateMatrix();
    combined.multiplyMatrices(root.matrix,joint.matrix);
    batch.setMatrixAt(batch.count++,combined);
  }
  return function drawEnemies(enemies,cam,time,detailDistance){
    cam.updateWorldMatrix(true,false);
    projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    for(const mesh of all)mesh.count=0;
    for(const e of enemies){
      const u=e.userData, p=e.position, size=u.scale;
      bound.center.set(p.x,p.y+1.3*size,p.z);bound.radius=2*size+1;
      if(!frustum.intersectsSphere(bound))continue;
      const type=u.kind?.id||(u.flying?'flying':u.fast?'fast':'normal'), batches=forVariant(type);
      const sway=u.stride||0;
      root.position.set(p.x,.045,p.z);root.rotation.set(0,e.rotation.y,0);
      const footprint=size*(u.flying?1.16:1.42);
      root.scale.set(footprint,1,footprint*.77);root.updateMatrix();
      contact.setMatrixAt(contact.count++,root.matrix);
      root.position.copy(p);root.scale.setScalar(size);root.updateMatrix();
      const cutoff=detailDistance+(u.nearModel?1.1:0);
      u.nearModel=!!u.boss||cam.position.distanceToSquared(p)<=cutoff*cutoff;
      if(!u.nearModel){
        batches.far.setMatrixAt(batches.far.count++,root.matrix);continue;
      }
      batches.body.setMatrixAt(batches.body.count++,root.matrix);
      batches.eyes.setMatrixAt(batches.eyes.count++,root.matrix);
      for(const s of [-1,1]){
        place(batches.arm,s*.49,1.39,0,Math.sin(sway)*s*.51);
        place(batches.leg,s*.245,.49,0,-Math.sin(sway)*s*.57);
        if(u.flying)place(s<0?batches.wingL:batches.wingR,s*.36,1.37,-.17,0,s*Math.sin(time*8+u.phase)*.65);
      }
    }
    for(const mesh of all){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

export function winterWand(camera) {
  const wand=new T.Group(), mount=new T.Group(), shell=[];
  camera.add(wand);wand.add(mount);
  // The handle recedes from the lower right towards the reticle.
  mount.position.set(.32,-.30,-.60);
  mount.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-.27,.32,-.91).normalize());
  part(shell,new T.CylinderGeometry(.035,.055,.56,12),0x733448,0,0,0,1,1,1);
  for(const y of [-.26,-.21,-.08,.11,.23])
    part(shell,new T.CylinderGeometry(.051,.054,.023,12),gold,0,y,0,1,1,1);
  part(shell,new T.CylinderGeometry(.092,.047,.11,8),0xa47d49,0,.29,0,1,1,1);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.3;
    part(shell,cone,0xedc67c,Math.cos(a)*.083,.388,Math.sin(a)*.083,.026,.20,.026);
  }
  const mesh=new T.Mesh(mergeParts(shell),new T.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:.30}));
  mount.add(mesh);
  const crystalGroup=new T.Group();mount.add(crystalGroup);crystalGroup.position.y=.433;
  const crystal=new T.Mesh(new T.OctahedronGeometry(.120),new T.MeshStandardMaterial({color:0x9eeaff,flatShading:true}));
  crystal.rotation.y=.4;crystal.geometry.scale(.82,1.45,.82);crystalGroup.add(crystal);
  return {wand,crystal};
}
