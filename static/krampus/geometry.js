import * as T from './vendor/three-0.160.0.min.js';

// Bake each rigid part into the parent's space, preserving indices, normals and linear colors.
export function mergeParts(parts, textured = false) {
  let vertices = 0, indices = 0;
  for (const part of parts) {
    const g = part.geometry;
    vertices += g.attributes.position.count;
    indices += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 3), uv = textured ? new Float32Array(vertices * 2) : null;
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const vector = new T.Vector3(), normalMatrix = new T.Matrix3();
  let base = 0, next = 0;
  for (const {geometry: g, matrix, color, useColors} of parts) {
    const src = g.attributes;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < src.position.count; i++) {
      const k = (base + i) * 3;
      vector.fromBufferAttribute(src.position,i).applyMatrix4(matrix).toArray(pos,k);
      vector.fromBufferAttribute(src.normal,i).applyNormalMatrix(normalMatrix).toArray(normals,k);
      colors[k] = color.r * (useColors ? src.color.getX(i) : 1);
      colors[k+1] = color.g * (useColors ? src.color.getY(i) : 1);
      colors[k+2] = color.b * (useColors ? src.color.getZ(i) : 1);
      if (uv && src.uv) {
        uv[(base+i)*2] = src.uv.getX(i);
        uv[(base+i)*2+1] = src.uv.getY(i);
      }
    }
    const count = g.index ? g.index.count : src.position.count;
    for (let i = 0; i < count; i++) index[next++] = base + (g.index ? g.index.getX(i) : i);
    base += src.position.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position',new T.BufferAttribute(pos,3));
  out.setAttribute('normal',new T.BufferAttribute(normals,3));
  out.setAttribute('color',new T.BufferAttribute(colors,3));
  if (uv) out.setAttribute('uv',new T.BufferAttribute(uv,2));
  out.setIndex(new T.BufferAttribute(index,1));
  out.computeBoundingSphere();
  return out;
}

function staticLights(sprites) {
  const centers = [], colors = [], uv = [], sizes = [], index = [];
  const center = new T.Vector3(), scale = new T.Vector3();
  for (const s of sprites) {
    const base = centers.length / 3, color = s.material.color;
    s.getWorldPosition(center);
    s.getWorldScale(scale);
    for (let i=0; i<4; i++) {
      centers.push(center.x,center.y,center.z);
      colors.push(color.r,color.g,color.b);
      sizes.push(scale.x,scale.y);
    }
    uv.push(0,0,1,0,1,1,0,1);
    index.push(base,base+1,base+2,base,base+2,base+3);
    s.removeFromParent();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(centers,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('haloSize',new T.Float32BufferAttribute(sizes,2));
  geo.setIndex(index);
  const mat = new T.ShaderMaterial({
    vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 haloSize;
      varying vec2 localUV;
      varying vec3 tint;
      void main() {
        localUV = uv * 2.0 - 1.0;
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        mv.xy += localUV * haloSize * 0.5;
        tint = color * (1.0-smoothstep(20.0,85.0,-mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader:`
      varying vec2 localUV;
      varying vec3 tint;
      void main(){
        float d = dot(localUV,localUV);
        float a = exp(-7.0*d) * (1.0-smoothstep(0.5,1.0,d));
        gl_FragColor = vec4(tint,a*0.68);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(geo,mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function batchVillage(scene, excluded) {
  scene.updateMatrixWorld(true);
  const buckets = new Map(), shared = new Map(), lights = [];
  const pos = new T.Vector3();
  function collect(o) {
    if (excluded.has(o)) return;
    if (o.isSprite && o.material.blending === T.AdditiveBlending) lights.push(o);
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && (m.isMeshStandardMaterial || m.isMeshBasicMaterial) &&
        !m.transparent && o.geometry.attributes.normal) {
      const style = [m.type,m.map?.uuid,m.bumpMap?.uuid,m.bumpScale,m.roughness,m.metalness,
        m.emissive?.getHex(),m.emissiveIntensity,m.side,m.fog,m.toneMapped].join('|');
      pos.setFromMatrixPosition(o.matrixWorld);
      const cell = [style,Math.floor(pos.x/18),Math.floor(pos.z/18),o.castShadow,o.receiveShadow].join('|');
      if (!buckets.has(cell)) buckets.set(cell,{style,parts:[]});
      buckets.get(cell).parts.push(o);
    }
    for (const child of o.children) collect(child);
  }
  collect(scene);
  const materialPairs=new Map(), swappable=[];
  function register(mesh) {
    const full=mesh.material;
    if(!full.isMeshStandardMaterial||full.metalness>.45)return;
    if(!materialPairs.has(full)){
      const basic=new T.MeshLambertMaterial({
        color:full.color,map:full.map,vertexColors:full.vertexColors,side:full.side,
        emissive:full.emissive,emissiveIntensity:full.emissiveIntensity,fog:full.fog
      });
      materialPairs.set(full,basic);
    }
    swappable.push([mesh,full,materialPairs.get(full)]);
  }
  for (const {style,parts} of buckets.values()) {
    if (parts.length < 2) { register(parts[0]);continue; }
    const first = parts[0];
    if (!shared.has(style)) {
      const mat = first.material.clone();
      mat.color.set(0xffffff);
      mat.vertexColors = true;
      shared.set(style,mat);
    }
    const geometry = mergeParts(parts.map(o => ({
      geometry:o.geometry, matrix:o.matrixWorld, color:o.material.color,
      useColors:o.material.vertexColors && !!o.geometry.attributes.color
    })), !!first.material.map);
    const batch = new T.Mesh(geometry,shared.get(style));
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    parts.forEach(o=>o.removeFromParent());
    batch.matrixAutoUpdate = false;
    scene.add(batch);register(batch);
  }
  if (lights.length) scene.add(staticLights(lights));
  return detailed=>{
    for(const [mesh,full,diffuse] of swappable)mesh.material=detailed?full:diffuse;
  };
}
