import {VideoSample,VideoSampleSink,type InputVideoTrack,type WrappedCanvas,type VideoSamplePixelFormat} from 'mediabunny';

/** A decoder may ignore container color tags (notably full-range H.264 without SPS/VUI tags).
 * Correct the raw YUV frame's metadata before the browser converts it to RGB; never grade RGB to compensate. */
export class ColorManagedCanvasSink {
 private samples:VideoSampleSink;
 private color:Promise<VideoColorSpaceInit>;
 private pool:HTMLCanvasElement[]=[];
 private index=0;
 constructor(track:InputVideoTrack){this.samples=new VideoSampleSink(track);this.color=track.getColorSpace();}
 async getCanvas(time:number):Promise<WrappedCanvas|null>{
  const sample=await this.samples.getSample(time);if(!sample)return null;
  let corrected:VideoSample|undefined;
  try{
   const declared=await this.color,actual=sample.colorSpace;
   const keys=['matrix','primaries','transfer','fullRange'] as const;
   const mismatch=keys.some(key=>declared[key]!=null&&declared[key]!==actual[key]);
   // RGB has already been converted by the decoder and cannot be relabelled as YUV.
   if(mismatch&&sample.format&&!/RGB|BGR/.test(sample.format)){
    const options={rect:{x:0,y:0,width:sample.codedWidth,height:sample.codedHeight}};
    const bytes=new Uint8Array(sample.allocationSize(options));
    const layout=await sample.copyTo(bytes,options);
    const colorSpace:VideoColorSpaceInit={matrix:declared.matrix??actual.matrix,primaries:declared.primaries??actual.primaries,transfer:declared.transfer??actual.transfer,fullRange:declared.fullRange??actual.fullRange};
    corrected=new VideoSample(bytes,{format:sample.format as VideoSamplePixelFormat,codedWidth:sample.codedWidth,codedHeight:sample.codedHeight,layout,colorSpace,visibleRect:sample.visibleRect,displayWidth:sample.displayWidth,displayHeight:sample.displayHeight,rotation:sample.rotation,flip:sample.flip,timestamp:sample.timestamp,duration:sample.duration});
   }
   const source=corrected??sample;
   const canvas=this.pool[this.index]??(this.pool[this.index]=document.createElement('canvas'));this.index=(this.index+1)%3;
   if(canvas.width!==source.displayWidth)canvas.width=source.displayWidth;
   if(canvas.height!==source.displayHeight)canvas.height=source.displayHeight;
   const ctx=canvas.getContext('2d',{colorSpace:'srgb'})!;ctx.clearRect(0,0,canvas.width,canvas.height);
   source.draw(ctx,0,0,canvas.width,canvas.height);
   return {canvas,timestamp:sample.timestamp,duration:sample.duration};
  }finally{corrected?.close();sample.close();}
 }
}

/** Encode the sRGB canvas with an explicit BT.709 YUV matrix and limited range.
 * This avoids browser/driver-dependent RGB -> YUV conversions and the full-range H.264 decoding fallback. */
export function canvasVideoSample(canvas:HTMLCanvasElement,timestamp:number,duration:number):VideoSample{
 const width=canvas.width,height=canvas.height,w=width+(width%2),h=height+(height%2),size=w*h;
 const rgba=canvas.getContext('2d',{colorSpace:'srgb'})!.getImageData(0,0,width,height).data;
 const bytes=new Uint8Array(size*3/2),u=size,v=size+size/4;
 for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
  let r=0,g=0,b=0;
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
   const p=(Math.min(y+dy,height-1)*width+Math.min(x+dx,width-1))*4;
   const red=rgba[p],green=rgba[p+1],blue=rgba[p+2];
   bytes[(y+dy)*w+x+dx]=Math.round(16+(.2126*red+.7152*green+.0722*blue)*219/255);
   r+=red;g+=green;b+=blue;
  }
  r/=4;g/=4;b/=4;
  const luma=.2126*r+.7152*g+.0722*b,at=(y/2)*(w/2)+x/2;
  bytes[u+at]=Math.round(128+(b-luma)*112/(255*(1-.0722)));
  bytes[v+at]=Math.round(128+(r-luma)*112/(255*(1-.2126)));
 }
 return new VideoSample(bytes,{format:'I420',codedWidth:w,codedHeight:h,visibleRect:{left:0,top:0,width,height},displayWidth:width,displayHeight:height,timestamp,duration,colorSpace:{matrix:'bt709',primaries:'bt709',transfer:'iec61966-2-1',fullRange:false}});
}
