import { OUTPUT, RAMP, type Settings } from '../config';
import type { AppState } from '../state';
import type { Box, VisionSnapshot } from '../vision/types';
import { contentRect, mapBox } from './coordinates';
import { createGlyphAtlas } from './glyphAtlas';
import { ParticleSystem, type Sprite } from './particles';
import vertex from './shaders/fullscreen.vert.glsl?raw';
import gridFragment from './shaders/grid.frag.glsl?raw';
import compositeFragment from './shaders/composite.frag.glsl?raw';
import postFragment from './shaders/post.frag.glsl?raw';
import spriteVertex from './shaders/sprites.vert.glsl?raw';
import spriteFragment from './shaders/sprites.frag.glsl?raw';
type Target={ fbo:WebGLFramebuffer; textures:WebGLTexture[]; width:number;height:number };
type Grid={ targets:[Target,Target]; current:number; reset:boolean; width:number;height:number;scale:number };
export class Renderer {
  readonly gl:WebGL2RenderingContext;
  readonly gpu:string;
  private programs:Record<string,WebGLProgram>={};
  private uniforms=new Map<WebGLProgram,Map<string,WebGLUniformLocation|null>>();
  private textures:WebGLTexture[]=[];
  private targets:Target[]=[];
  private videoTexture:WebGLTexture;
  private effectTexture:WebGLTexture;
  private effectData=new Uint8Array();
  private main:Grid;
  private detail:Grid;
  private scene:Target;
  private atlas!:Awaited<ReturnType<typeof createGlyphAtlas>>;
  private fullscreenVao:WebGLVertexArrayObject;
  private spriteVao:WebGLVertexArrayObject;
  private spriteBuffer:WebGLBuffer;
  private particles=new ParticleSystem();
  private content:Box={x:0,y:0,width:1,height:1};
  private lastVideoTime=-1;
  private gridDirty=true;
  private gridAt=0;
  uploads=0;
  constructor(readonly canvas:HTMLCanvasElement){
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
    if(!gl)throw new Error('WEBGL2 NOT AVAILABLE — Chrome 설정 > 시스템 > 그래픽 가속 사용 ON');this.gl=gl;
    canvas.width=OUTPUT.width;canvas.height=OUTPUT.height;
    const ext=gl.getExtension('WEBGL_debug_renderer_info');this.gpu=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'확인 불가';
    this.programs.grid=this.program(vertex,gridFragment);this.programs.composite=this.program(vertex,compositeFragment);this.programs.post=this.program(vertex,postFragment);this.programs.sprite=this.program(spriteVertex,spriteFragment);
    this.fullscreenVao=gl.createVertexArray()!;this.spriteVao=gl.createVertexArray()!;this.spriteBuffer=gl.createBuffer()!;
    gl.bindVertexArray(this.spriteVao);gl.bindBuffer(gl.ARRAY_BUFFER,this.spriteBuffer);
    for(const [location,size,offset] of [[0,4,0],[1,4,4],[2,2,8]]){gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,40,offset*4);gl.vertexAttribDivisor(location,1);}gl.bindVertexArray(null);
    this.videoTexture=this.texture(gl.LINEAR);this.effectTexture=this.texture(gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D,this.videoTexture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0]));gl.generateMipmap(gl.TEXTURE_2D);
    this.main=this.grid(2);this.detail=this.grid(1);this.scene=this.target(OUTPUT.width,OUTPUT.height,1);this.allocateEffect();
  }
  async init():Promise<void>{this.atlas=await createGlyphAtlas(this.gl);this.textures.push(this.atlas.texture);}
  private program(v:string,f:string):WebGLProgram{
    const gl=this.gl;const shaders=[gl.VERTEX_SHADER,gl.FRAGMENT_SHADER].map((type,i)=>{const shader=gl.createShader(type)!;gl.shaderSource(shader,i?f:v);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)||'Shader compile failed');return shader;});
    const program=gl.createProgram()!;shaders.forEach(shader=>gl.attachShader(program,shader));gl.linkProgram(program);shaders.forEach(shader=>gl.deleteShader(shader));if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Program link failed');return program;
  }
  private texture(filter:number):WebGLTexture{const gl=this.gl,t=gl.createTexture()!;this.textures.push(t);gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;}
  private target(width:number,height:number,count:number):Target{
    const gl=this.gl;const target:Target={fbo:gl.createFramebuffer()!,textures:[],width,height};gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);
    for(let i=0;i<count;i++){const t=this.texture(gl.NEAREST);target.textures.push(t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);}gl.drawBuffers(target.textures.map((_,i)=>gl.COLOR_ATTACHMENT0+i));
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Framebuffer incomplete');this.targets.push(target);return target;
  }
  private grid(scale:number):Grid{const width=Math.ceil(OUTPUT.width/(8*scale)),height=Math.ceil(OUTPUT.height/(16*scale));return{targets:[this.target(width,height,2),this.target(width,height,2)],current:0,reset:true,width,height,scale};}
  private disposeGrid(grid:Grid):void{for(const target of grid.targets){this.gl.deleteFramebuffer(target.fbo);target.textures.forEach(t=>{this.gl.deleteTexture(t);this.textures=this.textures.filter(x=>x!==t);});this.targets=this.targets.filter(t=>t!==target);}}
  private allocateEffect():void{const gl=this.gl;this.effectData=new Uint8Array(this.main.width*this.main.height*4);gl.bindTexture(gl.TEXTURE_2D,this.effectTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,this.main.width,this.main.height,0,gl.RGBA,gl.UNSIGNED_BYTE,this.effectData);}
  private location(program:WebGLProgram,name:string):WebGLUniformLocation|null{let map=this.uniforms.get(program);if(!map){map=new Map();this.uniforms.set(program,map);}if(!map.has(name))map.set(name,this.gl.getUniformLocation(program,name));return map.get(name)!;}
  private f(p:WebGLProgram,n:string,value:number):void{this.gl.uniform1f(this.location(p,n),value);}
  private i(p:WebGLProgram,n:string,value:number):void{this.gl.uniform1i(this.location(p,n),value);}
  private v2(p:WebGLProgram,n:string,x:number,y:number):void{this.gl.uniform2f(this.location(p,n),x,y);}
  private v4(p:WebGLProgram,n:string,b:Box):void{this.gl.uniform4f(this.location(p,n),b.x,b.y,b.width,b.height);}
  private bind(p:WebGLProgram,n:string,t:WebGLTexture,unit:number):void{const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);this.i(p,n,unit);}
  upload(video:HTMLVideoElement):void{
    if(video.readyState<2||video.currentTime===this.lastVideoTime)return;this.lastVideoTime=video.currentTime;
    this.content=contentRect(video.videoWidth,video.videoHeight);const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,this.videoTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,video);gl.generateMipmap(gl.TEXTURE_2D);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);this.gridDirty=true;this.uploads++;
  }
  reset():void{this.main.reset=true;this.detail.reset=true;this.lastVideoTime=-1;this.particles.reset();}
  private drawGrid(grid:Grid,settings:Settings,mirror:boolean,dt:number):void{
    const gl=this.gl,p=this.programs.grid;const previous=grid.targets[grid.current];grid.current=1-grid.current;const target=grid.targets[grid.current];gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.viewport(0,0,grid.width,grid.height);gl.useProgram(p);gl.bindVertexArray(this.fullscreenVao);
    this.bind(p,'uVideo',this.videoTexture,0);this.bind(p,'uPrevious',previous.textures[0],1);this.bind(p,'uMeta',previous.textures[1],2);
    this.v2(p,'uGrid',grid.width,grid.height);this.v2(p,'uCell',8*grid.scale,16*grid.scale);this.v2(p,'uResolution',OUTPUT.width,OUTPUT.height);this.v4(p,'uContent',this.content);
    gl.uniform4f(this.location(p,'uTone'),settings.brightness,settings.contrast,settings.gamma,settings.blackPoint);this.f(p,'uAlpha',settings.emaAlpha);this.f(p,'uHysteresis',settings.glyphHysteresis);this.f(p,'uDt',dt);this.i(p,'uMirror',Number(mirror));this.i(p,'uReset',Number(grid.reset));gl.drawArrays(gl.TRIANGLES,0,3);grid.reset=false;
  }
  private updateEffects(snapshot:VisionSnapshot,mirror:boolean,segmentation:boolean):void{
    const width=this.main.width,height=this.main.height,mask=snapshot.mask;const data=this.effectData;
    const boxes=snapshot.objects.map(object=>({object,box:mapBox(object.box,this.content,mirror)}));
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const index=(y*width+x)*4;const qx=(x+.5)*8*this.main.scale/OUTPUT.width,qy=(y+.5)*16*this.main.scale/OUTPUT.height;let mx=(qx-this.content.x)/this.content.width,my=(qy-this.content.y)/this.content.height;if(mirror)mx=1-mx;
      const inContent=mx>=0&&mx<=1&&my>=0&&my<=1;
      data[index]=mask&&segmentation&&inContent?Math.round(mask.data[Math.min(mask.height-1,Math.floor(my*mask.height))*mask.width+Math.min(mask.width-1,Math.floor(mx*mask.width))]*255):0;data[index+1]=0;data[index+2]=0;
      for(const {object,box} of boxes)if(qx>=box.x&&qx<box.x+box.width&&qy>=box.y&&qy<box.y+box.height){data[index+1]=object.label==='cup'?1:object.label==='cell phone'?2:3;data[index+2]=Math.round(object.opacity*255);}
    }
    const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,this.effectTexture);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
  }
  render(now:number,dt:number,state:AppState,settings:Settings,snapshot:VisionSnapshot,stage:number,glitch:number):void{
    if(!this.atlas)return;const gl=this.gl;const scale=stage>=3?3:settings.cellScaleBase;
    if(scale!==this.main.scale){this.disposeGrid(this.main);this.main=this.grid(scale);this.allocateEffect();this.gridDirty=true;}
    // Smooth only unique camera frames; rAF repeats animate effects without retriggering motion.
    if(this.gridDirty){const elapsed=this.gridAt?Math.min(.1,(now-this.gridAt)/1000):1/30;this.drawGrid(this.main,settings,state.mirror,elapsed);if(stage<2)this.drawGrid(this.detail,settings,state.mirror,elapsed);this.gridDirty=false;this.gridAt=now;}
    this.updateEffects(snapshot,state.mirror,settings.segmenter);
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,this.scene.fbo);gl.viewport(0,0,OUTPUT.width,OUTPUT.height);gl.bindVertexArray(this.fullscreenVao);const p=this.programs.composite;gl.useProgram(p);
    const main=this.main.targets[this.main.current],detail=this.detail.targets[this.detail.current];this.bind(p,'uGridColor',main.textures[0],0);this.bind(p,'uGridMeta',main.textures[1],1);this.bind(p,'uDetailColor',detail.textures[0],2);this.bind(p,'uDetailMeta',detail.textures[1],3);this.bind(p,'uEffect',this.effectTexture,4);this.bind(p,'uAtlas',this.atlas.texture,5);
    this.v2(p,'uGrid',this.main.width,this.main.height);this.v2(p,'uCell',8*scale,16*scale);this.v2(p,'uDetailGrid',this.detail.width,this.detail.height);this.v2(p,'uResolution',OUTPUT.width,OUTPUT.height);this.v4(p,'uContent',this.content);
    this.f(p,'uScale',state.pixelScale);this.f(p,'uTime',now/1000);this.f(p,'uBlock',settings.bgBlockBrightness);this.f(p,'uDarken',settings.bgDarken);this.f(p,'uDetail',snapshot.face.proximity);this.f(p,'uEdge',snapshot.face.edge);this.f(p,'uGlitch',glitch);this.f(p,'uNoise',snapshot.face.noise);this.i(p,'uDetailEnabled',Number(stage<2));this.i(p,'uHasMask',Number(!!snapshot.mask&&settings.segmenter));this.i(p,'uMode',state.mode);this.i(p,'uAtlasCount',this.atlas.chars.length);this.i(p,'uMatrixStart',this.atlas.matrixStart);this.i(p,'uMatrixCount',this.atlas.matrixCount);
    this.v4(p,'uFace',snapshot.face.box?mapBox(snapshot.face.box,this.content,state.mirror):{x:0,y:0,width:0,height:0});
    this.i(p,'uObjectCount',Math.min(5,snapshot.objects.length));snapshot.objects.slice(0,5).forEach((object,index)=>{this.v4(p,`uBoxes[${index}]`,mapBox(object.box,this.content,state.mirror));gl.uniform4f(this.location(p,`uObjectData[${index}]`),object.label==='cup'?1:object.label==='cell phone'?2:3,object.opacity,object.createdAt/1000,0);});gl.drawArrays(gl.TRIANGLES,0,3);
    if(!state.camera){const sprites=this.particles.update(now,Math.min(dt,100)/1000,settings.particleDensity*(stage>=1?.5:1),state.reverse,state.particles,state.mode,snapshot.objects,b=>mapBox(b,this.content,state.mirror),scale,this.atlas.matrixStart,this.atlas.matrixCount);this.drawSprites(sprites.back);this.drawSprites(sprites.glyphs);this.drawSprites(sprites.front);}
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,OUTPUT.width,OUTPUT.height);gl.bindVertexArray(this.fullscreenVao);const post=this.programs.post;gl.useProgram(post);this.bind(post,'uScene',this.scene.textures[0],0);this.bind(post,'uVideo',this.videoTexture,1);this.v2(post,'uResolution',OUTPUT.width,OUTPUT.height);this.v4(post,'uContent',this.content);this.f(post,'uTime',now/1000);this.f(post,'uGlitch',glitch);this.f(post,'uNoise',snapshot.face.noise);this.f(post,'uEdge',snapshot.face.edge);this.i(post,'uCamera',Number(state.camera));this.i(post,'uMirror',Number(state.mirror));gl.drawArrays(gl.TRIANGLES,0,3);
  }
  private drawSprites(sprites:Sprite[]):void{
    if(!sprites.length)return;const gl=this.gl,p=this.programs.sprite;gl.useProgram(p);gl.bindVertexArray(this.spriteVao);gl.bindBuffer(gl.ARRAY_BUFFER,this.spriteBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(sprites.flat()),gl.DYNAMIC_DRAW);this.bind(p,'uEffect',this.effectTexture,0);this.bind(p,'uAtlas',this.atlas.texture,1);this.i(p,'uAtlasCount',this.atlas.chars.length);this.v2(p,'uResolution',OUTPUT.width,OUTPUT.height);this.v2(p,'uGrid',this.main.width,this.main.height);this.v2(p,'uCell',8*this.main.scale,16*this.main.scale);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,sprites.length);
  }
  close():void{const gl=this.gl;this.targets.forEach(t=>gl.deleteFramebuffer(t.fbo));this.textures.forEach(t=>gl.deleteTexture(t));Object.values(this.programs).forEach(p=>gl.deleteProgram(p));gl.deleteBuffer(this.spriteBuffer);gl.deleteVertexArray(this.spriteVao);gl.deleteVertexArray(this.fullscreenVao);}
}
