import type { AppState } from '../state';
export function installKeyboard(state:AppState,callbacks:{start:()=>void;camera:(delta:number)=>void;fullscreen:()=>void;changed:()=>void}):()=>void{
  const down=(event:KeyboardEvent)=>{
    const target=event.target as HTMLElement|null;if(target?.matches('input,textarea,select')||target?.isContentEditable)return;
    const key=event.key.toLowerCase();if(key==='z')state.keyPixelate=true;if(event.repeat)return;
    if([' ','arrowleft','arrowright','enter'].includes(key))event.preventDefault();
    if(!state.started){if(key==='enter')callbacks.start();if(key==='arrowleft'||key==='arrowright')callbacks.camera(key==='arrowleft'?-1:1);return;}
    const now=performance.now();
    if(key===' ')state.change(now,state.mode,!state.camera);
    else if(/^[1-4]$/.test(key))state.change(now,Number(key)-1,false);
    else if(key==='g')state.burst(now);
    else if(key==='p')state.particles=!state.particles;
    else if(key==='u')state.reverse=!state.reverse;
    else if(key==='m')state.mirror=!state.mirror;
    else if(key==='d')state.debug=!state.debug;
    else if(key==='h')state.help=!state.help;
    else if(key==='f')callbacks.fullscreen();
    callbacks.changed();
  };
  const up=(event:KeyboardEvent)=>{if(event.key.toLowerCase()==='z')state.keyPixelate=false;};const release=()=>{state.keyPixelate=false;};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',release);document.addEventListener('visibilitychange',release);
  return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',release);};
}
