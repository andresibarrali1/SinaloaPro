// Preferencia de la ventana de bienvenida: la casilla «Volver a mostrar» de la propia ventana la escribe y el editor
// la consulta al arrancar, al abrir un proyecto y al crear uno nuevo. Si nunca se ha tocado, la ventana sale.
const KEY='corte15-bienvenida-v1';

/** ¿Sale la ventana de bienvenida? Solo si la casilla «Volver a mostrar» sigue marcada. */
export function mostrarBienvenida():boolean{
 try{return localStorage.getItem(KEY)!=='no';}catch{return true;}
}

/** Guarda lo que quedó marcado en «Volver a mostrar»: `false` la desactiva hasta que se vuelva a marcar. */
export function recordarBienvenida(mostrar:boolean){
 try{localStorage.setItem(KEY,mostrar?'si':'no');}catch{/* el navegador puede bloquear el almacenamiento: la ventana seguirá saliendo */}
}
