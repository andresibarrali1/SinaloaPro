type ConverterWindow=Window & {sinaloaConvertMedia?:(file:File,status?:(message:string)=>void)=>Promise<File>};
export function nativeMediaConverter(){return typeof window==='undefined'?undefined:(window as ConverterWindow).sinaloaConvertMedia;}
