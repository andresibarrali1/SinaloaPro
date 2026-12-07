const loaded=new Map<string,Promise<void>>();
export async function ensureTextFont(font:string){
 if(typeof document==='undefined'||!document.fonts||!['Montserrat ExtraBold','Poppins ExtraBold'].includes(font))return;
 let promise=loaded.get(font);
 if(!promise){promise=document.fonts.load(`800 32px "${font}"`).then(()=>{}).catch(error=>{loaded.delete(font);throw error;});loaded.set(font,promise);}
 await promise;
}
