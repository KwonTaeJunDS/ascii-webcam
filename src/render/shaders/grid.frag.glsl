#version 300 es
precision highp float;
in vec2 vUV;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outMeta;
uniform sampler2D uVideo,uPrevious,uMeta;
uniform vec2 uGrid;
uniform vec2 uCell,uResolution;
uniform vec4 uContent;
uniform vec4 uTone;
uniform float uAlpha,uHysteresis,uDt;
uniform bool uMirror,uReset;
void main(){
 vec2 q=vec2(vUV.x,1.-vUV.y); vec2 center=(floor(q*uGrid)+.5)*uCell/uResolution;
 vec3 rgb=vec3(0); float valid=0.;
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
  vec2 p=center+(vec2(x,y)-1.5)*uCell/uResolution/4.;
  p=(p-uContent.xy)/uContent.zw;
  if(all(greaterThanEqual(p,vec2(0)))&&all(lessThanEqual(p,vec2(1)))){
   if(uMirror)p.x=1.-p.x;
   rgb+=texture(uVideo,vec2(p.x,1.-p.y)).rgb; valid+=1.;
  }
 }
 rgb/=16.; float lum=dot(rgb,vec3(.2126,.7152,.0722));
 float corrected=pow(clamp((lum-uTone.w)/(1.-uTone.w)*uTone.y+uTone.x,0.,1.),uTone.z);
 rgb*=corrected/max(.0001,lum); rgb=clamp(rgb,0.,1.);
 vec4 prev=texture(uPrevious,vUV); vec4 meta=texture(uMeta,vUV);
 float alpha=1.-pow(1.-uAlpha,uDt*30.);
 vec4 current=vec4(rgb,corrected);
 outColor=uReset?current:mix(prev,current,alpha);
 float reference=uReset?corrected:meta.r;
 if(abs(outColor.a-reference)>uHysteresis)reference=outColor.a;
 float trail=max(meta.g*pow(.85,uDt*30.),abs(corrected-meta.b)>.08?1.:0.);
 outMeta=vec4(reference,uReset?0.:trail,corrected,valid/16.);
}
