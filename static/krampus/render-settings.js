import * as T from './vendor/three-0.160.0.min.js';

const tiers=[
  {ratio:.70,pixels:580000,flakes:180,detail:9,shadow:0},
  {ratio:.94,pixels:1040000,flakes:440,detail:11,shadow:0},
  {ratio:1.35,pixels:2200000,flakes:850,detail:15,shadow:0},
  {ratio:1.75,pixels:3600000,flakes:1250,detail:26,shadow:1024},
  {ratio:2,pixels:4800000,flakes:1550,detail:32,shadow:2048}
];

export function renderSettings(renderer,camera,sun,weather,mobile) {
  let mode=0, autoLevel=mobile?1:2, frames=0, seconds=0, headroom=0;
  let lastWidth=0,lastHeight=0,lastRatio=0,lastShadow=-1,nextShadow=0;
  let profile=tiers[autoLevel], dirty=true;
  try {
    const value=Number(localStorage.getItem('natal3d-quality'));
    if([0,1,2].includes(value)) mode=value;
  } catch {}
  renderer.shadowMap.autoUpdate=false;
  function apply(){
    profile=tiers[mode===0?autoLevel:mode===1?0:4];
    const w=Math.max(1,window.innerWidth), h=Math.max(1,window.innerHeight);
    const ratio=Math.min(window.devicePixelRatio||1,profile.ratio,Math.sqrt(profile.pixels/(w*h)));
    if(w!==lastWidth||h!==lastHeight||Math.abs(ratio-lastRatio)>.001){
      renderer.setDrawingBufferSize(w,h,ratio);
      camera.aspect=w/h;camera.updateProjectionMatrix();
      lastWidth=w;lastHeight=h;lastRatio=ratio;
    }
    if(profile.shadow!==lastShadow){
      renderer.shadowMap.enabled=profile.shadow>0;
      if(profile.shadow && sun.shadow.mapSize.x!==profile.shadow){
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapSize.set(profile.shadow,profile.shadow);
      }
      renderer.shadowMap.needsUpdate=!!profile.shadow;
      nextShadow=0;lastShadow=profile.shadow;
    }
    weather.configure(profile.flakes,renderer.domElement.height,ratio);
    dirty=true;
  }
  function resetSamples(){frames=0;seconds=0;headroom=0;}
  function sample(dt){
    if(mode!==0||dt<=0)return;
    frames++;seconds+=Math.min(dt,.5);
    if(seconds<2.4)return;
    const average=seconds/frames;
    frames=0;seconds=0;
    let next=autoLevel;
    if(average>.024){next=Math.max(0,autoLevel-1);headroom=0;}
    else if(average<.0188){
      if(++headroom>=3){next=Math.min(mobile?3:4,autoLevel+1);headroom=0;}
    }else headroom=0;
    if(next!==autoLevel){autoLevel=next;apply();}
  }
  function shadows(t,eye) {
    if(!profile.shadow || (t<nextShadow && !dirty))return;
    nextShadow=t+(profile.shadow===2048?.075:.12);
    // Quantizing the shadow camera keeps edges steady while the player moves.
    const step=56/profile.shadow;
    const x=Math.round(eye.x/step)*step, z=Math.round(eye.z/step)*step;
    sun.target.position.set(x,0,z);sun.position.set(x-18,35,z-17);
    sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
  }
  apply();
  return {
    get mode(){return mode;}, get detail(){return profile.detail;},
    get dirty(){return dirty;}, get height(){return renderer.domElement.height;},
    apply,sample,shadows,resetSamples,
    cycle(){mode=(mode+1)%3;resetSamples();try{localStorage.setItem('natal3d-quality',mode)}catch{}apply();},
    invalidate(){dirty=true;}, painted(){dirty=false;}
  };
}

export function magicParticles(scene) {
  const limit=128, pos=new Float32Array(limit*3), vel=new Float32Array(limit*3);
  const age=new Float32Array(limit), size=new Float32Array(limit), opacity=new Float32Array(limit);
  const color=new Float32Array(limit*3);
  const geo=new T.BufferGeometry();
  for(const [name,array,stride] of [['position',pos,3],['color',color,3],['radius',size,1],['opacity',opacity,1]])
    geo.setAttribute(name,new T.BufferAttribute(array,stride).setUsage(T.DynamicDrawUsage));
  geo.setDrawRange(0,0);
  const mat=new T.ShaderMaterial({
    uniforms:{height:{value:720}},vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,
    vertexShader:`
      attribute float radius,opacity;uniform float height;varying vec3 tint;varying float alpha;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);tint=color;alpha=opacity;
      gl_PointSize=clamp(radius*height/max(.4,-mv.z),1.,24.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`
      varying vec3 tint;varying float alpha;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;
      float light=max(0.,1.-p.x-p.y);gl_FragColor=vec4(mix(tint,vec3(1.),light*light),alpha*light);
      #include <colorspace_fragment>
      }`
  });
  const cloud=new T.Points(geo,mat);cloud.frustumCulled=false;cloud.visible=false;scene.add(cloud);
  let count=0;
  function add(p,vx,vy,vz,r,tint){
    if(count>=limit)return;
    const i=count++, k=i*3;
    p.toArray(pos,k);vel[k]=vx;vel[k+1]=vy;vel[k+2]=vz;
    color[k]=tint.r;color[k+1]=tint.g;color[k+2]=tint.b;
    age[i]=.55;size[i]=r;opacity[i]=1;
  }
  const frost=new T.Color(0x8de5ff), star=new T.Color(0xffda90);
  return {
    burst(p){
      for(let i=0;i<10;i++)add(p,Math.random()*5-2.5,Math.random()*4,Math.random()*5-2.5,.10,i%4?frost:star);
    },
    ring(p){
      for(let i=0;i<26;i++){const a=i*Math.PI*2/26;add(p,Math.cos(a)*10,1.5,Math.sin(a)*10,.18,frost);}
    },
    clear(){count=0;geo.setDrawRange(0,0);cloud.visible=false;},
    update(dt,height){
      mat.uniforms.height.value=height;
      if(!count)return;
      for(let i=count-1;i>=0;i--){
        age[i]-=dt;
        const k=i*3;
        if(age[i]<=0){
          const last=--count;
          if(last!==i){
            for(const array of [pos,vel,color])array.copyWithin(k,last*3,last*3+3);
            age[i]=age[last];size[i]=size[last];opacity[i]=opacity[last];
          }
        }else{
          pos[k]+=vel[k]*dt;pos[k+1]+=vel[k+1]*dt;pos[k+2]+=vel[k+2]*dt;
          vel[k+1]-=4*dt;opacity[i]=Math.min(1,age[i]*3);
        }
      }
      geo.setDrawRange(0,count);cloud.visible=count>0;
      for(const attribute of Object.values(geo.attributes))attribute.needsUpdate=true;
    }
  };
}

export function collisionGrid(obstacles,walls) {
  const span=8, cells=new Map(), empty={circles:[],rects:[]};
  const key=(i,j)=>i+64*j;
  function add(object,w,d,type) {
    // All actor radii fit in this margin, so each query looks in exactly one cell.
    const x=object.x,z=object.z,pad=2;
    for(let i=Math.floor((x-w-pad)/span);i<=Math.floor((x+w+pad)/span);i++)
      for(let j=Math.floor((z-d-pad)/span);j<=Math.floor((z+d+pad)/span);j++){
        const k=key(i,j);if(!cells.has(k))cells.set(k,{circles:[],rects:[]});
        cells.get(k)[type].push(object);
      }
  }
  for(const o of obstacles)add(o,o.r,o.r,'circles');
  for(const w of walls)add(w,w.w/2,w.d/2,'rects');
  function lookup(x,z){return cells.get(key(Math.floor(x/span),Math.floor(z/span)))||empty;}
  return {
    safe(x,z,r){
      if(Math.abs(x)>=45-r||Math.abs(z)>=45-r)return false;
      const {circles,rects}=lookup(x,z);
      for(const o of circles)if((o.x-x)**2+(o.z-z)**2<(o.r+r)**2)return false;
      for(const w of rects)if(Math.abs(w.x-x)<w.w/2+r&&Math.abs(w.z-z)<w.d/2+r)return false;
      return true;
    },
    wallAt(p){
      for(const w of lookup(p.x,p.z).rects)
        if(Math.abs(p.x-w.x)<w.w/2&&Math.abs(p.z-w.z)<w.d/2&&p.y<(w.height||3.5))return true;
      return false;
    }
  };
}
