import * as T from 'three';
import { Game } from '../src/game';
import { SECTOR_VISUALS } from '../src/sectors';
import type { SpaceEnvironment } from '../src/environment';

// DEV-only GPU regression: inspect nearby world directions, not sphere UVs.
const result=document.querySelector<HTMLPreElement>('#result')!;
const game=new Game(document.querySelector<HTMLElement>('#scene')!,{
  update(){},phase(){},toast(){},help(){},sound(){},
});
await game.init();game.renderer.setAnimationLoop(null);game.audio.start=()=>{};
const sim=game as unknown as {cosmos:SpaceEnvironment;tickFlight(dt:number):void};
const sky=sim.cosmos.root.getObjectByName('Панорама сектора') as T.Mesh<T.SphereGeometry,T.ShaderMaterial>;
sim.cosmos.setSector(2);
const material=sky.material, target=new T.WebGLRenderTarget(129,129);
const isolated=new T.Scene();
const cloudSphere=new T.Mesh(sky.geometry,material);isolated.add(cloudSphere);
const camera=new T.PerspectiveCamera(.002,1,.1,1500);
const sample=(direction:T.Vector3):number[]=>{
  camera.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),direction.clone().normalize());
  game.renderer.setRenderTarget(target);game.renderer.render(isolated,camera);
  const pixel=new Uint8Array(4);game.renderer.readRenderTargetPixels(target,64,64,1,1,pixel);
  return [...pixel.slice(0,3)];
};
const spread=(pixels:number[][])=>Math.max(...pixels.flatMap((a,i)=>pixels.slice(i+1).map(b=>
  a.reduce((sum,value,c)=>sum+Math.abs(value-b[c]),0)/3)));
const epsilon=.0001;
const nearby={
  north:[[epsilon,1,0],[0,1,epsilon],[-epsilon,1,0],[0,1,-epsilon]],
  south:[[epsilon,-1,0],[0,-1,epsilon],[-epsilon,-1,0],[0,-1,-epsilon]],
  longitudeSeam:[[epsilon,0,1],[-epsilon,0,1]],
  blendXY:[[1+epsilon,1-epsilon,0],[1-epsilon,1+epsilon,0]],
  blendYZ:[[0,1+epsilon,1-epsilon],[0,1-epsilon,1+epsilon]],
  blendXZ:[[1+epsilon,0,1-epsilon],[1-epsilon,0,1+epsilon]],
};
const continuity:{sector:number;direction:string;delta:number}[]=[];
for(let sector=2;sector<=SECTOR_VISUALS.length;sector++) {
  sim.cosmos.setSector(sector);
  for(const [name,directions] of Object.entries(nearby)) {
    const delta=spread(directions.map(d=>sample(new T.Vector3(...d))));
    continuity.push({sector,direction:name,delta:Number(delta.toFixed(2))});
  }
}
// Positive control: the old repeated sphere UV projection must fail the same
// pole check. This guards against a probe that passes any blank/blurred image.
sim.cosmos.setSector(2);
const oldMap=(material.uniforms.panorama.value as T.Texture).clone();
oldMap.wrapS=oldMap.wrapT=T.RepeatWrapping;
oldMap.repeat.set(-2.6,1.65);oldMap.offset.set(.45,-.25);oldMap.needsUpdate=true;
const oldMaterial=new T.MeshBasicMaterial({map:oldMap,color:material.uniforms.tint.value,
  side:T.BackSide,depthWrite:false,fog:false,toneMapped:false});
cloudSphere.material=oldMaterial as unknown as T.ShaderMaterial;
const oldPoleDelta=spread(nearby.north.map(d=>sample(new T.Vector3(...d))));
game.renderer.setRenderTarget(null);target.dispose();oldMap.dispose();oldMaterial.dispose();

const headings:T.Vector3[]=[];
for(const axis of [0,1,2])for(const sign of [-1,1]) {
  const d=new T.Vector3();d.setComponent(axis,sign);headings.push(d);
}
for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])headings.push(new T.Vector3(x,y,z).normalize());
const gl=game.renderer.getContext(), errors:number[]=[], scenes:{sector:number;view:string;frames:number;minMean:number;minPeak:number}[]=[];
let frameCount=0;
for(let sector=1;sector<=SECTOR_VISUALS.length;sector++)for(const view of ['cockpit','chase'] as const) {
  game.start('freeflight');game.autoFire=false;game.freeFlight.throttle=0;game.run.sector=sector;
  sim.cosmos.setSector(sector);game.rocks.forEach(rock=>{rock.wait=999;rock.root.visible=false;});
  if(view==='chase')game.toggleFlightView();
  const means:number[]=[],peaks:number[]=[];
  for(const heading of headings) {
    game.freeFlight.heading.setFromUnitVectors(new T.Vector3(0,0,-1),heading);
    game.freeFlight.resetCamera(game.camera,view);
    for(let frame=0;frame<2;frame++) {
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      sim.tickFlight(1/60);game.composer.render();frameCount++;
      const pixels=new Uint8Array(gl.drawingBufferWidth*4);let total=0,peak=0;
      for(const y of [.35,.55,.75]) {
        gl.readPixels(0,Math.floor(gl.drawingBufferHeight*y),gl.drawingBufferWidth,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        for(let i=0;i<pixels.length;i+=4){const level=(pixels[i]+pixels[i+1]+pixels[i+2])/3;total+=level;peak=Math.max(peak,level);}
      }
      means.push(total/(gl.drawingBufferWidth*3));peaks.push(peak);
      const error=gl.getError();if(error)errors.push(error);
    }
  }
  scenes.push({sector,view,frames:means.length,minMean:Number(Math.min(...means).toFixed(2)),minPeak:Number(Math.min(...peaks).toFixed(2))});
}
game.pause();
const passed=continuity.every(check=>check.delta<=3)&&oldPoleDelta>10
  &&errors.length===0&&scenes.every(scene=>scene.minMean>1&&scene.minPeak>10);
result.textContent=JSON.stringify({passed,frames:frameCount,directions:headings.length,glErrors:errors,
  oldPoleDelta:Number(oldPoleDelta.toFixed(2)),maxDirectionDelta:Math.max(...continuity.map(c=>c.delta)),continuity,scenes,
  assumptions:{oldProjection:'known failing positive control',isolatedSampling:'nearby directions on real sky material',views:'all seven visual worlds; seventh is endless only'}},null,2);
result.dataset.complete='true';
