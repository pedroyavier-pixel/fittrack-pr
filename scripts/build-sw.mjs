import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const out = process.argv[2] || "dist";
const files = (await readdir(out + "/assets")).map((f) => "assets/" + f);
const poses = (await readdir(out + "/rig/poses"))
  .filter((n) => n.endsWith(".webp"))
  .map((n) => "rig/poses/" + n);
// Solo se guardan los modelos publicados, nunca peticiones con parámetros privados.
const models = [
  "rig/FitTrack.glb",
  ...(await readdir(out + "/equipment/glb"))
    .filter((name) => name.endsWith(".glb"))
    .map((name) => "equipment/glb/" + name),
];
const manifest = await readFile(out + "/manifest.webmanifest");
const icons = [
  "ft-180.png",
  ...JSON.parse(manifest).icons.map((icon) => icon.src),
];
const digest = createHash("sha256");
digest.update(manifest);
for (const file of [...poses, ...icons])
  digest.update(await readFile(out + "/" + file));
const version = createHash("sha256")
  .update(files.join())
  .update(models.join())
  .update(digest.digest())
  .update(await readFile(new URL(import.meta.url)))
  .update(await readFile(out + "/index.html"))
  .digest("hex")
  .slice(0, 12);
const sw = `const CACHE='fittrack-${version}';const BASE=new URL('./',self.location).href;const FILES=${JSON.stringify(["", "index.html", "manifest.webmanifest", "FitTrack-Descanso.shortcut", ...icons, "strength.jpg", "outdoors.jpg", "iron.jpg", ...poses, ...files])}.map(f=>new URL(f,BASE).href);
const MODELS=new Set(${JSON.stringify(models)}.map(f=>new URL(f,BASE).pathname));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fittrack-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function model(req) {
 const cache=await caches.open("ft-rig-v3")
 const stored=await cache.match(req.url,{ignoreVary:true})
 if(stored)return stored
 const res=await fetch(req)
 if(res.status===200 && !res.redirected && res.type==='basic'){
  const copy=res.clone()
  if(await (await copy.blob()).slice(0,4).text()==="glTF")await cache.put(req,res.clone()).catch(()=>{})
 }
 return res
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(BASE))return;
 // El retorno de iPhone nunca debe servir la app web ni entrar en la caché.
 if(e.request.headers.has('authorization') || u.pathname.startsWith(new URL('iphone/',BASE).pathname))return;
 if(MODELS.has(u.pathname) && /^\\?v=[0-9]{1,4}$/.test(u.search)){e.respondWith(model(e.request).catch(()=>new Response(null,{status:503})));return;}
 if(u.href===BASE+'FitTrack-Descanso.shortcut'){e.respondWith(caches.open(CACHE).then(c=>c.match(u.href,{ignoreVary:true})).then(r=>r||fetch(e.request)));return;}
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
 icon:new URL('ft-192.png',BASE).href,badge:new URL('ft-192.png',BASE).href,
 tag:'fittrack-'+kind,renotify:true
 });
})());});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const found=windows.find(w=>w.url.startsWith(BASE));
 const kind=e.notification.data?.kind||'first';
 if(found){found.postMessage({kind});return found.focus()}
 return self.clients.openWindow(BASE+'#'+(kind==='weekly'?'progress':kind==='test'?'notifications':kind==='walk'?'workout':kind==='second'?'short':'today'));
})());});`;
await writeFile(out + "/sw.js", sw + push);
