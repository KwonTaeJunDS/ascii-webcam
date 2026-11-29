#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uScene,uVideo;
uniform vec2 uResolution;
uniform vec4 uContent;
uniform float uTime,uGlitch,uEdge;
uniform bool uCamera,uMirror;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 source(vec2 uv){
 if(!uCamera)return texture(uScene,clamp(uv,0.,1.)).rgb;
 vec2 q=vec2(uv.x,1.-uv.y);q=(q-uContent.xy)/uContent.zw;
 if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))return vec3(.008,.012,.039);
 if(uMirror)q.x=1.-q.x;
 return texture(uVideo,vec2(q.x,1.-q.y)).rgb;
}
void main(){
 float row=floor(vUV.y*uResolution.y/16.);float rand=hash(vec2(row,floor(uTime*30.)));
 float edge=uCamera?0.:uEdge*step(min(min(vUV.x,1.-vUV.x),min(vUV.y,1.-vUV.y)),uEdge*.25);
 float offset=rand<.2?((rand-.1)*400.)*(uGlitch+edge*.5)/uResolution.x:0.;
 vec2 uv=vUV+vec2(offset,0);float shift=(2.+hash(vec2(uTime))*6.)*uGlitch/uResolution.x;
 vec3 color=vec3(source(uv+vec2(shift,0)).r,source(uv).g,source(uv-vec2(shift,0)).b);
 outColor=vec4(clamp(color,0.,1.),1.);
}
