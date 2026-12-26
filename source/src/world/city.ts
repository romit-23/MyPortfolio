import * as THREE from "three";
import { COLOR, rng } from "./kit";
import type { Quality } from "./types";

/** Towers with lit circuit channels, lining the camera path. `clear` rejects spots that would block it. */
export function createCity(quality: Quality, length: number, clear: (x: number, z: number, r: number) => boolean) {
  const group = new THREE.Group(), rand = rng(7), max = quality === "high" ? 800 : 340;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.012 }, calm: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN, vS, vSize; varying float vD, vSeed;
      void main(){
        vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vS=position*s; vSize=s; vN=normal; vSeed=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.23)))*43758.5);
        vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.); vD=-m.z; gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vS, vSize; varying float vD, vSeed; uniform float t, fogDensity, calm; uniform vec3 fogColor;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float fog=1.-exp(-pow(vD*fogDensity,2.));
        if(fog>.985){ gl_FragColor=vec4(fogColor,1.); return; }
        vec2 q=abs(vN.x)>.5?vS.zy:abs(vN.y)>.5?vS.xz:vS.xy;
        float side=abs(vN.x)>.5?.62:abs(vN.y)>.5?.9:.3;
        vec2 g=q/vec2(1.7,4.6)+vSeed*40.; vec2 id=floor(g), f=fract(g);
        float r=h(id), aa=clamp(fwidth(g.x)*1.5,.012,.5);
        // panel seams, a routed channel in some cells, and small recessed slots
        float seam=1.-smoothstep(0.,aa+.02,min(f.x,1.-f.x));
        float bend=mix(.28,.72,step(.5,f.y))*step(.45,r)+.5*step(r,.45);
        float line=(1.-smoothstep(.02,.02+aa,abs(f.x-bend)))*step(.55,h(id+3.));
        float cross_=(1.-smoothstep(.006,.02,abs(f.y-.5)))*step(.28,f.x)*step(f.x,.72)*step(.45,r)*step(.55,h(id+3.));
        float slot=step(.2,f.x)*step(f.x,.8)*step(.1,f.y)*step(f.y,.16)*step(.7,h(id+9.));
        float pulse=.55+.45*sin(q.y*.35-t*1.6+vSeed*30.);
        vec3 base=mix(vec3(.075,.004,.012),vec3(.66,.026,.01),side);
        base*=.72+.4*h(id+17.); base*=1.-.55*seam; base*=1.-.85*slot;
        // fine plating, rivets and lit edges for close views; it fades out before it could shimmer
        vec2 fg=q/vec2(.42,.58), fw=fwidth(fg), fc=abs(fract(fg)-.5); float fine=1.-smoothstep(.12,.45,max(fw.x,fw.y));
        float groove=max(smoothstep(.5-fw.x*1.6,.5,fc.x),smoothstep(.5-fw.y*1.6,.5,fc.y));
        base*=1.+fine*(.3*(h(floor(fg)+id)-.5)-.38*groove*step(.35,h(id+5.)));
        vec2 e=(abs(vN.x)>.5?vS.zy/vSize.zy:abs(vN.y)>.5?vS.xz/vSize.xz:vS.xy/vSize.xy); vec2 es=abs(vN.x)>.5?vSize.zy:abs(vN.y)>.5?vSize.xz:vSize.xy;
        vec2 ed=(.5-abs(e))*es; base+=vec3(.75,.07,.035)*(1.-smoothstep(.03,.09+fwidth(ed.x),min(ed.x,ed.y)))*.55;
        // calm: the city dims while a visitor reads, and lights up in flight
        vec3 c=base*mix(1.,.34,calm)+vec3(1.7,.2,.07)*max(line,cross_)*pulse*mix(1.,.16,calm);
        gl_FragColor=vec4(mix(c,fogColor,fog),1.);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max), o = new THREE.Object3D();
  let n = 0; const spots: THREE.Matrix4[] = [];
  for (let i = 0; i < max * 6 && n < max; i++) {
    const z = 10 - rand() * (length + 130), side = rand() < 0.5 ? -1 : 1, x = side * (13 + Math.pow(rand(), 1.5) * 85);
    const w = 3.5 + rand() * 7, d = 3.5 + rand() * 7;
    // The opening is an open plain; the city thickens as you fly in.
    if (z > -92 || !clear(x, z, Math.max(w, d) * 0.75 + 3)) continue;
    const h = (14 + rand() * 46) * (0.6 + Math.min(1, -z / 260) * 0.7);
    o.position.set(x, h / 2 - 12, z); o.scale.set(w, h, d); o.updateMatrix(); spots.push(o.matrix.clone()); n++;
  }
  // Nearest first along the flight, so the graphics card skips towers hidden behind others.
  spots.sort((a, b) => b.elements[14] - a.elements[14]).forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.renderOrder = 1; mesh.count = n; mesh.frustumCulled = false; group.add(mesh);

  // Ground: a dark plate with a fine grid that catches the horizon light.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, length + 700), new THREE.ShaderMaterial({
    uniforms: mat.uniforms,
    vertexShader: "varying vec2 w; varying float vD; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xz; vec4 m=viewMatrix*p; vD=-m.z; gl_Position=projectionMatrix*m; }",
    fragmentShader: /* glsl */ `varying vec2 w; varying float vD; uniform float t, fogDensity, calm; uniform vec3 fogColor;
      void main(){ vec2 g=abs(fract(w/9.)-.5); vec2 a=fwidth(w/9.); float l=max(smoothstep(.5-a.x*1.5,.5,g.x),smoothstep(.5-a.y*1.5,.5,g.y))*clamp(1.-a.y*3.,0.,1.);
      vec3 c=vec3(.03,.002,.012)+vec3(.55,.03,.02)*l*mix(.5,.2,calm); gl_FragColor=vec4(mix(c,fogColor,1.-exp(-pow(vD*fogDensity,2.))),1.); }`,
  }));
  ground.renderOrder = 2; ground.rotation.x = -Math.PI / 2; ground.position.set(0, -12, -length / 2); group.add(ground);

  // Long light rails that cross the path.
  const rail = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(COLOR.hot).multiplyScalar(1.7) }), 32);
  for (let i = 0; i < 32; i++) {
    o.position.set(0, (i % 2 ? 15 : -7) + rand() * 6, -78 - i * (length - 40) / 32); o.rotation.set(0, (rand() - 0.5) * 0.7, (rand() - 0.5) * 0.14);
    o.scale.set(240, 0.16, 0.16); o.updateMatrix(); rail.setMatrixAt(i, o.matrix);
  }
  rail.frustumCulled = false; group.add(rail);
  return { group, uniforms: mat.uniforms, rail: rail.material };
}
