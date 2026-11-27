const O=Object.assign({modo:'colonia',manual:[],motivos:[],orden:[],geo:{},contacto:{nombre:'',tel:''}},(()=>{try{return JSON.parse(localStorage.getItem('cartera-op'))}catch(e){}})());
delete O.llave;
function guardarO(){try{localStorage.setItem('cartera-op',JSON.stringify(O))}catch(e){alert('No se pudo guardar')}}
function abrir(pantalla){scroll=scrollY;history.pushState({d:1},'');scrollTo(0,0);pantalla()}
const atras='<button id="v">← Regresar</button>', ligaAtras=()=>$('#v').onclick=()=>history.back();

/* ---------- Acceso con usuario y contraseña (candado de pantalla en este teléfono) ---------- */
let abierto=false;try{abierto=sessionStorage.getItem('cartera-abierto')==='1'}catch(e){}
const login=()=>{try{return JSON.parse(localStorage.getItem('cartera-login'))}catch(e){return null}};
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function resumir(clave,sal){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(clave),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(sal),iterations:200000},k,256))}
function entrar(){abierto=true;try{sessionStorage.setItem('cartera-abierto','1')}catch(e){}$('#sos').hidden=false;lista()}
function acceso(){
  const L=login();$('#res').textContent='';$('#sos').hidden=false;
  $('#m').innerHTML=`<h3>${L?'Entrar':'Crea tu usuario'}</h3><label class="t">Usuario</label><input id="u" autocomplete="username" autocapitalize="off">
  <label class="t">Contraseña</label><input id="c" type="password" autocomplete="${L?'current':'new'}-password">
  ${L?'':'<label class="t">Repite la contraseña</label><input id="c2" type="password" autocomplete="new-password">'}
  <button id="en" class="az s">${L?'Entrar':'Crear y entrar'}</button>${L?'<button id="olv">Olvidé mi contraseña</button>':'<small>Se guarda solo en este teléfono. Anótala.</small>'}`;
  $('#en').onclick=async()=>{const u=$('#u').value.trim(),c=$('#c').value;
    if(L){if(norm(u)===norm(L.u)&&await resumir(c,L.sal)===L.h)entrar();else alert('Usuario o contraseña incorrectos')}
    else{if(!u||c.length<6)return alert('Escribe un usuario y una contraseña de al menos 6 caracteres');if(c!==$('#c2').value)return alert('Las contraseñas no coinciden');
      const sal=hex(crypto.getRandomValues(new Uint8Array(16)));localStorage.setItem('cartera-login',JSON.stringify({u,sal,h:await resumir(c,sal)}));entrar()}};
  if($('#olv'))$('#olv').onclick=async()=>{if(prompt('Para volver a empezar se BORRA toda la información de esta app. Escribe BORRAR')!=='BORRAR')return;
    ['cartera-v1','cartera-op','cartera-login'].forEach(k=>localStorage.removeItem(k));indexedDB.deleteDatabase('cartera-docs');indexedDB.deleteDatabase('cartera-rutas');location.reload()};
}

/* ---------- Orden y ruta sugerida ---------- */
function porCalle(a,b){return a.col.localeCompare(b.col)||a.calle.localeCompare(b.calle)||a.num.localeCompare(b.num,'es',{numeric:true})}
function comparar(a,b){
  const pos=(l,x)=>{const i=l.indexOf(x);return i<0?1e9:i};
  if(O.modo==='manual')return pos(O.manual,clave(a))-pos(O.manual,clave(b))||porCalle(a,b);
  if(O.modo==='ruta')return pos(O.orden,a.col)-pos(O.orden,b.col)||porCalle(a,b);
  return porCalle(a,b);
}
function mueve(r,paso,max){
  const todas=[...R].sort(comparar).map(clave),vis=filtrados().map(clave),i=vis.indexOf(clave(r)),destino=paso?vis[i+paso]:vis[0];
  if(!destino||destino===r.k)return;
  todas.splice(todas.indexOf(r.k),1);todas.splice(todas.indexOf(destino)+(paso>0?1:0),0,r.k);
  O.manual=todas;guardarO();tarjetas(max);
}
const km=(a,b)=>{const r=Math.PI/180,x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])*r/2),y=(b[0]-a[0])*r;return Math.hypot(x,y)*6371};
const ubicacion=()=>new Promise((ok,mal)=>navigator.geolocation.getCurrentPosition(p=>ok([p.coords.latitude,p.coords.longitude]),mal,{timeout:20000,enableHighAccuracy:true}));
let turno=Promise.resolve();
// Una consulta por segundo como máximo; solo se envía el nombre de la colonia
function buscarColonia(c){
  if(c in O.geo)return Promise.resolve(O.geo[c]);
  return turno=turno.catch(()=>{}).then(async()=>{
    if(c in O.geo)return O.geo[c];
    const cfg=await fetch('config.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({mapas:true}));if(!cfg.mapas)throw Error('desactivado');
    const res=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=mx&q='+encodeURIComponent(c+', Celaya, Guanajuato'));
    if(!res.ok)throw Error('mapa');const j=await res.json();O.geo[c]=j[0]?[+j[0].lat,+j[0].lon]:null;guardarO();
    await new Promise(f=>setTimeout(f,1100));return O.geo[c];
  });
}
async function calcularRuta(){
  const btn=$('#calc');btn.disabled=true;
  try{
    const cols=[...new Set(enZona().filter(r=>!r.est).map(r=>r.col))],nuevas=cols.filter(c=>!(c in O.geo)).length;
    if(nuevas>60&&!confirm(`Son ${nuevas} colonias nuevas y tardará unos ${Math.ceil(nuevas*1.5/60)} minutos. Es más rápido elegir una zona. ¿Continuar?`))return;
    let aqui=await ubicacion();
    for(let i=0;i<cols.length;i++){btn.textContent=`Buscando colonia ${i+1} de ${cols.length}…`;await buscarColonia(cols[i])}
    const faltan=cols.filter(c=>O.geo[c]),orden=[];
    while(faltan.length){faltan.sort((a,b)=>km(aqui,O.geo[a])-km(aqui,O.geo[b]));const c=faltan.shift();orden.push(c);aqui=O.geo[c]}
    O.orden=orden;guardarO();const sin=cols.length-orden.length;
    alert(`Ruta lista: ${orden.length} colonias ordenadas.`+(sin?`\n${sin} no se encontraron y quedan al final.`:''));
    if(!actual)lista();
  }catch(e){alert(e.code===1?'Permite el acceso a tu ubicación.':'No se pudo calcular. Revisa tu internet y ubicación.')}
  finally{btn.disabled=false;btn.textContent='Calcular ruta desde mi ubicación'}
}
const dir=r=>`${r.calle} ${r.num}, ${r.col}, Celaya, Guanajuato`;
function siguientes(){
  const f=filtrados().slice(0,4);if(!f.length)return alert('No hay pendientes.');
  const u=new URLSearchParams({api:1,destination:dir(f.at(-1))});
  if(f.length>1)u.set('waypoints',f.slice(0,-1).map(dir).join('|'));
  window.open('https://www.google.com/maps/dir/?'+u,'_blank');
}

/* ---------- Archivos guardados en el teléfono ---------- */
function base(nombre,almacen,llave,modo,accion){return new Promise((ok,mal)=>{
  const o=indexedDB.open(nombre,1);o.onupgradeneeded=()=>o.result.createObjectStore(almacen,llave);o.onerror=()=>mal(o.error);
  o.onsuccess=()=>{const t=o.result.transaction(almacen,modo),q=accion(t.objectStore(almacen));t.oncomplete=()=>{o.result.close();ok(q.result)};t.onabort=t.onerror=()=>mal(t.error)};
})}
const bd=(modo,a)=>base('cartera-docs','d',{keyPath:'id',autoIncrement:true},modo,a);
async function guardarArchivo(tipo,nombre,archivo){try{await bd('readwrite',s=>s.add({tipo,nombre,archivo,fecha:new Date().toLocaleString('es-MX')}))}catch(e){alert('No se pudo guardar una copia en "Mis archivos" (¿falta espacio?)')}}
function bajar(d){const a=document.createElement('a');a.href=URL.createObjectURL(d.archivo);a.download=d.nombre;a.click()}
async function enviar(d){const f=new File([d.archivo],d.nombre,{type:d.archivo.type});
  if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}bajar(d)}
let filtroDocs='';
async function archivos(){
  actual='docs';const todos=await bd('readonly',s=>s.getAll());if(actual!=='docs')return;
  const tipos=['Identificación','Recibo','Importante','Otro'],l=todos.filter(d=>!filtroDocs||d.tipo===filtroDocs).reverse();
  $('#m').innerHTML=`${atras}<h3>Subir un archivo</h3><select id="t">${tipos.map(t=>`<option>${t}</option>`).join('')}</select>
  <label class="btn az s">Subir foto, PDF o archivo<input id="df" type="file" hidden></label>
  <h3>Guardados</h3><select id="ft"><option value="">Todos</option>${[...tipos,'Cartera recibida','Reporte'].map(t=>`<option ${t===filtroDocs?'selected':''}>${t}</option>`).join('')}</select>
  ${l.map(d=>`<div class="card"><b>${esc(d.tipo)}</b><br>${esc(d.nombre)}<br><small>${esc(d.fecha||'')}</small><div class="g"><button data-ver="${d.id}">Abrir</button><button data-env="${d.id}">Enviar</button></div><button class="ro" data-bor="${d.id}">Borrar</button></div>`).join('')||'<p>No hay archivos aquí.</p>'}`;
  ligaAtras();$('#ft').onchange=e=>{filtroDocs=e.target.value;archivos()};
  $('#df').onchange=async e=>{const f=e.target.files[0];if(!f)return;await guardarArchivo($('#t').value,f.name,f);filtroDocs='';archivos()};
  const doc=id=>l.find(d=>d.id===+id);
  $$('[data-ver]').forEach(b=>b.onclick=()=>{const d=doc(b.dataset.ver);if(d.archivo.type.startsWith('image/')){const i=new Image();i.src=URL.createObjectURL(d.archivo);i.style.width='100%';b.closest('.card').append(i);b.disabled=true}else bajar(d)});
  $$('[data-env]').forEach(b=>b.onclick=()=>enviar(doc(b.dataset.env)));
  $$('[data-bor]').forEach(b=>b.onclick=async()=>{if(confirm('¿Borrar este archivo?')){await bd('readwrite',s=>s.delete(+b.dataset.bor));archivos()}});
}

/* ---------- Emergencias ---------- */
function emergencia(){
  actual='sos';const c=O.contacto,t=c.tel.replace(/\D/g,'');
  $('#m').innerHTML=`${atras}<h3>Emergencia</h3><a class="btn ro s" href="tel:911">📞 Llamar al 911</a><a class="btn s" href="tel:089">Denuncia anónima 089</a>
  ${t?`<a class="btn az s" href="tel:${t}">📞 Llamar a ${esc(c.nombre||'mi contacto')}</a><button id="ub" class="ve s">📍 Mandar mi ubicación por WhatsApp</button>`:''}
  ${abierto?`<h3>Contacto de confianza</h3><input id="cn" placeholder="Nombre" value="${esc(c.nombre)}"><input id="ct" class="s" type="tel" placeholder="Teléfono a 10 dígitos" value="${esc(c.tel)}"><button id="gc">Guardar contacto</button>`:''}`;
  ligaAtras();
  if($('#gc'))$('#gc').onclick=()=>{O.contacto={nombre:$('#cn').value.trim(),tel:$('#ct').value.trim()};guardarO();emergencia()};
  if($('#ub'))$('#ub').onclick=async()=>{const b=$('#ub');b.textContent='Buscando ubicación…';
    let m='Necesito ayuda.';try{const p=await ubicacion();m+=` Estoy aquí: https://maps.google.com/?q=${p[0]},${p[1]}`}catch(e){m+=' No pude obtener mi ubicación.'}
    location.href=`https://wa.me/${t.length===10?'52'+t:t}?text=${encodeURIComponent(m)}`;b.textContent='📍 Mandar mi ubicación por WhatsApp'};
}
$('#sos').onclick=()=>abrir(emergencia);

/* ---------- Recorrido del día ---------- */
const bdr=(modo,a)=>base('cartera-rutas','r',{keyPath:'fecha'},modo,a);
let vigia=null,pantalla=null,ruta=null;
const despierta=async()=>{try{pantalla=await navigator.wakeLock?.request('screen')}catch(e){}};
document.addEventListener('visibilitychange',()=>{if(vigia!==null&&!document.hidden)despierta()});
async function iniciarRuta(){
  const f=hoy();ruta=await bdr('readonly',s=>s.get(f))||{fecha:f,puntos:[]};
  vigia=navigator.geolocation.watchPosition(p=>{
    if(p.coords.accuracy>60)return;const n=[+p.coords.latitude.toFixed(5),+p.coords.longitude.toFixed(5),p.timestamp],u=ruta.puntos.at(-1);
    if(u&&km(u,n)<0.015)return;ruta.puntos.push(n);bdr('readwrite',s=>s.put(ruta));if(actual==='rutas')recorridos();
  },e=>{if(e.code===1){detenerRuta();alert('Permite el acceso a tu ubicación.')}},{enableHighAccuracy:true});
  despierta();recorridos();
}
function detenerRuta(){navigator.geolocation.clearWatch(vigia);vigia=null;pantalla?.release();if(actual==='rutas')recorridos()}
let diaRuta='';
// Distancia en línea recta entre puntos; no suma huecos de más de 5 minutos
const distancia=p=>p.reduce((s,x,i)=>i&&x[2]-p[i-1][2]<3e5?s+km(p[i-1],x):s,0);
function dibujo(p,v){
  const t=[...p,...v];if(!t.length)return'<p>Sin puntos todavía.</p>';
  const c=Math.cos(t[0][0]*Math.PI/180),xs=t.map(a=>a[1]*c),ys=t.map(a=>a[0]),x0=Math.min(...xs),y1=Math.max(...ys),e=280/Math.max(Math.max(...xs)-x0,y1-Math.min(...ys),0.002);
  const xy=a=>[10+(a[1]*c-x0)*e,10+(y1-a[0])*e].map(n=>n.toFixed(1));
  let d='';p.forEach((a,i)=>d+=(i&&a[2]-p[i-1][2]<3e5?'L':'M')+xy(a).join(' '));
  return`<svg viewBox="0 0 300 300"><path d="${d}" fill="none" stroke="#1357c4" stroke-width="3" stroke-linecap="round"/>${v.map(a=>`<circle cx="${xy(a)[0]}" cy="${xy(a)[1]}" r="5" fill="#137a35"/>`).join('')}</svg><small>Azul: recorrido. Verde: visitas marcadas. Arriba es el norte.</small>`;
}
async function recorridos(){
  actual='rutas';const todas=await bdr('readonly',s=>s.getAll());if(actual!=='rutas')return;
  const fechas=[...new Set([...todas.map(t=>t.fecha),...R.filter(r=>r.gps).map(r=>r.fecha),hoy()])].sort().reverse();
  const f=fechas.includes(diaRuta)?diaRuta:hoy(),p=todas.find(t=>t.fecha===f)?.puntos||[],vis=R.filter(r=>r.fecha===f),v=vis.filter(r=>r.gps).map(r=>r.gps);
  $('#m').innerHTML=`${atras}<h3>Mi recorrido</h3>
  <button id="rec" class="${vigia===null?'ve':'ro'} s">${vigia===null?'▶ Empezar a grabar':'■ Detener (grabando)'}</button>
  <small>Solo graba con esta app abierta y la pantalla encendida. Si cambias a Maps o bloqueas el teléfono, se pausa.</small>
  <label class="t">Día</label><select id="dr">${fechas.map(x=>`<option ${x===f?'selected':''}>${x}</option>`).join('')}</select>
  <p><b>${distancia(p).toFixed(1)} km</b> grabados · ${vis.length} visitas</p>${dibujo(p,v)}
  ${p.length>1?'<button id="vm" class="az s">Ver en Google Maps (aproximado)</button><button id="gpx">Enviar archivo de la ruta</button>':''}
  ${vis.map(r=>`<div class="card"><b>${esc(r.calle)} ${esc(r.num)}</b>, ${esc(r.col)}<br><small>${esc(r.est)}</small>${r.gps?`<br><a target="_blank" href="https://maps.google.com/?q=${r.gps}">Ver dónde se marcó</a>`:''}</div>`).join('')}`;
  ligaAtras();$('#rec').onclick=()=>vigia===null?iniciarRuta():detenerRuta();$('#dr').onchange=e=>{diaRuta=e.target.value;recorridos()};
  if($('#vm'))$('#vm').onclick=()=>{const m=[1,2,3].map(i=>p[Math.floor(i*(p.length-1)/4)].slice(0,2).join(','));
    window.open('https://www.google.com/maps/dir/?'+new URLSearchParams({api:1,origin:p[0].slice(0,2).join(','),destination:p.at(-1).slice(0,2).join(','),waypoints:m.join('|')}),'_blank')};
  if($('#gpx'))$('#gpx').onclick=()=>enviar({nombre:`Ruta ${f}.gpx`,archivo:new Blob([`<?xml version="1.0"?><gpx version="1.1" creator="Mi Cartera" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${p.map(a=>`<trkpt lat="${a[0]}" lon="${a[1]}"><time>${new Date(a[2]).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`],{type:'application/gpx+xml'})});
}

/* ---------- Respaldo completo ---------- */
const aTexto=b=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b)});
function ajustes(){
  actual='aj';
  $('#m').innerHTML=`${atras}<h3>Respaldo</h3><p>Todo se guarda en este teléfono. Haz un respaldo seguido y envíalo a un lugar seguro.</p>
  <button id="ex" class="ve s">Crear respaldo</button><label class="btn s">Restaurar un respaldo<input id="im" type="file" accept=".json" hidden></label><button id="sal">Cerrar sesión</button>`;
  ligaAtras();
  $('#ex').onclick=async()=>{const d=await bd('readonly',s=>s.getAll()),rutas=await bdr('readonly',s=>s.getAll());
    for(const x of d)x.archivo=await aTexto(x.archivo);
    await enviar({nombre:`Respaldo Mi Cartera ${hoy()}.json`,archivo:new Blob([JSON.stringify({R,O,rutas,docs:d})],{type:'application/json'})})};
  $('#im').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(!Array.isArray(j.R))throw 1;
    if(!confirm('Se reemplazará la información actual por la del respaldo. ¿Continuar?'))return;
    for(const x of j.docs)x.archivo=await(await fetch(x.archivo)).blob();
    await bd('readwrite',s=>{const q=s.clear();j.docs.forEach(x=>s.put(x));return q});
    await bdr('readwrite',s=>{const q=s.clear();j.rutas.forEach(x=>s.put(x));return q});
    R=j.R;Object.assign(O,j.O);guardar();guardarO();alert('Respaldo restaurado');history.back()}catch(x){alert('Ese archivo no es un respaldo válido')}};
  $('#sal').onclick=()=>{abierto=false;try{sessionStorage.removeItem('cartera-abierto')}catch(e){}history.back()};
}
