/* Asistente local: contesta con los datos cargados. No usa llaves ni manda nada a ningún servicio de IA. */
const junta=s=>norm(s).replace(/[^A-Z0-9]/g,'');
const palabras=s=>norm(s).replace(/[^A-Z0-9]+/g,' ').trim().split(' ');
// Encuentra colonias mencionadas: nombre completo y, si no, por palabra distintiva (ej. "crespo")
function colonias(p){
  const todas=[...new Set(R.map(r=>r.col))],t=palabras(p),frases=new Set();
  for(let i=0;i<t.length;i++)for(let j=i+1;j<=Math.min(t.length,i+7);j++)frases.add(t.slice(i,j).join(''));
  const exactas=todas.filter(c=>junta(c).length>2&&frases.has(junta(c))).sort((a,b)=>junta(b).length-junta(a).length);
  if(exactas.length)return[exactas[0]];
  const sobran=/^(COLONIA|ZONA|CUANT\w*|PERSONAS?|CUENTAS?|EQUIPOS?|PENDIENTES?|ESTOY|CERCA\w*|LLEGO|LLEGAR|DONDE|TENGO|CALLE|QUEDAN?|FALTAN?)$/;
  return todas.filter(c=>palabras(c).some(w=>w.length>3&&!sobran.test(w)&&t.includes(w)));
}
const cifras=l=>{const p=l.filter(r=>!r.est);return`${l.length} cuentas (${p.length} pendientes, ${l.filter(recup).length} recuperadas, ${l.filter(r=>r.est&&!recup(r)).length} negativas). Equipos pendientes: ${p.reduce((s,r)=>s+(+r.eq||0),0)}.`};
const AYUDA=[
  [/CARGAR|SUBIR (LA )?CARTERA|IMPORTAR/,'En la pantalla principal, hasta abajo, toca "Cargar cartera (Excel)" y elige el archivo .xlsx.'],
  [/SERIE/,'Abre la cuenta. En "Números de serie" palomea los recibidos o escribe uno nuevo y toca "Agregar serie". También puedes corregirlos en "Modificar datos".'],
  [/MODIFIC|EDITAR|CORREG|CAMBIAR (EL )?(NOMBRE|TELEFONO|DIRECCION)/,'Abre la cuenta y toca "Modificar datos".'],
  [/PARCIAL/,'Si solo te dieron algunos equipos, palomea esas series y toca "Recuperado PARCIAL".'],
  [/MOTIVO|NEGATIVA/,'Abre la cuenta, elige el motivo en la lista y toca "Guardar motivo". Con "Otro motivo" agregas uno nuevo.'],
  [/REPORTE|EXCEL|ENTREGA|DESCARG/,'Hasta abajo de la pantalla principal elige el día y toca "Crear Excel del día". Queda guardado en "Mis archivos".'],
  [/ARCHIVO|DOCUMENTO|IDENTIFICA|RECIBO/,'En "Mis archivos" puedes subir, abrir y enviar documentos, y ver carteras y reportes anteriores.'],
  [/RESPALDO|PERDI|OTRO TELEFONO/,'En "Respaldo" crea un respaldo y envíalo. En otro teléfono usa "Restaurar un respaldo".'],
  [/EMERGENCIA|AUXILIO|ROBO|PELIGRO|911/,'Toca el botón rojo SOS de arriba. Ahí puedes llamar al 911.'],
  [/RECORRIDO|GRABAR|RASTRE/,'En "Mi recorrido" toca "Empezar a grabar". Deja la app abierta y la pantalla encendida.'],
  [/ORDEN|ACOMOD|RUTA/,'En "Orden de visitas" elige por colonia, ruta sugerida o "Yo lo acomodo".']];
const enlace=r=>({texto:`${r.calle} ${r.num}, ${r.col}${r.est?' ('+r.est+')':''}`,r});
async function responder(p){
  const t=norm(p).replace(/[¿?¡!.,]/g,' '),zm=t.match(/ZONA\s*(\d{1,2}|X)\b/),z=zm&&zm[1],cuenta=t.match(/\b\d{7,10}\b/);
  const pideDatos=/CUANT|CERCA|LISTA|CUALES|QUIEN|PENDIENTE|FALTAN|QUEDAN|HOY|MAS |COLONIA|ZONA|CALLE|BUSCA|CUENTA/.test(t);
  if(/EMERGENCIA|AUXILIO|PELIGRO|ASALT/.test(t))return{t:AYUDA[8][1]};
  if(/^\s*(COMO|DONDE)\b/.test(t)&&!/LLEG|CERCA|VOY/.test(t)){const a=AYUDA.find(([re])=>re.test(t));if(a)return{t:a[1]}}
  if(!R.length)return{t:'Primero carga la cartera para contestar sobre tus cuentas.'};
  if(cuenta){const l=R.filter(r=>r.cta===cuenta[0]);return l.length?{t:'Encontré:',l:l.map(enlace)}:{t:'No encontré esa cuenta.'}}
  const cs=colonias(t);
  if(/LLEG|CAMINO|COMO VOY/.test(t)){
    const destino=p.replace(/.*?(llegar?|llego|voy|camino)\s*(a|al|para|hacia)?\s*/i,'').replace(/[?¿]/g,'').trim();
    return destino?{t:'No conozco el tráfico ni los sentidos de las calles. Google Maps te marca el camino:',mapa:destino}:{t:'Dime a qué calle o colonia quieres llegar.'}}
  if(/CERCA/.test(t)){
    let desde,origen;
    if(cs.length===1){const aqui=R.filter(r=>!r.est&&r.col===cs[0]);if(aqui.length)return{t:`En ${cs[0]} tienes ${aqui.length} pendientes:`,l:aqui.sort(porCalle).slice(0,8).map(enlace)};
      desde=await buscarColonia(cs[0]);origen=cs[0];if(!desde)return{t:`No encontré ${cs[0]} en el mapa.`}}
    else if(cs.length>1)return{t:'¿En cuál de estas colonias estás? '+cs.join(', ')};
    else{desde=await ubicacion();origen='tu ubicación'}
    const pend=[...new Set(R.filter(r=>!r.est&&(!z||r.zona===z)).map(r=>r.col))],con=pend.filter(c=>O.geo[c]).sort((a,b)=>km(desde,O.geo[a])-km(desde,O.geo[b])).slice(0,3);
    if(!con.length)return{t:'Aún no tengo ubicadas tus colonias. Elige una zona, pon el orden "Ruta sugerida" y toca "Calcular ruta". Después pregúntame otra vez.'};
    const faltan=pend.filter(c=>!(c in O.geo)).length;
    return{t:`Más cercanas a ${origen} (en línea recta):\n`+con.map(c=>`• ${c}: ${km(desde,O.geo[c]).toFixed(1)} km, ${R.filter(r=>!r.est&&r.col===c).length} pendientes`).join('\n')+(faltan?`\nSolo comparé las colonias ya ubicadas; faltan ${faltan}.`:''),l:R.filter(r=>!r.est&&r.col===con[0]).sort(porCalle).slice(0,5).map(enlace)}}
  if(/HOY|LLEVO/.test(t)){const h=R.filter(r=>r.fecha===hoy());return{t:`Hoy marcaste ${h.length}: ${h.filter(recup).length} recuperadas (${h.filter(recup).reduce((s,r)=>s+r.esc.length,0)} equipos) y ${h.filter(r=>r.est&&!recup(r)).length} negativas.`}}
  if(/(MAS|MAYOR).*(PENDIENTE|CUENTA|PERSONA)|QUE COLONIA|QUE ZONA/.test(t)){
    const porZ=/QUE ZONA/.test(t),m={};R.filter(r=>!r.est&&(!z||r.zona===z)).forEach(r=>{const k=porZ?nombreZona(r.zona):r.col;m[k]=(m[k]||0)+1});
    return{t:'Con más pendientes:\n'+Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([c,n])=>`• ${c}: ${n}`).join('\n')}}
  const calle=t.match(/CALLE\s+(.+?)(\s+(EN|DE LA COLONIA|COLONIA)\s|\s*$)/);
  if(calle){const k=junta(calle[1]),l=R.filter(r=>junta(r.calle).includes(k)&&(!cs.length||cs.includes(r.col)));return l.length?{t:`En calles con "${calle[1].trim()}": ${cifras(l)}`,l:l.filter(r=>!r.est).slice(0,8).map(enlace)}:{t:'No encontré esa calle.'}}
  if(cs.length){
    if(/COLONIAS/.test(t)&&!/CUANT/.test(t))return{t:cs.join('\n')};
    const l=R.filter(r=>cs.includes(r.col));
    return{t:cs.map(c=>`${c}: ${cifras(R.filter(r=>r.col===c))}`).join('\n'),l:/LISTA|CUALES|QUIEN/.test(t)?l.filter(r=>!r.est).sort(porCalle).slice(0,15).map(enlace):[]}}
  if(z){const l=R.filter(r=>r.zona===z);if(!l.length)return{t:'No tengo esa zona.'};
    return{t:`${nombreZona(z)}: ${cifras(l)}`+(/COLONIA/.test(t)?'\nColonias: '+[...new Set(l.map(r=>r.col))].sort().join(', '):'')}}
  if(/CUANTAS ZONAS/.test(t))return{t:`Tienes ${zonas().length}: ${zonas().map(nombreZona).join(', ')}.`};
  if(/CUANTAS COLONIAS/.test(t))return{t:`Tienes ${new Set(R.map(r=>r.col)).size} colonias.`};
  if(/COLONIA\s+\w/.test(t))return{t:'No encontré esa colonia. Escríbela como aparece en la cartera.'};
  if(/CUANT|PENDIENTE|FALTAN|QUEDAN|TOTAL/.test(t))return{t:'En total: '+cifras(R)};
  const a=AYUDA.find(([re])=>re.test(t));if(a)return{t:a[1]};
  return{t:'No entendí. Prueba por ejemplo:\n• ¿Cuántas personas hay en 3 Guerras?\n• Estoy en Del Bosque, ¿cuál está más cerca?\n• ¿Cuántas faltan en zona 4?\n• ¿Cómo agrego una serie?'};
}
const H=[];
function chat(){
  actual='chat';
  $('#m').innerHTML=`${atras}<h3>Asistente</h3><small>Contesto sobre tu cartera y el uso de la app.</small>
  <div id="c">${H.map((m,i)=>`<div class="card">${m.yo?'<b>Tú: </b>':''}${esc(m.t).replace(/\n/g,'<br>')}${(m.l||[]).map((x,j)=>`<button class="s" data-m="${i}" data-j="${j}">${esc(x.texto)}</button>`).join('')}${m.mapa?`<a class="btn az s" target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(m.mapa+', Celaya, Guanajuato')}">📍 Abrir camino</a>`:''}</div>`).join('')}</div>
  <input id="p" placeholder="Escribe tu pregunta"><button id="env" class="ve s">Preguntar</button>`;
  ligaAtras();
  $$('[data-j]').forEach(b=>b.onclick=()=>{detalle(H[b.dataset.m].l[b.dataset.j].r);scrollTo(0,0)});
  const enviarP=async()=>{const p=$('#p').value.trim();if(!p)return;$('#env').disabled=true;H.push({yo:true,t:p});
    let r;try{r=await responder(p)}catch(e){r={t:'No pude obtener la ubicación. Revisa el permiso y tu internet.'}}
    H.push(r);if(actual==='chat'){chat();$('#c').lastElementChild.scrollIntoView()}};
  $('#env').onclick=enviarP;$('#p').onkeydown=e=>{if(e.key==='Enter')enviarP()};
}
abierto?entrar():acceso();
