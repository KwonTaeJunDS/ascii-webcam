import { OUTPUT } from '../config';
import type { Box } from '../vision/types';
export function contentRect(width:number,height:number):Box {
  const ratio=width/height,output=OUTPUT.width/OUTPUT.height;
  const w=ratio>output?1:ratio/output,h=ratio>output?output/ratio:1;
  return{x:(1-w)/2,y:(1-h)/2,width:w,height:h};
}
export function mapBox(box:Box,content:Box,mirror:boolean):Box{return{x:content.x+(mirror?1-box.x-box.width:box.x)*content.width,y:content.y+box.y*content.height,width:box.width*content.width,height:box.height*content.height};}
