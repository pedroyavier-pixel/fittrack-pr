import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const out = process.argv[2] || "dist";
const files = (await readdir(out + "/assets")).map((f) => "assets/" + f);
const version = createHash("sha256")
  .update(files.join())
  .update(await readFile(new URL(import.meta.url)))
  .update(await readFile(out + "/index.html"))
  .digest("hex")
  .slice(0, 12);
const sw = `const CACHE='fittrack-${version}';const BASE=new URL('./',self.location).href;const FILES=${JSON.stringify(["", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "strength.jpg", "outdoors.jpg", "iron.jpg", ...files])}.map(f=>new URL(f,BASE).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fittrack-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function serveClip(req) {
 const cached=await (await caches.open('ft-motion-v1')).match(req.url,{ignoreVary:true});
 if(!cached)return fetch(req);
 const range=req.headers.get('range');
 if(!range)return cached;
 const size=Number(cached.headers.get('content-length'))||(await cached.clone().arrayBuffer()).byteLength;
 const bounds=/^bytes=([0-9]*)-([0-9]*)$/.exec(range);
 const start=bounds&&bounds[1]?Number(bounds[1]):Math.max(0,size-Number(bounds?.[2]));
 const end=bounds&&bounds[1]&&bounds[2]?Math.min(size-1,Number(bounds[2])):size-1;
 if(!bounds||start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 const bytes=await cached.arrayBuffer();
 return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes '+start+'-'+end+'/'+size,'Accept-Ranges':'bytes','Content-Length':String(end-start+1)}});
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(BASE))return;
 if(u.href.startsWith(BASE+'motion/')){e.respondWith(serveClip(e.request).catch(()=>new Response(null,{status:503})));return;}
 if(e.request.mode==='navigate'){e.respondWith(caches.open(CACHE).then(c=>c.match(new URL('index.html',BASE).href,{ignoreVary:true})).then(r=>r||fetch(e.request)));return;}
 if(FILES.includes(u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request.url,{ignoreVary:true})).then(c=>c||fetch(e.request)));
});`;
const push = `
self.addEventListener('push',e=>{e.waitUntil((async()=>{
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/Puerto_Rico',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 let kind=hour===20?'second':'first';
 try{if(e.data)kind=e.data.json().kind}catch{}
 const titles={first:'¿Entrenamos hoy?',second:'¿Tienes 12 minutos?',weekly:'Tu revisión semanal está lista',walk:'¿Te apetece caminar?',test:'Prueba de FitTrack'};
 if(!Object.hasOwn(titles,kind))kind='first';
 await self.registration.showNotification(titles[kind],{
 data:{kind},body:kind==='test'?'Confirma la recepción en la aplicación.':'Abre FitTrack cuando puedas.',
 icon:new URL('icon-192.png',BASE).href,badge:new URL('icon-192.png',BASE).href,
 tag:'fittrack-'+kind,renotify:true
 });
})());});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const found=windows.find(w=>w.url.startsWith(BASE));
 const kind=e.notification.data?.kind||'first';
 if(found){found.postMessage({kind});return found.focus()}
 return self.clients.openWindow(BASE+'#'+(kind==='weekly'?'progress':kind==='test'?'settings':kind==='walk'?'workout':kind==='second'?'short':'today'));
})());});`;
await writeFile(out + "/sw.js", sw + push);
