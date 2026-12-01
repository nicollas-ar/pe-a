import * as T from './vendor/three-0.160.0.min.js';

const TAU = Math.PI * 2;
export function randomStream(seed) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
}

function skyDome(map) {
  const material=new T.MeshBasicMaterial({map,color:map?0xffffff:0x263d58,
    side:T.BackSide,fog:false,toneMapped:false,depthWrite:false});
  const sky=new T.Mesh(new T.SphereGeometry(218,36,18),material);
  // Draw after opaque scenery to avoid shading the sky behind the ground and buildings.
  sky.renderOrder=3;
  return sky;
}

function northernLights(map) {
  const geo=new T.PlaneGeometry(1,1,96,1);
  const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},curtain:{value:map}},
    side:T.DoubleSide,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      varying vec2 localUV;
      void main(){
        float a=(uv.x-.5)*3.62+.26;
        float y=23.+7.3*sin(a*3.+clock*.12)+4.5*sin(a*8.1-clock*.09);
        localUV=uv+vec2(.006*sin(a*3.+clock*.17),0.);
        vec3 p=vec3(sin(a)*200.,(y+uv.y*31.)*1.96,-cos(a)*200.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D curtain; varying vec2 localUV;
      void main(){
        gl_FragColor=texture2D(curtain,localUV);
        #include <colorspace_fragment>
      }`
  });
  const ribbon=new T.Mesh(geo,mat);
  ribbon.frustumCulled=false;ribbon.visible=!!map;ribbon.renderOrder=-4;
  return ribbon;
}

function stars(random) {
  const xyz=[], intensity=[];
  for(let i=0;i<560;i++) {
    const a=random()*TAU, y=.12+random()*.88, rad=Math.sqrt(1-y*y);
    xyz.push(203*Math.cos(a)*rad,203*y,203*Math.sin(a)*rad);
    intensity.push(.24+random()*.74);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('brightness',new T.Float32BufferAttribute(intensity,1));
  const mat=new T.ShaderMaterial({
    uniforms:{ratio:{value:1}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float ratio;attribute float brightness;varying float light;
      void main(){light=brightness;gl_PointSize=max(1.,(1.+1.55*brightness)*ratio);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying float light;void main(){float d=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(.80,.91,1.,light*(1.-smoothstep(.05,1.,d)));}`
  });
  const points=new T.Points(geo,mat);points.renderOrder=-5;
  return points;
}

function mountainRing(radius, base, amplitude, seed, palette) {
  const random=randomStream(seed), sections=144, rows=[], vertices=[], colors=[];
  const shades=palette.map(hex=>new T.Color(hex));
  const tint=new T.Color();
  for(let i=0;i<sections;i++){
    const a=i/sections*TAU, f=seed*.037;
    const ridge=base+amplitude*(.48+.24*Math.sin(a*7+f)+.18*Math.cos(a*13-f)+.12*Math.sin(a*24)+random()*.15);
    rows.push([[-5,radius-15],[ridge*(.39+random()*.20),radius-8+random()*2],
      [ridge*(.68+random()*.20),radius-3+random()*3],[ridge,radius]]);
  }
  function face(i,h,j,k,l,m,col,brightness) {
    for(const [p,level] of [[i,h],[j,k],[l,m]]){
      const a=p/sections*TAU, [y,r]=rows[p%sections][level];
      vertices.push(Math.sin(a)*r,y,-Math.cos(a)*r);
      tint.copy(shades[col]).multiplyScalar(brightness*(level===0?.74:1)).toArray(colors,colors.length);
    }
  }
  for(let i=0;i<sections;i++)for(let h=0;h<3;h++){
    const light=.73+random()*.25+.11*Math.sin(i/sections*TAU*8);
    face(i,h,i+1,h,i,h+1,h,light);
    face(i+1,h,i+1,h+1,i,h+1,h,light*(.74+random()*.24));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}));
}

function forestLine(random) {
  const pos=[],cols=[],sides=7;
  for(let tier=0;tier<4;tier++){
    const bottom=-.48+tier*.20,radius=1-tier*.22,top=bottom+.44;
    for(let i=0;i<sides;i++){
      const a=i*TAU/sides+tier*.43,b=a+TAU/sides;
      pos.push(0,top,0,Math.cos(b)*radius,bottom+.035*Math.sin(3*b),Math.sin(b)*radius,
        Math.cos(a)*radius,bottom+.035*Math.sin(3*a),Math.sin(a)*radius);
      cols.push(.79,.93,1,.50,.66,.70,.42,.58,.63);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));geo.computeVertexNormals();
  const count=190, line=new T.InstancedMesh(geo,new T.MeshLambertMaterial({color:0x57808a,flatShading:true,vertexColors:true}),count);
  const dummy=new T.Object3D(), tint=new T.Color();
  for(let i=0;i<count;i++){
    const a=i/count*TAU+random()*.025, radius=67+random()*13, h=3+random()*6.7;
    dummy.position.set(Math.cos(a)*radius,h*.48-.4,Math.sin(a)*radius);
    dummy.scale.set(h*.24,h,h*.24);dummy.rotation.y=random()*6;dummy.updateMatrix();
    line.setMatrixAt(i,dummy.matrix);
    line.setColorAt(i,tint.setRGB(.47+random()*.22,.60+random()*.15,.65+random()*.13));
  }
  return line;
}

function snowField(random) {
  const data=new Float32Array(1550*3);
  for(let i=0;i<data.length;i++)data[i]=random();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(data,3));
  const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},eye:{value:new T.Vector3()},pixelHeight:{value:720}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,pixelHeight;uniform vec3 eye;
      varying float strength;
      void main(){
        float id=position.z, fall=mix(.95,2.1,id);
        vec3 p=vec3(position.x*44.,mod(position.y*29.-clock*fall,29.),id*44.);
        p.x+=.31*clock+.34*sin(p.y*.45+id*36.);
        p.xz=mod(p.xz-eye.xz+22.,44.)-22.+eye.xz;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        strength=(.32+id*.46)*(1.-smoothstep(15.,22.,distance(p.xz,eye.xz)))*smoothstep(.45,1.9,-mv.z);
        bool covered=(abs(p.x)<7.45 && abs(p.z+30.)<7.45 && p.y<5.) ||
                     (abs(p.x-15.)<4.75 && abs(p.z)<4.75 && p.y<5.);
        if(covered)strength=0.;
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixelHeight*(.025+.023*id)/max(1.,-mv.z),1.2,8.);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){float a=(1.-smoothstep(.12,.50,length(gl_PointCoord-.5)))*strength;
      if(a<.025)discard;gl_FragColor=vec4(.88,.95,1.,a);}`
  });
  const points=new T.Points(geo,mat);
  points.frustumCulled=false;points.renderOrder=2;
  return points;
}

export async function winterSky(scene) {
  const loader=new T.TextureLoader();
  async function loadSkyMap(file){
    try {
      const texture=await loader.loadAsync(new URL(file,import.meta.url).href);
      texture.colorSpace=T.SRGBColorSpace;
      return texture;
    } catch { return null; }
  }
  const [night,curtain]=await Promise.all([loadSkyMap('ceu-invernal.webp'),loadSkyMap('cortina-boreal.webp')]);
  const random=randomStream(1291), sky=skyDome(night), lights=northernLights(curtain), starField=stars(random), snow=snowField(random), smoke=chimneySmoke();
  const horizon=new T.Group();
  horizon.add(mountainRing(122,9,30,52,[0x586c91,0x7387a5,0xb8c6d5]),
    mountainRing(94,3,21,125,[0x344d68,0x4d6981,0x90a9bd]),forestLine(random));
  const apron=new T.Mesh(new T.PlaneGeometry(290,290),new T.MeshLambertMaterial({color:0x859fb7}));
  apron.rotation.x=-Math.PI/2;apron.position.y=-.12;horizon.add(apron);
  scene.add(sky,lights,starField,horizon,snow,smoke);
  return {
    objects:[sky,lights,starField,horizon,snow,smoke],
    configure(count,height,ratio){
      snow.geometry.setDrawRange(0,Math.min(count,1550));
      snow.material.uniforms.pixelHeight.value=height;smoke.material.uniforms.height.value=height;
      starField.material.uniforms.ratio.value=ratio;
    },
    update(time,eye){
      sky.position.copy(eye);starField.position.copy(eye);lights.position.copy(eye);
      lights.material.uniforms.clock.value=time;smoke.material.uniforms.clock.value=time;
      snow.material.uniforms.clock.value=time;snow.material.uniforms.eye.value.copy(eye);
    }
  };
}

const firShapes=new Map();
const firMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,flatShading:true});
function firGeometry(style) {
  if(firShapes.has(style))return firShapes.get(style);
  const random=randomStream(289+style*197), pos=[], cols=[];
  function triangle(a,b,c,hex,shade){
    const tint=new T.Color(hex).multiplyScalar(shade);
    for(const pt of [a,b,c]){pos.push(...pt);cols.push(tint.r,tint.g,tint.b);}
  }
  const tiers=5, count=20;
  for(let layer=0;layer<tiers;layer++){
    const base=.13+layer*.153, radius=.31*(1-layer*.171), rotation=layer*.51+style*.28;
    const ring=[],cap=[];
    for(let i=0;i<count;i++){
      const a=rotation+i*TAU/count, tip=i%2===0, r=radius*(tip?1.00+random()*.16:.65+random()*.10);
      const height=base+(tip?-.042: .012)+random()*.023;
      ring.push([Math.cos(a)*r,height,Math.sin(a)*r]);
      cap.push([Math.cos(a)*r*(tip?.88:.75),height+(tip?.026:.039),Math.sin(a)*r*(tip?.88:.75)]);
    }
    const top=[.023*Math.sin(layer),Math.min(1.08,base+.33),.012*Math.cos(layer)];
    for(let i=0;i<count;i++){
      const j=(i+1)%count,shade=.83+random()*.21;
      triangle(top,cap[j],cap[i],i%2?0xc8dfed:0xe1eff3,shade);
      triangle(cap[i],ring[j],ring[i],i%2?0x245e56:0x32736b,shade);
      triangle(cap[i],cap[j],ring[j],0x61918a,shade);
      triangle([0,base-.054,0],ring[i],ring[j],0x16413e,shade);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));geo.computeVertexNormals();
  firShapes.set(style,geo);return geo;
}

export function pine(parent,x,z,height,style) {
  const tree=new T.Mesh(firGeometry(style%3),firMaterial);
  tree.position.set(x,0,z);tree.scale.setScalar(height);
  tree.rotation.y=style*1.73;tree.receiveShadow=tree.castShadow=true;parent.add(tree);
}

export function treeStar(parent) {
  const star=new T.Shape();
  for(let i=0;i<10;i++){
    const a=Math.PI/2+i*Math.PI/5, r=i%2?.22:.52;
    if(i)star.lineTo(Math.cos(a)*r,Math.sin(a)*r);else star.moveTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  star.closePath();
  const geo=new T.ExtrudeGeometry(star,{depth:.10,bevelThickness:.045,bevelSize:.035,bevelSegments:1});
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color:0xffd26a,emissive:0xf29330,emissiveIntensity:.72,metalness:.30,roughness:.36}));
  mesh.position.set(0,8.85,0);mesh.rotation.y=-.5;parent.add(mesh);
}

export function villageGround(scene, obstacles, anisotropy, mobile) {
  const random=randomStream(9234), canvas=document.createElement('canvas');
  canvas.width=canvas.height=mobile?1024:2048;
  const ctx=canvas.getContext('2d'), scale=canvas.width/100;
  ctx.scale(scale,scale);ctx.translate(50,50);
  ctx.fillStyle='#c4d7e5';ctx.fillRect(-50,-50,100,100);
  function pool(x,z,rx,rz,inner,outer,rotation=0) {
    ctx.save();ctx.translate(x,z);ctx.rotate(rotation);ctx.scale(rx,rz);
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,inner);gradient.addColorStop(1,outer);
    ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  for(let i=0;i<280;i++){
    const pale=random()<.55;
    pool(random()*102-51,random()*102-51,1+random()*5,.4+random()*1.1,
      pale?'#f7fafb99':'#8caabd73',pale?'#f7fafb00':'#8caabd00',-.38);
  }
  // Broken stones and the snow gathered between them mark the three playable routes.
  for (const alongX of [false,true]) {
    ctx.save();if(alongX)ctx.rotate(Math.PI/2);
    for(let row=-58;row<=58;row++) {
      const z=row*.77, drift=.32*Math.sin(z*.31)+.17*Math.cos(z*.71);
      for(let col=-3;col<=3;col++) {
        if(Math.abs(col)===3 && random()<.4)continue;
        const x=col*.76+(row%2)*.28+drift+(random()-.5)*.10;
        const w=.57+random()*.29,d=.43+random()*.22, v=Math.floor(130+random()*42);
        ctx.beginPath();
        ctx.moveTo(x-w*.49,z-d*.30);ctx.lineTo(x-w*.22,z-d*.58);
        ctx.lineTo(x+w*.38,z-d*.48);ctx.lineTo(x+w*.54,z+d*.11);
        ctx.lineTo(x+w*.22,z+d*.50);ctx.lineTo(x-w*.41,z+d*.39);ctx.closePath();
        ctx.fillStyle='rgb('+v+','+(v+15)+','+(v+27)+')';ctx.fill();
        ctx.strokeStyle='#edf6f4a6';ctx.lineWidth=.065;ctx.stroke();
      }
    }
    ctx.restore();
  }
  for(const o of obstacles){
    pool(o.x-.30*o.r,o.z+.42*o.r,o.r*1.9+.7,o.r*1.38+.4,'#344965b8','#506b8300',-.40);
  }
  for(const [x,z,rx,rz] of [[0,-30,10.8,9.0],[15,0,7,6],[-30,0,15.8,16]])
    pool(x-.5,z+.6,rx,rz,'#586f85a6','#586f8500');
  for(const x of [-5,5])for(const z of [-20,0,20])
    pool(x,z,2.65,2.65,'#ffe4a697','#ffe2a300');
  for(let i=0;i<3200;i++){
    ctx.fillStyle=i%4?'#eaf3f35c':'#718ea13a';
    ctx.fillRect(random()*100-50,random()*100-50,.035+random()*.16,.035);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=anisotropy;
  const grain=document.createElement('canvas');grain.width=grain.height=128;
  const q=grain.getContext('2d'), data=q.createImageData(128,128);
  for(let z=0;z<128;z++)for(let x=0;x<128;x++){
    const i=(z*128+x)*4, val=110+random()*70+17*Math.sin((x+z)*TAU/32+Math.sin(z*TAU/128)*1.5);
    data.data.set([val,val,val,255],i);
  }
  q.putImageData(data,0,0);
  const bump=new T.CanvasTexture(grain);bump.wrapS=bump.wrapT=T.RepeatWrapping;bump.repeat.set(23,23);
  const detailed=new T.MeshStandardMaterial({map,bumpMap:bump,bumpScale:.042,roughness:.92});
  const baked=new T.MeshBasicMaterial({map,toneMapped:false});
  // Baked shadows carry the depth on smaller GPUs; keep surface relief for the high setting.
  baked.onBeforeCompile=shader=>{
    shader.uniforms.snowGrain={value:bump};
    shader.fragmentShader='uniform sampler2D snowGrain;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb*=.90+.20*texture2D(snowGrain,vMapUv*23.).r;`);
  };
  const mesh=new T.Mesh(new T.PlaneGeometry(100,100),baked);
  mesh.rotation.x=-Math.PI/2;mesh.receiveShadow=true;scene.add(mesh);
  return {mesh,setDetailed(enabled){mesh.material=enabled?detailed:baked;}};
}

export function dressBuildings(world) {
  const cube=new T.BoxGeometry(1,1,1), needle=new T.ConeGeometry(1,1,6);
  const circle=new T.TorusGeometry(1,.24,6,18), berry=new T.IcosahedronGeometry(1,0);
  const materials=new Map();
  function piece(group,geo,hex,x,y,z,w,h,d,luminous=false){
    const key=hex+(luminous?'lit':'');
    if(!materials.has(key))materials.set(key,luminous
      ?new T.MeshStandardMaterial({color:hex,emissive:hex,emissiveIntensity:.65,roughness:.48})
      :new T.MeshStandardMaterial({color:hex,roughness:.86}));
    const o=new T.Mesh(geo,materials.get(key));
    o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=!luminous;o.receiveShadow=true;group.add(o);return o;
  }
  function windowFrame(parent,x,y,z,rot){
    const g=new T.Group();g.position.set(x,y,z);g.rotation.y=rot;parent.add(g);
    piece(g,cube,0x533f40,0,0,0,1.67,1.53,.14);
    piece(g,cube,0xffbd68,0,0,.095,1.34,1.21,.045,true);
    piece(g,cube,0xffd590,0,.30,.122,1.32,.58,.018,true);
    for(const side of [-1,1]){
      piece(g,cube,0x365d55,side*.98,0,0,.36,1.46,.12);
      for(let j=0;j<3;j++)piece(g,cube,0x426d63,side*.98,-.45+j*.45,.08,.36,.07,.05);
    }
    piece(g,cube,0x745145,0,0,.148,.075,1.31,.09);
    piece(g,cube,0x745145,0,.015,.15,1.41,.07,.09);
    piece(g,cube,0x85634e,0,-.77,.08,1.90,.16,.37);
    piece(g,cube,0xdfe8e5,0,-.66,.11,1.84,.08,.33);
  }
  for(const z of [-4.68,4.68]){
    const facing=z>0?0:Math.PI;
    for(const x of [12.55,17.4])windowFrame(world,x,1.85,z,facing);
    for(const x of [10.75,15,19.25])piece(world,cube,0x775a46,x,1.9,z,.17,3.7,.19);
    piece(world,cube,0x805f4d,15,.30,z,9.08,.34,.19);
    piece(world,cube,0xc7d6db,15,.50,z,9.12,.09,.25);
    piece(world,cube,0x725746,15,3.50,z,9.05,.17,.22);
  }
  for(const x of [-4.72,4.72])windowFrame(world,x,1.78,-22.80,0);
  for(const x of [-6.75,-3,3,6.75])piece(world,cube,0x6c5045,x,1.68,-22.82,.16,3.34,.20);
  function chimney(x,y,z){
    piece(world,cube,0x875c58,x,y,z,.72,1.85,.72);
    for(const offset of [-.55,0,.54])piece(world,cube,0xb78273,x,y+offset,z,.75,.065,.75);
    piece(world,cube,0xa77c71,x,y+.89,z,1.00,.23,1);
    piece(world,cube,0xe6eeec,x,y+1.05,z,1.02,.13,1.02);
    piece(world,cube,0x514c59,x,y+1.128,z,.46,.018,.46);
  }
  chimney(17.35,5.85,.35);chimney(4.7,5.58,-29.3);
  const wreath=new T.Group();wreath.position.set(0,4.04,-22.52);world.add(wreath);
  piece(wreath,circle,0x2c5d4c,0,0,0,.40,.40,.31);
  for(let i=0;i<9;i++){
    const a=i*TAU/9,sprig=piece(wreath,needle,0x43806a,Math.cos(a)*.42,Math.sin(a)*.42,.055,.10,.27,.075);
    sprig.rotation.z=a-1.15;
    if(i%3===0)piece(wreath,berry,0xca5053,Math.cos(a)*.39,Math.sin(a)*.39,.155,.075,.075,.075);
  }
  for(const side of [-1,1]){
    const loop=piece(wreath,needle,0xb73e50,side*.108,-.38,.16,.109,.20,.072);
    loop.rotation.z=side*1.80;
  }
}

function chimneySmoke() {
  const vents=[[17.35,6.99,.35],[4.7,6.73,-29.3]], random=randomStream(3041);
  for(const i of [0,1,2,3,5,7]){
    const a=i*Math.PI/4,x=30*Math.cos(a),z=30*Math.sin(a),rot=Math.atan2(-x,-z);
    vents.push([x+1.2*Math.cos(rot),5.05,z-1.2*Math.sin(rot)]);
  }
  const pos=[],phase=[];
  for(const v of vents)for(let i=0;i<5;i++){pos.push(...v);phase.push(i/5+random()*.055,random());}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new T.Float32BufferAttribute(phase,2));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:{value:0},height:{value:720}},
    vertexShader:`
      attribute vec2 seed;uniform float clock,height;varying float opacity;
      void main(){float age=fract(seed.x+clock*.075);vec3 p=position;
      p.y+=age*3.8;p.x+=age*age*1.6+.18*sin(seed.y*10.+age*6.);p.z+=.26*sin(seed.y*6.+age*3.);
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((.35+age*1.7)*height/max(1.,-mv.z),1.,82.);
      opacity=.18*smoothstep(0.,.15,age)*(1.-smoothstep(.38,1.,age));}`,
    fragmentShader:`
      varying float opacity;void main(){float d=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(.75,.80,.87,opacity*(1.-smoothstep(.1,1.,d)));}`
  });
  const smoke=new T.Points(geo,mat);smoke.frustumCulled=false;return smoke;
}
