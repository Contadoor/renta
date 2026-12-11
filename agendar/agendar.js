/* ═══════════════════════════════════════════════════════════════════════
   Contadoor · «Agenda tu reunión» (ASE-ENLACE, 11-12-2026). El cliente sin cuenta de MiContadoor agenda su reunión de Asesorías Al Día.
   · El enlace trae un token en el FRAGMENTO (#t=…): nunca viaja a un servidor web ni queda en registros; solo se manda a la API.
   · Mismas reglas que la app: cupo del plan, horarios libres de la encargada, sala única; la reunión queda «por confirmar».
   · Todo el texto se pinta con textContent (sin innerHTML con datos).
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var API = 'https://ulxoxqbuxiuylaolaqxj.supabase.co/functions/v1/ase-agendar-publica';
  var TZ = 'America/Santiago';
  var $ = function (s) { return document.querySelector(s); };
  var token = (location.hash.match(/(?:^#|&)t=([A-Za-z0-9_-]{43})(?:&|$)/) || [])[1] || null;
  var D = null, S = { tema: null, horarios: [], dia: null, sel: null };
  var TEMAS = { contable: ['Contable', 'IVA, impuestos, contabilidad y reportes', 'i-chart'], rrhh: ['RR. HH.', 'Trabajadores, contratos, remuneraciones', 'i-users'],
    estrategico: ['Estratégica', 'Crecimiento y decisiones del negocio', 'i-target'] };
  var MSG = { ASE_HORA_NO_DISPONIBLE: 'Ese horario se acaba de ocupar. Elige otro.', ASE_SIN_CUPO: 'Ya usaste la reunión incluida en tu plan para este período.',
    ASE_MOTIVO: 'Cuéntanos en al menos 5 letras qué quieres revisar.', ASE_SIN_CLAVES: 'Por seguridad, no escribas claves ni contraseñas en el motivo.',
    ASE_SIN_ANFITRION: 'Ese tema no está disponible para tu empresa por ahora.', ASE_ENLACE_TOPE: 'Ya tienes varias reuniones pendientes. Escríbenos en tu grupo de WhatsApp.',
    ASE_DATOS: 'Revisa los datos e inténtalo de nuevo.', RED: 'Sin conexión. Revisa tu internet e intenta de nuevo.' };
  function txt(c) { return MSG[c] || 'Algo falló. Intenta de nuevo o escríbenos en tu grupo de WhatsApp.'; }
  function el(tag, cls, t) { var x = document.createElement(tag); if (cls) x.className = cls; if (t != null) x.textContent = t; return x; }
  function ic(id) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#' + id); s.appendChild(u); return s; }
  function ver(id) { ['#v-cargando', '#v-agendar', '#v-listo', '#v-error'].forEach(function (v) { $(v).hidden = v !== id; }); }
  function fmt(o) { return function (iso) { return new Intl.DateTimeFormat('es-CL', Object.assign({ timeZone: TZ }, o)).format(new Date(iso)); }; }
  var diaKey = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }), hora = fmt({ hour: '2-digit', minute: '2-digit', hour12: false }),
    sem = fmt({ weekday: 'short' }), num = fmt({ day: 'numeric' }), mes = fmt({ month: 'short' }), largo = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
  /* Foto de la analista: misma fuente y misma regla que Gestoor (assets/equipo.js): assets/equipo/<slug>.jpg; si no hay, iniciales. */
  var FOTOS = 'https://gestoor.contadoor.cl/assets/equipo/';
  function slug(n) { return String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function iniciales(n) { var p = String(n || '').trim().split(/\s+/).filter(Boolean); return p.length ? (p[0].charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase() : '?'; }
  function avatar(nombre) {
    var a = el('span', 'ag-av', iniciales(nombre)); a.setAttribute('aria-hidden', 'true');
    var s = slug(nombre); if (!s) return a;
    var img = new Image(); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', function () { a.textContent = ''; a.appendChild(img); a.classList.add('foto'); });
    img.src = FOTOS + s + '.jpg';
    return a;
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function cuando(h) { return cap(largo(h.inicio)) + ' a las ' + hora(h.inicio) + ' h'; }
  function api(accion, extra) {
    var b = { accion: accion, token: token }; Object.keys(extra || {}).forEach(function (k) { b[k] = extra[k]; });
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, codigo: 'ERROR_INTERNO' }; }); }, function () { return { ok: false, codigo: 'RED' }; })
      .then(function (d) { if (d && d.codigo === 'ASE_ENLACE_INVALIDO') { ver('#v-error'); } return d || {}; });
  }
  function error(t, m) { $('#t-error-tit').textContent = t; $('#t-error').textContent = m; ver('#v-error'); }

  function cupoTexto(c) {
    if (!c) return '';
    if (c.disponibles > 0) return 'Tu plan incluye ' + (c.n === 1 ? 'una reunión' : c.n + ' reuniones') + (c.cada_meses === 1 ? ' al mes' : ' cada ' + c.cada_meses + ' meses') + '. Te queda' + (c.disponibles === 1 ? ' 1 disponible.' : 'n ' + c.disponibles + ' disponibles.');
    return 'Ya usaste la reunión incluida en tu plan para este período. Puedes agendar una asesoría adicional de $35.000 (60 minutos).';
  }
  function pintarTemas() {
    var box = $('#l-temas'); box.textContent = '';
    (D.temas || []).forEach(function (t) {
      var x = TEMAS[t.tema]; if (!x) return;
      var b = el('button', 'ag-tema'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(S.tema === t.tema)); b.dataset.tema = t.tema;
      b.appendChild(t.disponible && t.con && t.con.nombre ? avatar(t.con.nombre) : ic(x[2])); var w = el('div'); w.appendChild(el('b', null, x[0]));
      w.appendChild(el('span', null, t.disponible ? (t.con && t.con.nombre ? 'Con ' + t.con.nombre + ' · ' : '') + x[1] : 'No disponible para tu empresa por ahora'));
      b.appendChild(w); if (!t.disponible) b.disabled = true; box.appendChild(b);
    });
    $('#t-cupo').textContent = cupoTexto(D.cupo);
  }
  function pintarProximas() {
    var L = D.proximas || []; $('#c-proximas').hidden = !L.length; var ul = $('#l-proximas'); ul.textContent = '';
    L.forEach(function (r) { ul.appendChild(el('li', null, cuando(r) + ' · ' + (TEMAS[r.tema] ? TEMAS[r.tema][0] : r.tema) + (r.con ? ' con ' + r.con : '') + ' · ' + (r.estado === 'confirmada' ? 'confirmada' : 'por confirmar'))); });
  }
  function elegirTema(t) {
    S.tema = t; S.sel = null; S.dia = null; pintarTemas(); $('#c-hora').hidden = false; $('#c-motivo').hidden = true;
    var ld = $('#l-dias'), lh = $('#l-horas'); ld.textContent = ''; lh.textContent = ''; lh.appendChild(el('p', 'ayuda-s', 'Buscando horarios…'));
    api('horarios', { tema: t }).then(function (d) {
      if (S.tema !== t) return;
      lh.textContent = '';
      if (!d.ok) { lh.appendChild(el('p', 'err on', txt(d.codigo))); return; }
      S.horarios = d.horarios || [];
      if (!S.horarios.length) { lh.appendChild(el('p', 'ag-txt', 'No hay horarios libres en las próximas semanas. Escríbenos en tu grupo de WhatsApp y te buscamos uno.')); return; }
      var dias = []; S.horarios.forEach(function (h) { var k = diaKey(h.inicio); if (dias.indexOf(k) < 0) dias.push(k); });
      dias.forEach(function (k) {
        var h0 = S.horarios.filter(function (h) { return diaKey(h.inicio) === k; })[0];
        var b = el('button', 'ag-dia'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.dia = k;
        b.appendChild(document.createTextNode(cap(sem(h0.inicio).replace('.', '')))); b.appendChild(el('b', null, num(h0.inicio))); b.appendChild(document.createTextNode(mes(h0.inicio).replace('.', '')));
        ld.appendChild(b);
      });
      elegirDia(dias[0]);
    });
  }
  function elegirDia(k) {
    S.dia = k; S.sel = null; $('#c-motivo').hidden = true;
    document.querySelectorAll('.ag-dia').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.dia === k)); });
    var lh = $('#l-horas'); lh.textContent = '';
    S.horarios.forEach(function (h, i) {
      if (diaKey(h.inicio) !== k) return;
      var b = el('button', 'ag-hora' + (h.incluida ? '' : ' pagada'), hora(h.inicio)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.dataset.i = i;
      if (!h.incluida) b.title = 'Asesoría adicional de $35.000';
      lh.appendChild(b);
    });
  }
  function elegirHora(i) {
    S.sel = S.horarios[i];
    document.querySelectorAll('.ag-hora').forEach(function (b) { b.setAttribute('aria-checked', String(Number(b.dataset.i) === i)); });
    $('#c-motivo').hidden = false; $('#c-pago').hidden = S.sel.incluida; $('#acepto').checked = false;
    var r = $('#t-resumen'); r.textContent = ''; r.appendChild(document.createTextNode('Vas a solicitar: '));
    r.appendChild(el('b', null, (TEMAS[S.tema] || [''])[0] + ' · ' + cuando(S.sel)));
    $('#e-agendar').classList.remove('on');
    $('#c-motivo').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function agendar(btn) {
    var e = $('#e-agendar'), m = $('#motivo').value.trim();
    function mal(t) { e.textContent = t; e.classList.add('on'); }
    if (!S.sel) return mal('Elige un horario.');
    if (m.length < 5) return mal(txt('ASE_MOTIVO'));
    var pag = !S.sel.incluida; if (pag && !$('#acepto').checked) return mal('Marca la aceptación de la asesoría adicional de $35.000.');
    btn.classList.add('cargando'); btn.disabled = true;
    api('solicitar', { tema: S.tema, inicio: S.sel.inicio, motivo: m, pagada: pag }).then(function (d) {
      btn.classList.remove('cargando'); btn.disabled = false;
      if (!d.ok) { mal(txt(d.codigo)); if (d.codigo === 'ASE_HORA_NO_DISPONIBLE') elegirTema(S.tema); return; }
      var tc = (D.temas || []).filter(function (x) { return x.tema === S.tema; })[0], quien = tc && tc.con && tc.con.nombre;
      var cab = $('#t-con'); cab.textContent = ''; if (quien) { cab.appendChild(avatar(quien)); cab.appendChild(el('b', null, quien)); }
      $('#t-listo').textContent = (TEMAS[S.tema] || [''])[0] + ' · ' + cuando(S.sel) + (pag ? ' · asesoría adicional $35.000' : '');
      $('#motivo').value = ''; ver('#v-listo'); window.scrollTo(0, 0);
    });
  }
  function abrir() {
    ver('#v-cargando');
    api('abrir').then(function (d) {
      if (!d.ok) { if (d.codigo !== 'ASE_ENLACE_INVALIDO') error('No pudimos cargar la agenda', txt(d.codigo)); return; }
      D = d; S = { tema: null, horarios: [], dia: null, sel: null };
      $('#t-empresa').textContent = d.empresa || 'tu empresa';
      $('#t-dur').textContent = d.cupo && d.cupo.disponibles > 0 ? String(d.cupo.duracion_min || 40) : '60';
      pintarProximas(); pintarTemas(); $('#c-hora').hidden = true; $('#c-motivo').hidden = true; ver('#v-agendar');
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (!token) { ver('#v-error'); return; }
    $('#l-temas').addEventListener('click', function (ev) { var b = ev.target.closest('.ag-tema'); if (b && !b.disabled) elegirTema(b.dataset.tema); });
    $('#l-dias').addEventListener('click', function (ev) { var b = ev.target.closest('.ag-dia'); if (b) elegirDia(b.dataset.dia); });
    $('#l-horas').addEventListener('click', function (ev) { var b = ev.target.closest('.ag-hora'); if (b) elegirHora(Number(b.dataset.i)); });
    $('#btn-agendar').addEventListener('click', function () { agendar(this); });
    $('#btn-otra').addEventListener('click', abrir);
    abrir();
  });
})();
