import { OUTPUT } from './config';
export class Camera {
  readonly video=document.createElement('video');
  devices:MediaDeviceInfo[]=[];
  selected=0;
  private stream:MediaStream|null=null;
  private frameCallback=0;
  private raf=0;
  private generation=0;
  private onFrame:((now:number,frameId:number)=>void)|null=null;
  private frameId=0;
  private demoRaf=0;
  readonly demo=new URLSearchParams(location.search).get('demo')==='1';
  constructor(){this.video.muted=true;this.video.playsInline=true;}
  async init():Promise<void>{
    if(this.demo){await this.startDemo();return;}
    await this.open();this.devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');const active=this.stream?.getVideoTracks()[0]?.getSettings().deviceId;this.selected=Math.max(0,this.devices.findIndex(d=>d.deviceId===active));
  }
  async select(delta:number):Promise<void>{if(this.demo||!this.devices.length)return;this.selected=(this.selected+delta+this.devices.length)%this.devices.length;await this.open(this.devices[this.selected].deviceId);}
  private async open(deviceId?:string):Promise<void>{
    this.stopStream();const video:MediaTrackConstraints={width:{ideal:OUTPUT.width},height:{ideal:OUTPUT.height},frameRate:{ideal:30},...(deviceId?{deviceId:{exact:deviceId}}:{})};
    try{this.stream=await navigator.mediaDevices.getUserMedia({video,audio:false});}
    catch(error){if(error instanceof DOMException&&(error.name==='NotAllowedError'||error.name==='NotFoundError'))throw error;this.stream=await navigator.mediaDevices.getUserMedia({video:{...video,width:{ideal:1280},height:{ideal:720}},audio:false});}
    this.video.srcObject=this.stream;await this.video.play();this.schedule();
  }
  startFrames(callback:(now:number,frameId:number)=>void):void{this.onFrame=callback;this.schedule();}
  private schedule():void{
    this.cancelCallbacks();const generation=++this.generation;
    const next=(now:number)=>{if(generation!==this.generation)return;this.frameId++;this.onFrame?.(now,this.frameId);this.frameCallback=this.video.requestVideoFrameCallback(next);};
    const supportsFrames=typeof this.video.requestVideoFrameCallback==='function';
    if(supportsFrames)this.frameCallback=this.video.requestVideoFrameCallback(next);
    else{let last=-1;const video=this.video;const fallback=(now:number)=>{if(generation!==this.generation)return;if(video.currentTime!==last){last=video.currentTime;this.onFrame?.(now,++this.frameId);}this.raf=requestAnimationFrame(fallback);};this.raf=requestAnimationFrame(fallback);}
  }
  private async startDemo():Promise<void>{
    const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const c=canvas.getContext('2d')!;
    const draw=(now:number)=>{const t=now/1000;c.fillStyle='#172237';c.fillRect(0,0,1280,720);const gradient=c.createLinearGradient(0,0,1280,720);gradient.addColorStop(0,'#244454');gradient.addColorStop(1,'#bd7843');c.fillStyle=gradient;c.fillRect(50,60,1180,600);c.fillStyle='#ccba86';c.fillRect(510+Math.sin(t)*80,150,240,410);c.fillStyle='#59855a';c.beginPath();c.arc(360,360,120,0,Math.PI*2);c.fill();c.fillStyle='#dcd7b8';c.fillRect(900,300+Math.sin(t*2)*50,140,180);this.demoRaf=requestAnimationFrame(draw);};draw(0);
    this.stream=canvas.captureStream(30);this.video.srcObject=this.stream;await this.video.play();this.schedule();
  }
  get label():string{return this.demo?'DEVELOPMENT SYNTHETIC VIDEO · REAL MODELS':this.devices[this.selected]?.label||'Webcam';}
  private cancelCallbacks():void{if(this.frameCallback)this.video.cancelVideoFrameCallback(this.frameCallback);if(this.raf)cancelAnimationFrame(this.raf);this.frameCallback=this.raf=0;}
  private stopStream():void{this.cancelCallbacks();this.generation++;this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;}
  close():void{this.stopStream();cancelAnimationFrame(this.demoRaf);this.video.srcObject=null;}
}
