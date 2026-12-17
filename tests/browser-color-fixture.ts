import {Output,BufferTarget,Mp4OutputFormat,CanvasSource,Quality} from 'mediabunny';
/** Reproduce the full-range, container-only tags written by browser screen recorders. */
export async function browserColorRecording(colors:string[]){
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=128;const ctx=canvas.getContext('2d')!;
 colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(i*32,0,32,128);});
 const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat(),target});
 const source=new CanvasSource(canvas,{codec:'avc',quality:new Quality({bitrate:10000000})});output.addVideoTrack(source,{frameRate:30});
 await output.start();for(let i=0;i<6;i++)await source.add(i/30,1/30);source.close();await output.finalize();
 return new File([target.buffer!],'browser-recording.mp4',{type:'video/mp4'});
}
