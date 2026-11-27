const KEY='cartera-v1', OK='RECUP OK', PAR='PARCIAL OK';
const MOTIVOS=['NO LA CONOCEN','NO LO CONOCEN','NO HAY NUMERO','VACIA','ABANDONADA','CAMBIO DOMICILIO','NO TIENE EQUIPOS','NVO INQUILINO','SIN ETIQUETA','NO ACCESO','SE NEGO','EN EE UU','MURIO'];
let R=[], vista='pend', q='', zona='', actual=null, scroll=0;
try{R=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
const hoy=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const recup=r=>/^(RECUP|PARCIAL)/.test(r.est);
const clave=r=>r.k||(r.k=r.cta+'|'+(r.series[0]||''));
const nombreZona=z=>z==='X'?'SIN ZONA (X)':'ZONA '+z;
const zonas=()=>[...new Set(R.map(r=>r.zona).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));
function guardar(){try{localStorage.setItem(KEY,JSON.stringify(R));return true}catch(e){alert('No se pudo guardar en el teléfono. Descarga el reporte y un respaldo.');return false}}
function txt(c){let v=c.value;if(v==null)return'';if(typeof v==='object'){if(v instanceof Date)v=v.toISOString().slice(0,10);else if(v.richText)v=v.richText.map(t=>t.text).join('');else if('result'in v)v=v.result;else if(v.text)v=v.text;else v=''}return String(v??'').trim()}

/* ---------- Leer cartera ---------- */
function leerHoja(ws){
  for(let f=1;f<=Math.min(ws.rowCount,15);f++){
    const h=[];ws.getRow(f).eachCell({includeEmpty:true},(c,i)=>h[i]=norm(txt(c)).replace(/\s+/g,' '));
    const col=re=>h.findIndex(x=>x&&re.test(x));
    const k={cta:col(/^(CTA|CUENTA)/),col:col(/^COL/),calle:col(/^CALLE/),num:col(/^(NO\.?|NUM.*)$/),nom:col(/^NOMBRE/)};
    if(k.cta<0||k.calle<0)continue;
    k.mot=col(/^(MOTIVO|ESTATUS|STATUS)/);k.eq=col(/^EQUIPOS?/);k.fecha=col(/^FECHA/);k.nota=col(/^NOTA/);
    // En su cartera esas columnas van sin título: están entre "No" y "NOMBRE"
    if(k.mot<0&&k.num>0&&k.nom-k.num>=2)k.mot=k.num+1;
    if(k.eq<0&&k.nom-k.num>=3)k.eq=k.nom-1;
    const tels=[],series=[];h.forEach((x,i)=>{if(/^TEL/.test(x||''))tels.push(i);if(/^SERIE/.test(x||''))series.push(i)});
    const out=[];
    for(let n=f+1;n<=ws.rowCount;n++){
      const row=ws.getRow(n),g=i=>i>0?txt(row.getCell(i)):'';
      if(!g(k.cta))continue;
      const z=k.cta>1?norm(g(1)):'';
      const r={cta:g(k.cta),col:g(k.col),calle:g(k.calle),num:g(k.num),nom:g(k.nom),eq:g(k.eq),
        tels:tels.map(g).filter(Boolean),series:series.map(g).filter(Boolean),est:norm(g(k.mot)).replace(/\s+/g,' '),fecha:g(k.fecha),nota:g(k.nota),esc:[],zona:/^(\d{1,2}|X)$/.test(z)?z:''};
      if(r.est===OK)r.esc=[...r.series];
      clave(r);out.push(r);
    }
    return out;
  }
  return null;
}
async function importar(file){
  const av=$('#av2');if(av)av.textContent='Leyendo el archivo, espera…';
  try{
    const wb=new ExcelJS.Workbook();await wb.xlsx.load(await file.arrayBuffer());
    const hojas=wb.worksheets;
    const base=hojas.find(w=>/GENERAL/.test(norm(w.name)))||hojas.find(w=>leerHoja(w));
    const nuevos=base&&leerHoja(base);
    if(!nuevos||!nuevos.length)return alert('No encontré una hoja con las columnas CTA y CALLE.');
    if(nuevos.some(r=>!r.zona))hojas.forEach(w=>{const m=norm(w.name).match(/^ZONA (\w+)/);if(!m)return;const s=new Set((leerHoja(w)||[]).map(r=>r.cta));nuevos.forEach(r=>{if(!r.zona&&s.has(r.cta))r.zona=m[1]})});
    const prev=new Map(R.map(r=>[clave(r),r]));
    nuevos.forEach(r=>{const p=prev.get(r.k);if(!p)return;
      if(p.fecha||p.ed)Object.assign(r,{est:p.est,fecha:p.fecha,nota:p.nota,esc:p.esc,gps:p.gps});
      if(p.ed)Object.assign(r,{ed:true,col:p.col,calle:p.calle,num:p.num,nom:p.nom,eq:p.eq,tels:p.tels,series:p.series})});
    const set=new Set(nuevos.map(r=>r.k)),fuera=R.filter(r=>(r.fecha||r.ed)&&!set.has(r.k)).length;
    if(fuera&&!confirm(`Hay ${fuera} cuentas con cambios tuyos que no vienen en este archivo y se quitarán de la lista. ¿Ya descargaste tu reporte y quieres continuar?`))return;
    const antes=R;R=nuevos;if(!guardar()){R=antes;return}
    await guardarArchivo('Cartera recibida',file.name,file);
    zona='';q='';vista='pend';alert(`Listo: ${R.length} cuentas en ${zonas().length} zonas.`);lista();
  }catch(e){console.error(e);alert('No pude leer el archivo. Debe ser un Excel .xlsx')}
  finally{if(av)av.textContent=''}
}

/* ---------- Lista ---------- */
const enZona=()=>R.filter(r=>!zona||r.zona===zona);
function filtrados(){const t=norm(q);return enZona().filter(r=>(vista==='pend'?!r.est:!!r.est)&&(!t||norm([r.cta,r.col,r.calle,r.num,r.nom,...r.series].join(' ')).includes(t))).sort(comparar)}
function resumen(){const h=R.filter(r=>r.fecha===hoy());$('#res').textContent=R.length?`Pendientes ${R.filter(r=>!r.est).length} · Hoy: ${h.filter(recup).length} recup., ${h.filter(r=>r.est&&!recup(r)).length} neg.`:''}
function lista(){
  if(!abierto)return acceso();
  actual=null;resumen();
  const pend=z=>R.filter(r=>!r.est&&(!z||r.zona===z)).length;
  $('#m').innerHTML=`<div class="g"><button id="docs">📁 Mis archivos</button><button id="chat">💬 Asistente</button><button id="rutas">🛣️ Mi recorrido</button><button id="aj">⚙️ Respaldo</button></div>`
  +(R.length?`<h3>Cartera</h3><select id="z"><option value="">CARTERA GENERAL (${pend('')} pendientes)</option>${zonas().map(z=>`<option value="${esc(z)}" ${z===zona?'selected':''}>${esc(nombreZona(z))} (${pend(z)} pendientes)</option>`).join('')}</select>
  <div class="g"><button id="vp" class="${vista==='pend'?'az':''}">Pendientes</button><button id="vh" class="${vista==='hechas'?'az':''}">Ya marcadas</button></div>
  <input id="q" placeholder="Buscar calle, nombre, cuenta o serie" value="${esc(q)}">
  <h3>Orden de visitas</h3><select id="o">${[['colonia','Por colonia y calle'],['ruta','Ruta sugerida desde donde estoy'],['manual','Yo lo acomodo']].map(([v,t])=>`<option value="${v}" ${O.modo===v?'selected':''}>${t}</option>`).join('')}</select>
  ${O.modo==='ruta'?'<button id="calc" class="az s">Calcular ruta desde mi ubicación</button><small>Aproximada, por cercanía de colonias de la zona elegida. Solo se envían nombres de colonias a <a href="https://operations.osmfoundation.org/policies/nominatim/" target="_blank">OpenStreetMap</a>. © OpenStreetMap</small>':''}
  ${vista==='pend'?'<button id="sig" class="s">🗺️ Ver las siguientes 4 en Maps</button>':''}<div id="l"></div>
  <h3>Reporte</h3><input type="date" id="d" value="${hoy()}"><button id="rep" class="ve s">Crear Excel del día</button>`:'<p>Para empezar, carga el Excel de la cartera.</p>')
  +`<label class="btn s">Cargar cartera (Excel)<input type="file" id="f" accept=".xlsx" hidden></label><small id="av2"></small>`;
  $('#f').onchange=e=>e.target.files[0]&&importar(e.target.files[0]);
  $('#docs').onclick=()=>abrir(archivos);$('#chat').onclick=()=>abrir(chat);$('#rutas').onclick=()=>abrir(recorridos);$('#aj').onclick=()=>abrir(ajustes);
  if(!R.length)return;
  $('#z').onchange=e=>{zona=e.target.value;lista()};
  $('#o').onchange=e=>{if(e.target.value==='manual'&&!O.manual.length)O.manual=[...R].sort(porCalle).map(clave);O.modo=e.target.value;guardarO();lista()};
  if($('#calc'))$('#calc').onclick=calcularRuta;if($('#sig'))$('#sig').onclick=siguientes;
  $('#vp').onclick=()=>{vista='pend';lista()};$('#vh').onclick=()=>{vista='hechas';lista()};
  $('#q').oninput=e=>{q=e.target.value;tarjetas()};
  $('#rep').onclick=()=>reporte($('#d').value);tarjetas();
}
function tarjetas(max=40){
  const f=filtrados();let c=null;const mover=O.modo==='manual'&&vista==='pend';
  $('#l').innerHTML=f.slice(0,max).map((r,i)=>{const t=O.modo!=='manual'&&r.col!==c?`<h3>${esc(c=r.col)}</h3>`:'';return t+`<div class="card ${r.est?(recup(r)?'ok':'neg'):''}" data-i="${i}"><b>${esc(r.calle)} ${esc(r.num)}</b><br>${esc(r.nom)}<br><small>${esc(r.col)} · Cta ${esc(r.cta)} · ${esc(r.eq||'?')} equipo(s)${r.est?' · <b>'+esc(r.est)+'</b>':''}</small>${mover?`<div class="g"><button data-s="-1">▲ Subir</button><button data-s="1">▼ Bajar</button></div><button data-s="0">⏫ Poner primero</button>`:''}</div>`}).join('')
   +(f.length>max?`<button id="mas">Ver más (${f.length-max})</button>`:'')+(f.length?'':'<p>No hay cuentas aquí.</p>');
  $$('.card[data-i]').forEach(el=>el.onclick=()=>abrir(()=>detalle(f[el.dataset.i])));
  $$('[data-s]').forEach(b=>b.onclick=e=>{e.stopPropagation();mueve(f[b.closest('.card').dataset.i],+b.dataset.s,max)});
  if($('#mas'))$('#mas').onclick=()=>tarjetas(max+40);
}

/* ---------- Detalle de una cuenta ---------- */
function marcar(r,est,series){
  const a={...r};Object.assign(r,{est,fecha:est?hoy():'',esc:series??(est?[]:r.esc),gps:undefined});
  if(!guardar()){Object.assign(r,a);return}
  if(est)navigator.geolocation?.getCurrentPosition(p=>{r.gps=[+p.coords.latitude.toFixed(5),+p.coords.longitude.toFixed(5)];guardar()},()=>{},{timeout:15000,maximumAge:30000,enableHighAccuracy:true});
  history.back();
}
function detalle(r){
  actual=r;
  $('#m').innerHTML=`<button id="v">← Regresar</button><div class="card"><b>${esc(r.calle)} ${esc(r.num)}</b><br>${esc(r.col)}<br>${esc(r.nom)}<br><small>Cuenta ${esc(r.cta)} · ${esc(r.eq||'?')} equipo(s) · ${r.zona?esc(nombreZona(r.zona)):''}</small>${r.est?`<br><b>Marcada: ${esc(r.est)} ${esc(r.fecha)}</b>`:''}</div>
  <a class="btn az s" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir(r))}">📍 Ir con Google Maps</a>
  ${r.tels.map(t=>`<a class="btn s" href="tel:${esc(t.replace(/[^\d+]/g,''))}">📞 ${esc(t)}</a>`).join('')}
  <button id="ed">✏️ Modificar datos</button>
  <h3>Números de serie</h3><small>Palomea los equipos que recibiste.</small>
  ${r.series.map((s,i)=>`<label class="serie"><input type="checkbox" data-c="${i}" ${r.esc.includes(s)?'checked':''}><span>${esc(s)}</span></label>`).join('')||'<p>Sin series.</p>'}
  <input id="ns" placeholder="Escribe otra serie" autocapitalize="characters"><button id="as" class="s">➕ Agregar serie</button>
  ${'BarcodeDetector'in window?'<label class="btn s">📷 Foto al código de barras<input id="cam" type="file" accept="image/*" capture="environment" hidden></label>':''}
  <button id="ok" class="ve s">✔ RECUPERADO (todos)</button><button id="par" class="am s">Recuperado PARCIAL (solo palomeados)</button>
  <h3>No se recuperó</h3><select id="mo"><option value="">Elige el motivo…</option>${[...new Set([...MOTIVOS,...O.motivos,...(r.est&&!recup(r)?[r.est]:[])])].map(m=>`<option ${m===r.est?'selected':''}>${esc(m)}</option>`).join('')}<option value="+">➕ Otro motivo (agregar)</option></select>
  <button id="gm" class="az s">Guardar motivo</button>
  <h3>Nota</h3><input id="n" value="${esc(r.nota)}" placeholder="Opcional">
  ${r.est?'<button id="del" class="ro s">Quitar marca (volver a pendiente)</button>':''}`;
  const redibuja=()=>{const y=scrollY;detalle(r);scrollTo(0,y)};
  const agrega=s=>{s=norm(s).replace(/\s+/g,'');if(!s)return;if(!r.series.some(x=>norm(x)===s)){r.series.push(s);r.ed=true}const real=r.series.find(x=>norm(x)===s);if(!r.esc.includes(real))r.esc.push(real);guardar();redibuja()};
  $('#v').onclick=()=>history.back();$('#ed').onclick=()=>editar(r);
  $$('[data-c]').forEach(c=>c.onchange=()=>{r.esc=$$('[data-c]:checked').map(x=>r.series[x.dataset.c]);r.ed=true;guardar()});
  $('#as').onclick=()=>agrega($('#ns').value);
  $('#ok').onclick=()=>{if(confirm(`¿Recibiste TODOS los equipos (${r.series.length} series)?`))marcar(r,OK,[...r.series])};
  $('#par').onclick=()=>{if(!r.esc.length)return alert('Primero palomea o agrega las series que recibiste.');marcar(r,PAR,[...r.esc])};
  $('#mo').onchange=e=>{if(e.target.value!=='+')return;const m=norm(prompt('Escribe el nuevo motivo'));if(!m){e.target.value='';return}
    if(!MOTIVOS.includes(m)&&!O.motivos.includes(m)){O.motivos.push(m);guardarO()}
    if(![...e.target.options].some(o=>o.value===m))e.target.add(new Option(m,m),e.target.options.length-1);e.target.value=m};
  $('#gm').onclick=()=>{const m=$('#mo').value;if(!m||m==='+')return alert('Primero elige un motivo');if(/^(RECUP|PARCIAL)/.test(m))return alert('Para recuperados usa los botones verde o naranja.');marcar(r,m)};
  $('#n').oninput=e=>{r.nota=e.target.value;r.ed=true;guardar()};
  if($('#del'))$('#del').onclick=()=>marcar(r,'');
  if($('#cam'))$('#cam').onchange=async e=>{try{
    const c=await new BarcodeDetector().detect(await createImageBitmap(e.target.files[0]));
    if(!c.length)return alert('No se leyó el código. Acércate y vuelve a intentar.');
    for(const x of c){const s=norm(x.rawValue).replace(/\s+/g,'');
      if(r.series.some(y=>norm(y)===s)||confirm(`La serie ${s} no estaba en esta cuenta. ¿Agregarla?`))agrega(s)}
  }catch(x){alert('No se pudo leer la foto.')}};
}
function editar(r){
  const campos=[['col','Colonia'],['calle','Calle'],['num','Número'],['nom','Nombre'],['eq','Equipos']];
  $('#m').innerHTML=`<h3>Modificar cuenta ${esc(r.cta)}</h3>${campos.map(([k,t])=>`<label class="t">${t}</label><input data-k="${k}" value="${esc(r[k])}">`).join('')}
  <label class="t">Teléfonos (uno por renglón)</label><textarea id="et" rows="3">${esc(r.tels.join('\n'))}</textarea>
  <label class="t">Números de serie (uno por renglón)</label><textarea id="es" rows="6">${esc(r.series.join('\n'))}</textarea>
  <button id="gu" class="ve s">Guardar cambios</button><button id="ca">Cancelar</button>`;
  scrollTo(0,0);
  $('#ca').onclick=()=>detalle(r);
  $('#gu').onclick=()=>{const l=s=>[...new Set($(s).value.split('\n').map(x=>x.trim()).filter(Boolean))];
    $$('[data-k]').forEach(i=>r[i.dataset.k]=i.value.trim());r.tels=l('#et');r.series=l('#es');r.esc=r.esc.filter(s=>r.series.includes(s));r.ed=true;guardar();detalle(r);scrollTo(0,0)};
}

/* ---------- Excel con su formato ---------- */
async function crearExcel(fecha){
  const wb=new ExcelJS.Workbook(),dia=R.filter(r=>r.fecha===fecha);
  const f=new Date(fecha+'T12:00').toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const l={style:'thin'},B={top:l,left:l,bottom:l,right:l},F={name:'Arial Narrow',size:9};
  const amarillo={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}},verde={type:'pattern',pattern:'solid',fgColor:{argb:'FFC6E0B4'}};
  const num=v=>/^[1-9]\d{0,14}$/.test(v)?Number(v):v, rell=(a,n)=>Array.from({length:n},(_,i)=>a[i]||'');
  const hoja=(nombre,titulo,filas,completa)=>{
    const ws=wb.addWorksheet(nombre,{pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'3:3'}});
    const nt=completa?filas.reduce((m,r)=>Math.max(m,r.tels.length),3):0,ns=completa?filas.reduce((m,r)=>Math.max(m,r.series.length),5):0;
    const heads=['','','CTA','COL.','CALLE','No.','MOTIVO','EQUIPOS','NOMBRE',...(completa?[...rell([],nt).map((_,i)=>'TEL '+(i+1)),'EQUIPOS',...rell([],ns).map((_,i)=>'Serie '+(i+1)),'FECHA','NOTA']:[])];
    [4,5,10,20,24,8,19,5,32,...(completa?[...Array(nt).fill(11),5,...Array(ns).fill(19),11,25]:[])].forEach((w,i)=>ws.getColumn(i+1).width=w);
    ws.mergeCells('B2:I2');const t=ws.getCell('B2');t.value={richText:[{text:titulo,font:{name:'Arial Narrow',size:22,bold:true,italic:true}},{text:'\n'+f,font:{...F,size:10,bold:true}}]};
    t.alignment={horizontal:'right',vertical:'bottom',wrapText:true};ws.getRow(2).height=50;ws.getRow(3).height=48;
    heads.forEach((h,i)=>{const c=ws.getRow(3).getCell(i+1);c.value=h;c.border=B;c.font={...F,bold:true};c.fill=amarillo;c.alignment={horizontal:'center',vertical:'middle',textRotation:h==='EQUIPOS'?90:0}});
    filas.forEach((r,n)=>{
      const v=[num(r.zona),n+1,num(r.cta),r.col,r.calle,num(r.num),r.est,num(r.eq),r.nom,...(completa?[...rell(r.tels,nt),num(r.eq),...rell(r.series,ns),r.fecha,r.nota]:[])];
      const row=ws.getRow(n+4);v.forEach((x,i)=>{const c=row.getCell(i+1);c.value=x;c.border=B;c.font=i===6?{...F,italic:true}:F;if(i===6||i===7)c.alignment={horizontal:'center'};if(i===6&&r.est)c.fill=verde});
    });
    if(completa)ws.autoFilter={from:{row:3,column:1},to:{row:3,column:heads.length}};
  };
  const orden=a=>[...a].sort(porCalle);
  hoja('CARTERA GENERAL','GENERAL',R,true);
  zonas().forEach(z=>hoja(nombreZona(z).replace(/[()]/g,''),nombreZona(z),R.filter(r=>r.zona===z),true));
  hoja('NEGATIVAS','NEGATIVAS',orden(dia.filter(r=>!recup(r))));
  // ENTREGA: cuenta, estatus, cantidad y series recibidas
  const e=wb.addWorksheet('ENTREGA'),rec=orden(dia.filter(recup)),ns=rec.reduce((m,r)=>Math.max(m,r.esc.length),1);
  e.addRow([`ENTREGA ${f}`]).font={...F,size:14,bold:true};
  e.addRow(['CTA','ESTATUS','EQUIPOS',...rell([],ns).map((_,i)=>'Serie '+(i+1))]).eachCell(c=>{c.fill=amarillo;c.border=B;c.font={...F,bold:true}});
  rec.forEach(r=>e.addRow([num(r.cta),r.est,r.esc.length,...rell(r.esc,ns)]).eachCell({includeEmpty:true},c=>{c.border=B;c.font=F}));
  e.addRow(['TOTAL','',rec.reduce((s,r)=>s+r.esc.length,0)]).font={...F,bold:true};
  [11,13,8,...Array(ns).fill(20)].forEach((w,i)=>e.getColumn(i+1).width=w);
  return wb.xlsx.writeBuffer();
}
async function reporte(fecha){
  if(!fecha)return alert('Elige una fecha');
  if(!R.some(r=>r.fecha===fecha)&&!confirm('No hay visitas marcadas en esa fecha. ¿Crear de todos modos?'))return;
  const b=$('#rep');b.disabled=true;b.textContent='Creando Excel, espera…';await new Promise(f=>setTimeout(f,60));
  try{
    const nombre=`Reporte ${fecha}.xlsx`,archivo=new Blob([await crearExcel(fecha)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    await guardarArchivo('Reporte',nombre,archivo);
    if(confirm('Excel creado y guardado en "Mis archivos". ¿Enviarlo o descargarlo ahora?'))await enviar({nombre,archivo});
  }catch(e){console.error(e);alert('No se pudo crear el Excel.')}
  finally{b.disabled=false;b.textContent='Crear Excel del día'}
}
onpopstate=()=>{lista();scrollTo(0,scroll)};
navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
