// Only the active project session is isolated; media and the project library stay shared.
export function editorWindowId(): string | null {
 if(typeof window==='undefined')return null;
 const id=new URLSearchParams(window.location?.search).get('editorWindow');
 return id && /^[a-zA-Z0-9-]{1,80}$/.test(id)?id:null;
}
export function windowSessionKey(key:string):string {
 const id=editorWindowId();return id?`${key}:window:${id}`:key;
}
export async function openEditorWindow():Promise<void> {
 const native=(window as unknown as {__TAURI__?:{core:{invoke:(command:string)=>Promise<unknown>}}}).__TAURI__;
 if(native){await native.core.invoke('open_editor_window');return;}
 const url=new URL(window.location.href);
 url.search='';url.hash='';url.searchParams.set('editorWindow',crypto.randomUUID());
 const opened=window.open(url.href,'_blank','popup,width=1440,height=900');
 if(!opened)throw new Error('Permite ventanas emergentes para abrir otro proyecto.');
 opened.opener=null;
}
