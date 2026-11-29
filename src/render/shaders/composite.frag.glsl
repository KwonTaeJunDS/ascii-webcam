#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uGridColor,uGridMeta,uDetailColor,uDetailMeta,uEffect,uAtlas;
uniform vec2 uGrid,uDetailGrid,uResolution,uCell;
uniform float uScale,uTime,uBlock,uDarken,uDetail,uEdge,uGlitch,uNoise;
uniform vec4 uFace;
uniform vec4 uContent;
uniform bool uDetailEnabled,uHasMask;
uniform int uMode,uAtlasCount,uMatrixStart,uMatrixCount,uObjectCount;
uniform vec4 uBoxes[5];
uniform vec4 uObjectData[5];
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 palette(float l,int mode){
 if(mode==1){if(l>.85)return vec3(.8,1,.867);return l<.5?mix(vec3(0,.231,.094),vec3(0,.702,.29),l*2.):mix(vec3(0,.702,.29),vec3(0,1,.4),(l-.5)*2.);}
 if(mode==2)return l>.85?vec3(.902,.984,1):mix(vec3(0,.188,.227),vec3(0,.898,1),l);
 if(mode==3)return l<.5?mix(vec3(.102,.059,0),vec3(.478,.29,0),l*2.):mix(vec3(.478,.29,0),vec3(1,.69,0),(l-.5)*2.);
 return vec3(l);
}
float glyph(int index,vec2 local){vec2 tile=vec2((float(index)+local.x)/float(uAtlasCount),local.y);return texture(uAtlas,tile).r;}
void main(){
 vec2 q=vec2(vUV.x,1.-vUV.y); vec2 px=q*uResolution; vec2 cell=uCell*uScale;vec2 coord=floor(px/cell);vec2 baseCoord=floor((coord+.5)*uScale);vec2 sampleQ=(baseCoord+.5)*uCell/uResolution;
 if(any(lessThan(q,uContent.xy))||any(greaterThan(q,uContent.xy+uContent.zw))){outColor=vec4(.008,.012,.039,1);return;}
 vec2 local=fract(px/cell);vec2 lookup=(baseCoord+.5)/uGrid;
 vec4 face=uFace; bool nearFace=all(greaterThan(q,face.xy-face.zw*.3))&&all(lessThan(q,face.xy+face.zw*1.3));
 bool detail=uDetailEnabled&&uScale<1.1&&nearFace&&hash(floor(px/vec2(8,16)))<uDetail;
 if(detail){cell=vec2(8,16);coord=floor(px/cell);sampleQ=(coord+.5)*cell/uResolution;local=fract(px/cell);lookup=(coord+.5)/uDetailGrid;}
 vec2 texQ=vec2(lookup.x,1.-lookup.y);
 vec4 col=detail?texture(uDetailColor,texQ):texture(uGridColor,texQ);
 vec4 meta=detail?texture(uDetailMeta,texQ):texture(uGridMeta,texQ);
 vec4 effect=texture(uEffect,(floor(sampleQ*uResolution/uCell)+.5)/uGrid);
 float subject=uHasMask?smoothstep(.3,.7,effect.r):1.; float dark=mix(uDarken,1.,subject);
 float lum=clamp(col.a+meta.g*.2,0.,1.); float ref=meta.r; int mode=uMode;
 int kind=int(round(effect.g*255.));float strength=effect.b;
 float wave=0.; float localGlitch=0.;
 for(int i=0;i<5;i++){if(i>=uObjectCount)break; vec4 box=uBoxes[i];vec4 obj=uObjectData[i];
  bool inside=all(greaterThan(q,box.xy))&&all(lessThan(q,box.xy+box.zw));
  if(inside&&uTime-obj.z<.15)localGlitch=max(localGlitch,obj.y);
  if(int(obj.x)==2){float elapsed=max(0.,uTime-obj.z);float latest=floor(elapsed/.8)*.8;float distancePx=length((q-(box.xy+box.zw*.5))*uResolution);
   for(int r=0;r<3;r++){float born=latest-float(r)*.8;if(born<0.)continue;float rr=(elapsed-born)*300.;if(rr>500.)continue;float ring=1.-smoothstep(10.,32.,abs(distancePx-rr));wave=max(wave,ring*(1.-rr/500.)*obj.y);}
  }
 }
 lum=clamp(lum+wave*.3,0.,1.);
 int index=int(floor(clamp(ref,0.,.9999)*14.));
 if(subject<.5&&kind==0)index=min(index,2);
 float phase=hash(coord+vec2(17.));float seed=hash(coord+vec2(floor(uTime*30.),39.));
 float noiseLum=seed<uNoise*.15?(hash(coord+vec2(floor(uTime*30.),127.))-.5)*.2*uNoise:0.;
 lum=clamp(lum+noiseLum,0.,1.);
 if(mode==1)index=uMatrixStart+int(hash(coord+vec2(floor(uTime*.05+phase),71.))*float(uMatrixCount));
 if(mode==2)index=14+int(mod(floor(hash(coord+93.)*2.)+floor(uTime*.03+phase),2.));
 if(kind==2&&strength>0.01){index=14+int(mod(floor(hash(coord+44.)*2.)+floor(uTime*.1+phase),2.));lum=min(1.,lum*mix(1.,1.5,strength));}
 if(kind==3&&strength>0.01)index=uMatrixStart+int(hash(coord+floor(uTime*10.))*float(uMatrixCount));
 float edgeBand=uEdge*.25;bool atEdge=min(min(q.x,1.-q.x),min(q.y,1.-q.y))<edgeBand;
 float randomize=max(max(uGlitch*.15,localGlitch*.3),max(meta.g*.5,uNoise*.15));if(atEdge)randomize=max(randomize,.2*uEdge);
 if(seed<randomize)index=mode==2?14+int(hash(coord+uTime)*2.):mode==1?uMatrixStart+int(hash(coord+uTime)*float(uMatrixCount)):int(hash(coord+uTime)*14.);
 if(subject<.5&&kind==0&&(mode==0||mode==3))index=min(index,2);
 if(mode==1||mode==2){if(lum<.08)index=0;}
 vec3 color;
 if(mode==0){vec3 warm=col.rgb*vec3(1.08,1.,.88);color=mix(vec3(dot(warm,vec3(.2126,.7152,.0722))),warm,.9);color+=vec3(meta.g*.2+wave*.3+noiseLum);}
 else color=palette(lum,mode);
 color*=dark;
 if(kind==2)color=mix(color,mode==2?vec3(1):palette(lum,2),strength);
 if(kind==3)color=mix(color,mode==1?vec3(1):vec3(0,1,.4)*max(.15,lum),strength);
 float offset=(seed-.5)*(localGlitch*16.+wave*4.+(atEdge?uEdge*24.:0.));local.x=fract(local.x+offset/cell.x);
 float ink=glyph(index,local); vec3 background=color*uBlock;
 outColor=vec4(mix(background,color,ink),1.);
}
