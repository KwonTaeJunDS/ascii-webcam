#version 300 es
precision highp float;
layout(location=0) in vec4 aPosition;
layout(location=1) in vec4 aColor;
layout(location=2) in vec2 aKind;
uniform vec2 uResolution;
out vec2 vLocal,vScreen;
out vec4 vColor;
flat out vec2 vKind;
void main(){
 vec2 corner=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
 vec2 pixel=aPosition.xy+(corner-.5)*aPosition.zw;
 gl_Position=vec4(pixel/uResolution*vec2(2,-2)+vec2(-1,1),0,1);
 vLocal=corner;vScreen=pixel/uResolution;vColor=aColor;vKind=aKind;
}
