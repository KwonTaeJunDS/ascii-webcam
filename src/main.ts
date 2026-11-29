import './style.css';
import { VISION_DEFAULTS } from './config';
import { Camera } from './camera';
import { AppState } from './state';
import { Renderer } from './render/renderer';
import { VisionScheduler } from './vision/scheduler';
import { TASK_NAMES, type InferencePath } from './vision/types';
import { installKeyboard } from './input/keyboard';
import { StartScreen } from './ui/startScreen';
import { DebugPanel } from './ui/debugPanel';
import { HELP } from './ui/help';
import { restorePreset } from './presets';
import { FpsMonitor } from './perf/fpsMonitor';
import { AutoDegrade } from './perf/degrade';

const canvas=document.querySelector<HTMLCanvasElement>('#screen')!;
const screen=new StartScreen(document.querySelector<HTMLElement>('#start')!);
const state=new AppState(),camera=new Camera(),fps=new FpsMonitor(),quality=new AutoDegrade();
const settings=restorePreset();
const vision=new VisionScheduler({...VISION_DEFAULTS,rates:{...VISION_DEFAULTS.rates},objectScore:settings.objectScore,gestureScore:settings.gestureScore});
let renderer:Renderer|null=null,panel:DebugPanel|null=null,ready=false,switching=false,closed=false;
let raf=0,lastPanel=0,lastCamera=0,cameraIntervals:number[]=[];
const help=document.querySelector<HTMLElement>('#help')!;help.textContent=HELP+(camera.demo?'\n\nDEVELOPMENT TEST INPUT · AI MODELS ARE REAL':'');
const onSettings=()=>{for(const name of TASK_NAMES)vision.setEnabled(name,settings[name]);vision.setThresholds(settings.objectScore,settings.gestureScore);vision.setRates({...VISION_DEFAULTS.rates,objects:VISION_DEFAULTS.rates.objects*(quality.stage>=4?.5:1)});};
const syncUI=()=>{panel?.show(state.debug);help.hidden=!state.help;document.body.classList.toggle('debug',state.debug||state.help);};
const progress=(done:number,total:number,task:string,delegate:string)=>{screen.models=`> LOADING MODELS [${'#'.repeat(Math.round(done/total*10)).padEnd(10,'.')}] ${done}/${total} ${task} ${delegate}`;screen.render();};
const switchPath=async(path:InferencePath)=>{if(switching||closed)throw new Error('PATH CHANGE UNAVAILABLE');switching=true;try{await vision.switchPath(path);if(closed)return;onSettings();renderer?.reset();}catch(error){if(!closed&&path!=='direct'){await vision.switchPath('direct');if(!closed){onSettings();renderer?.reset();}}throw error;}finally{switching=false;if(!closed){fps.reset();quality.reset(performance.now());}}};
const removeKeyboard=installKeyboard(state,{
  start:()=>{if(!ready||switching)return;state.started=true;screen.hide();document.body.classList.add('started');},
  camera:delta=>{if(switching||!ready||camera.demo)return;switching=true;ready=false;screen.camera='> CAMERA ........ SWITCHING';screen.render();void camera.select(delta).then(()=>{vision.reset();renderer?.reset();screen.camera=`> CAMERA ........ OK [${camera.selected+1}/${camera.devices.length}] ${camera.label} (←/→ 변경)`;ready=true;screen.ready=true;screen.render();}).catch(error=>screen.fail(error)).finally(()=>{switching=false;});},
  fullscreen:()=>{const operation=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();void operation.catch(error=>panel?.report(`FULLSCREEN: ${String(error)}`));},changed:syncUI,
});

async function init():Promise<void>{
  try{
    renderer=new Renderer(canvas);
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;screen.fail(new Error('WEBGL CONTEXT LOST — 새로고침'));document.querySelector<HTMLElement>('#start')!.hidden=false;});
    const initialized=await Promise.allSettled([
      renderer.init(),
      camera.init().then(()=>{screen.camera=`> CAMERA ........ OK [${camera.selected+1}/${Math.max(1,camera.devices.length)}] ${camera.label}${camera.demo?'':' (←/→ 변경)'}`;screen.render();}),
      vision.init(progress),
    ]);
    const failed=initialized.find(result=>result.status==='rejected');if(failed?.status==='rejected')throw failed.reason;
    if(closed){await vision.close();camera.close();renderer.close();return;}
    panel=new DebugPanel(document.querySelector<HTMLElement>('#debug')!,settings,onSettings,switchPath,()=>vision.path);onSettings();
    ready=true;screen.ready=true;screen.render();
    camera.startFrames((now,frameId)=>{
      if(document.hidden||closed||switching)return;
      if(lastCamera){cameraIntervals.push(now-lastCamera);if(cameraIntervals.length>60)cameraIntervals.shift();}lastCamera=now;
      // Inference precedes upload: actual HTMLVideoElement, no direct-path bitmap/resize.
      vision.tick(camera.video,now,frameId);
      renderer?.upload(camera.video);
    });
    raf=requestAnimationFrame(frame);
  }catch(error){screen.fail(error);await vision.close();camera.close();renderer?.close();}
}
function frame(now:number):void{
  if(closed)return;raf=requestAnimationFrame(frame);if(document.hidden||switching)return;
  const dt=fps.frame(now);const snapshot=vision.snapshot;
  if(state.started){
    for(const event of vision.drainEvents()){if(event==='nextMode')state.change(now,(state.mode+1)%4,false);else if(event==='toggleCamera')state.change(now,state.mode,!state.camera);else if(event==='glitch')state.burst(now);else if(event==='reverseParticles')state.reverse=!state.reverse;}
    const glitch=state.update(now,dt,snapshot.gesture.pixelate);
    if(quality.update(now,dt,settings.autoDegrade))onSettings();
    renderer?.render(now,dt,state,settings,snapshot,quality.stage,glitch);
    vision.markDisplayed(performance.now());
  }else vision.drainEvents();
  if(now-lastPanel>250){lastPanel=now;const cameraFps=cameraIntervals.length?1000*cameraIntervals.length/cameraIntervals.reduce((a,b)=>a+b,0):0;const rows=TASK_NAMES.map(name=>{const s=vision.status[name];return `${name.padEnd(9)} ${s.state} ${s.delegate??'—'} ${s.resultHz.toFixed(1)}Hz\n  model ${s.modelP50.toFixed(1)}/${s.modelP95.toFixed(1)}ms (p50/p95)\n  callback→render ${s.latencyP50.toFixed(1)}/${s.latencyP95.toFixed(1)}ms\n  callback→result ${s.resultLatencyP50.toFixed(1)}/${s.resultLatencyP95.toFixed(1)}ms\n  arrival p95 ${s.arrivalP95.toFixed(1)}ms age ${s.ageMs.toFixed(0)}ms\n  prepare ${s.captureMs.toFixed(1)}ms roundtrip ${s.roundtripMs.toFixed(1)}ms${s.error?'\n  '+s.error:s.fallbackReason?'\n  '+s.fallbackReason:''}`;});
    panel?.update(`RENDER ${fps.fps.toFixed(1)} FPS · CAMERA ${cameraFps.toFixed(1)} FPS\nMODE ${state.camera?'CAMERA':state.modeName} · QUALITY ${quality.stage}/4\nTONE brightness ${settings.brightness.toFixed(2)} · contrast ${settings.contrast.toFixed(2)} · gamma ${settings.gamma.toFixed(2)}\nPATH ${vision.path}\nUploads ${renderer?.uploads??0} · model GPU: 확인 불가\nRenderer ${renderer?.gpu??'—'}\n${camera.demo?'DEV SYNTHETIC INPUT · REAL MODELS\n':''}\n${rows.join('\n')}`);
    canvas.dataset.mode=state.camera?'CAMERA':state.modeName;canvas.dataset.fps=fps.fps.toFixed(1);canvas.dataset.quality=String(quality.stage);canvas.dataset.path=vision.path;
  }
}
function close():void{if(closed)return;closed=true;cancelAnimationFrame(raf);removeKeyboard();camera.close();vision.close();renderer?.close();panel?.close();}
window.addEventListener('pagehide',close);
document.addEventListener('visibilitychange',()=>{state.keyPixelate=false;lastCamera=0;cameraIntervals=[];fps.reset();quality.reset(performance.now());if(!document.hidden){vision.reset();renderer?.reset();}});
void init();
