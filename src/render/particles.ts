import { EFFECTS, OUTPUT, PARTICLES, RAMP } from '../config';
import type { Box, TrackedObject } from '../vision/types';
type Particle = { x:number; y:number; speed:number; size:number; alpha:number; front:boolean; star:boolean; phase:number; period:number };
type Steam = { x:number;y:number;born:number;speed:number;glyph:number;phase:number;objectId:number };
export type Sprite = readonly [number,number,number,number,number,number,number,number,number,number];
export class ParticleSystem {
  private particles: Particle[] = [];
  private steam: Steam[] = [];
  private steamClock = new Map<number,number>();
  constructor(){for(const layer of PARTICLES)for(let i=0;i<layer.count*2;i++)this.particles.push({x:Math.random()*OUTPUT.width,y:Math.random()*OUTPUT.height,speed:layer.minSpeed+Math.random()*(layer.maxSpeed-layer.minSpeed),size:layer.foreground?4+Math.random()*2:layer.size,alpha:layer.alpha,front:layer.foreground,star:layer.foreground&&i%5===0,phase:Math.random()*Math.PI*2,period:3+Math.random()*3});}
  update(now:number,dt:number,density:number,reverse:boolean,enabled:boolean,mode:number,objects:TrackedObject[],mapBox:(box:Box)=>Box,scale:number,matrixStart:number,matrixCount:number):{back:Sprite[];front:Sprite[];glyphs:Sprite[]}{
    const time=now/1000;const color=mode===0?[.95,.95,.95]:mode===1?[0,1,.4]:mode===2?[0,.9,1]:[1,.69,0];
    const back:Sprite[]=[];const front:Sprite[]=[];const glyphs:Sprite[]=[];
    let offset=0;
    for(const layer of PARTICLES){const count=Math.floor(layer.count*density);for(let i=0;i<layer.count*2;i++){
      const p=this.particles[offset+i];p.y+=p.speed*dt*(reverse?-1:1);if(p.y>OUTPUT.height+20){p.y=-20;p.x=Math.random()*OUTPUT.width;}if(p.y< -20){p.y=OUTPUT.height+20;p.x=Math.random()*OUTPUT.width;}
      if(!enabled||i>=count)continue;const x=p.x+Math.sin(time*Math.PI*2/p.period+p.phase)*8;
      const size=p.star?p.size*3:p.size;const sprite:Sprite=[x,p.y,size,p.star?size*2:size,color[0],color[1],color[2],p.alpha,p.star?RAMP.indexOf('*'):-1,p.front?1:0];(p.front?front:back).push(sprite);
    }offset+=layer.count*2;}
    const active=new Set<number>();
    for(const object of objects){active.add(object.id);const b=mapBox(object.box);const x=b.x*OUTPUT.width,y=b.y*OUTPUT.height,w=b.width*OUTPUT.width,h=b.height*OUTPUT.height;
      if(object.label==='cup'){
        let clock=(this.steamClock.get(object.id)??0)+dt;const step=1/EFFECTS.steamRate;
        // ponytail: bounded CPU sprites; instanced GPU simulation only if hundreds of props are needed.
        let spawn=0;while(clock>=step&&spawn<3){clock-=step;spawn++;if(this.steam.length<200)this.steam.push({x:Math.round((x+w*(.2+Math.random()*.6))/(8*scale))*(8*scale),y,born:time,speed:EFFECTS.steamMinSpeed+Math.random()*(EFFECTS.steamMaxSpeed-EFFECTS.steamMinSpeed),glyph:RAMP.indexOf('~=+*.'[Math.floor(Math.random()*5)]),phase:Math.random()*6.28,objectId:object.id});}
        this.steamClock.set(object.id,clock);
      }
      if(object.label==='book'){
        const cellWidth=8*scale,cellHeight=16*scale;const columns=Math.ceil(w/cellWidth);
        for(let column=0;column<columns;column++){
          const seed=Math.sin((object.id+1)*73+column*17)*43758.5;const random=seed-Math.floor(seed);const speed=EFFECTS.rainMinSpeed+random*(EFFECTS.rainMaxSpeed-EFFECTS.rainMinSpeed);
          const age=time-object.createdAt/1000-random;if(age<0)continue;const head=(age*speed)%(EFFECTS.rainDistance+cellHeight*EFFECTS.rainLength);
          for(let tail=0;tail<EFFECTS.rainLength;tail++){const yy=y+h+head-tail*cellHeight;if(yy<y+h||yy>y+h+EFFECTS.rainDistance||yy>OUTPUT.height)continue;
            const glyph=matrixStart+Math.floor(Math.abs(Math.sin(column*29+tail*41+Math.floor(time*10))*999))%matrixCount;
            const level=1-tail/EFFECTS.rainLength;const c=mode===1?[level,level,level]:tail===0?[.8,1,.867]:[0,.231+level*.769,.094+level*.306];
            glyphs.push([x+column*cellWidth+cellWidth/2,yy,cellWidth,cellHeight,c[0],c[1],c[2],object.opacity,glyph,1]);
          }
        }
      }
    }
    for(const id of this.steamClock.keys())if(!active.has(id))this.steamClock.delete(id);
    this.steam=this.steam.filter(s=>time-s.born<EFFECTS.steamLife&&active.has(s.objectId));
    for(const s of this.steam){const age=time-s.born;const cream=mode===0?[.91,.84,.69]:color;const opacity=objects.find(o=>o.id===s.objectId)?.opacity??0;glyphs.push([s.x+Math.sin(age*6.28/1.2+s.phase)*10,s.y-age*s.speed,8*scale,16*scale,cream[0],cream[1],cream[2],Math.min(1,(EFFECTS.steamLife-age)/(EFFECTS.steamLife*.5))*opacity,s.glyph,1]);}
    return{back,front,glyphs};
  }
  reset():void{this.steam=[];this.steamClock.clear();}
}
