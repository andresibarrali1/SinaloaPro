import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {MediaLibrary} from '../lib/editor/media';
import {missingExportMedia} from '../lib/editor/export';
import {newProject,newEvent,newTrack,ticks,type Media} from '../lib/editor/project';

const medio=(id:string,name:string,kind:Media['kind']):Media=>({id,name,kind,size:1,modified:0,duration:ticks(2),width:0,height:0,hasAudio:false,mime:kind==='subtitle'?'text/plain':'video/mp4'});
const biblioteca=(ids:string[]=[])=>({items:new Map(ids.map(id=>[id,{}]))}) as unknown as MediaLibrary;

test('el texto generado («Texto (copia)») no se pide revincular al exportar',()=>{
 const project=newProject();
 const track=newTrack('video');
 project.media.push(medio('t','Texto (copia)','subtitle'),medio('v','Clip.mp4','video'));
 project.events.push({...newEvent(track.id,'text',0),mediaId:'t'},{...newEvent(track.id,'video',0),mediaId:'v'});
 // Con el vídeo en la biblioteca solo queda el texto, que no necesita archivo.
 assert.deepEqual(missingExportMedia(project,biblioteca(['v'])).map(m=>m.name),[]);
 // Y sin el vídeo, el aviso es solo por el vídeo: el subtítulo nunca entra.
 assert.deepEqual(missingExportMedia(project,biblioteca()).map(m=>m.name),['Clip.mp4']);
});

test('los medios que ningún evento usa no bloquean la exportación',()=>{
 const project=newProject();
 const track=newTrack('video');
 project.media.push(medio('suelto','Suelto.mp4','video'),medio('t','Texto (copia)','subtitle'));
 project.events.push({...newEvent(track.id,'text',0),mediaId:'t'});
 assert.deepEqual(missingExportMedia(project,biblioteca()).map(m=>m.name),[]);
});
