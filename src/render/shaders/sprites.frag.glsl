#version 300 es
precision highp float;
in vec2 vLocal,vScreen;
in vec4 vColor;
flat in vec2 vKind;
out vec4 outColor;
uniform sampler2D uEffect,uAtlas;
uniform int uAtlasCount;
uniform vec2 uResolution,uGrid,uCell;
void main(){
 if(vKind.y<.5&&texture(uEffect,(floor(vScreen*uResolution/uCell)+.5)/uGrid).r>.5)discard;
 float alpha;
 if(vKind.x<0.)alpha=1.-smoothstep(.38,.5,length(vLocal-.5));
 else alpha=texture(uAtlas,vec2((vKind.x+vLocal.x)/float(uAtlasCount),vLocal.y)).r;
 if(alpha<.01)discard;
 outColor=vec4(vColor.rgb,vColor.a*alpha);
}
