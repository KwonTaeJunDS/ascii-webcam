import test from 'node:test';
import assert from 'node:assert/strict';
import { AppState } from '../src/state';
import { DEFAULT_SETTINGS } from '../src/config';
import { validatePreset } from '../src/presets';
import { contentRect, mapBox } from '../src/render/coordinates';
import { AutoDegrade } from '../src/perf/degrade';
import { ParticleSystem } from '../src/render/particles';

test('transition cuts at150ms; common cooldown rejects repeated burst',()=>{
  const state=new AppState();assert.equal(state.change(1000,2,true),true);state.update(1149,16,false);assert.equal(state.mode,0);assert.equal(state.camera,false);state.update(1150,16,false);assert.equal(state.mode,2);assert.equal(state.camera,true);assert.equal(state.burst(1699),false);assert.equal(state.burst(1700),true);assert.equal(state.change(2300,1),false);
});
test('pixelation eases in and release preserves continuity',()=>{
  const state=new AppState();state.update(1000,16,true);state.update(1750,16,true);assert.equal(state.pixelScale,1.75);state.update(1751,16,false);assert.equal(state.pixelScale,1.75);state.update(2001,16,false);assert.equal(state.pixelScale,1.1875);state.update(2251,16,false);assert.equal(state.pixelScale,1);
});
test('4:3 boxes aspect fit and mirror exactly once',()=>{
  const content=contentRect(640,480);assert.deepEqual(content,{x:.125,y:0,width:.75,height:1});const mapped=mapBox({x:.1,y:.2,width:.2,height:.3},content,true);assert.ok(Math.abs(mapped.x-.65)<1e-12);assert.ok(Math.abs(mapped.width-.15)<1e-12);assert.equal(mapped.y,.2);assert.equal(mapped.height,.3);
});
test('preset import rejects missing, nonfinite, invalid grid and out-of-range values',()=>{
  assert.deepEqual(validatePreset(DEFAULT_SETTINGS),DEFAULT_SETTINGS);for(const bad of [{},{...DEFAULT_SETTINGS,gamma:Infinity},{...DEFAULT_SETTINGS,cellScaleBase:2.5},{...DEFAULT_SETTINGS,segmenter:1},{...DEFAULT_SETTINGS,brightness:9}])assert.throws(()=>validatePreset(bad));
});
test('quality degrades gradually, restores, and OFF clears history',()=>{
  const quality=new AutoDegrade();let now=0;for(let i=0;i<75;i++){now+=50;quality.update(now,50,true);}assert.equal(quality.stage,1);for(let i=0;i<360;i++){now+=1000/30;quality.update(now,1000/30,true);}assert.equal(quality.stage,0);quality.stage=3;quality.update(now+1,50,false);assert.equal(quality.stage,0);quality.update(now+2,50,true);assert.equal(quality.stage,0);
});
test('quality degrades during genuine 1FPS stalls with jitter',()=>{
  const quality=new AutoDegrade();let now=0;
  for(const dt of [1040,930,1010,1070]){now+=dt;quality.update(now,dt,true);}
  assert.equal(quality.stage,1);
  for(const dt of [970,1040,990,1030]){now+=dt;quality.update(now,dt,true);}
  assert.equal(quality.stage,2);
});
test('cup first seen late emits20/s, no uptime backlog, fades with track',()=>{
  const particles=new ParticleSystem();const object={id:1,label:'cup' as const,box:{x:.2,y:.5,width:.2,height:.2},score:1,opacity:1,createdAt:60000,lastSeen:60000};let count=0;
  for(let i=0;i<30;i++){const sprites=particles.update(60000+i*1000/30,1/30,0,false,false,0,[object],b=>b,2,16,73);count=sprites.glyphs.length;}
  assert.ok(count>=19&&count<=20,`${count}`);object.opacity=.25;const faded=particles.update(61000,1/30,0,false,false,0,[object],b=>b,2,16,73);assert.ok(faded.glyphs.every(s=>s[7]<=.25));assert.equal(particles.update(61001,1/30,0,false,false,0,[],b=>b,2,16,73).glyphs.length,0);
});
