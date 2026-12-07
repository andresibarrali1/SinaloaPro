// Independent clock for desktop capture while the editor is in the background.
let timer;
self.onmessage = (event) => {
 clearInterval(timer);
 timer = setInterval(() => self.postMessage(null), 1000 / Math.max(1, Math.min(60, event.data)));
};
