import { Pane } from 'tweakpane';
import { SETTING_RANGES, type Settings } from '../config';
import { loadPreset, savePreset, validatePreset } from '../presets';
import type { InferencePath } from '../vision/types';
export class DebugPanel {
  private pane:Pane;
  private metrics:HTMLPreElement;
  private error:HTMLDivElement;
  private pathStatus:HTMLDivElement;
  private slot={slot:1};
  private path={path:'direct' as InferencePath};
  private input=document.createElement('input');
  private disposed=false;
  constructor(private element:HTMLElement,private settings:Settings,onSettings:()=>void,onPath:(path:InferencePath)=>Promise<void>,getPath:()=>InferencePath){
    this.metrics=document.createElement('pre');this.metrics.id='metrics';element.append(this.metrics);this.error=document.createElement('div');this.error.id='panel-error';element.append(this.error);
    this.pathStatus=document.createElement('div');this.pathStatus.id='path-status';this.pathStatus.textContent=`ACTIVE PATH: ${getPath()}`;element.append(this.pathStatus);
    const container=document.createElement('div');element.append(container);this.pane=new Pane({title:'ASCII WEBCAM',container});
    const groups:Record<string,(keyof Settings)[]>={TONE:['brightness','contrast','gamma','blackPoint'],SMOOTHING:['emaAlpha','glyphHysteresis'],GRID:['cellScaleBase','bgBlockBrightness'],SUBJECT:['bgDarken'],PARTICLES:['particleDensity'],DETECTORS:['segmenter','objects','gestures','face','objectScore','gestureScore'],PERFORMANCE:['autoDegrade']};
    for(const [title,keys] of Object.entries(groups)){const folder=this.pane.addFolder({title,expanded:title==='TONE'});for(const key of keys){const range=SETTING_RANGES[key];const params=key==='cellScaleBase'?{options:{'2 ×':2,'3 ×':3}}:range?{min:range[0],max:range[1],step:.01}:{};folder.addBinding(settings,key,params).on('change',onSettings);}}
    const perf=this.pane.addFolder({title:'INFERENCE PATH / COMPARE',expanded:false});const pathBinding=perf.addBinding(this.path,'path',{options:{'Direct video (default)':'direct','Worker (same resolution)':'worker'}});
    let pathBusy=false;
    pathBinding.on('change',event=>{
      // Tweakpane refresh emits the same event as input; never start another path during recovery.
      if(pathBusy||event.value===getPath())return;
      const requested=event.value;pathBusy=true;pathBinding.disabled=true;
      this.pathStatus.textContent=`LOADING PATH: ${requested}`;this.report('LOADING PATH…');
      void onPath(requested).then(()=>{if(this.disposed)return;this.pathStatus.textContent=`ACTIVE PATH: ${getPath()}`;this.report('');}).catch(error=>{
        if(this.disposed)return;
        const message=error instanceof Error?error.message:String(error);
        this.path.path=getPath();pathBinding.refresh();
        this.pathStatus.textContent=`ACTIVE PATH: ${getPath()} · ${requested} FAILED: ${message}`;
        this.report(`${requested.toUpperCase()} PATH FAILED: ${message}`);
        console.warn(`Inference path ${requested} failed; current path ${getPath()}`,error);
      }).finally(()=>{pathBusy=false;if(!this.disposed)pathBinding.disabled=false;});
    });
    const presets=this.pane.addFolder({title:'PRESETS',expanded:false});presets.addBinding(this.slot,'slot',{options:{'1':1,'2':2,'3':3}});
    const attempt=(action:()=>void,success='')=>{try{action();this.report(success);}catch(error){this.report(error instanceof Error?error.message:String(error));}};
    presets.addButton({title:'SAVE SLOT'}).on('click',()=>attempt(()=>savePreset(this.slot.slot,this.settings),`SAVED SLOT ${this.slot.slot}`));
    presets.addButton({title:'LOAD SLOT'}).on('click',()=>attempt(()=>{Object.assign(this.settings,loadPreset(this.slot.slot));this.pane.refresh();onSettings();},`LOADED SLOT ${this.slot.slot}`));
    presets.addButton({title:'EXPORT JSON'}).on('click',()=>attempt(()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(this.settings,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`asciiwebcam-preset-${this.slot.slot}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));
    this.input.type='file';this.input.accept='.json,application/json';this.input.hidden=true;element.append(this.input);
    presets.addButton({title:'IMPORT JSON'}).on('click',()=>this.input.click());this.input.addEventListener('change',()=>{const file=this.input.files?.[0];if(!file)return;if(file.size>10000){this.report('PRESET TOO LARGE');return;}void file.text().then(text=>attempt(()=>{const next=validatePreset(JSON.parse(text));Object.assign(this.settings,next);this.pane.refresh();onSettings();})).catch(error=>this.report(String(error)));this.input.value='';});
  }
  update(text:string):void{this.metrics.textContent=text;}
  report(text:string):void{this.error.textContent=text;}
  show(visible:boolean):void{this.element.hidden=!visible;}
  close():void{this.disposed=true;this.pane.dispose();}
}
