/* ═══════════════════════════════════════════════════════════════════════
   Contadoor · «Tus accesos» (ONB-ACCESOS-1, 07-12-2026). Página del cliente nuevo para entregar sus accesos en un solo lugar.
   · El enlace trae un token en el FRAGMENTO (#t=…): nunca viaja a un servidor web ni queda en registros; solo se manda a la API.
   · Entrar = código de 6 dígitos al correo de la ficha. Sesión solo en memoria (nada en localStorage/cookies).
   · Cada clave se SELLA aquí con la llave PÚBLICA de recepción (sobre.js, contexto «ONB»): la API y la base no pueden abrirla.
   · ONB-3 (08-12): si el enlace viene de Onboarding (cliente sin ficha), primero pide RUT y razón social; las claves se habilitan con el RUT.
   · ONB-5 (09-12): «Tus empresas» — la misma persona agrega otras empresas (cada una queda como cliente aparte) y pasa de una a otra
     sin pedir otro código. Una sesión por empresa, solo en memoria.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var API = 'https://ulxoxqbuxiuylaolaqxj.supabase.co/functions/v1/onb-accesos-publica';
  var CFG = window.RENTA_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };
  var token = (location.hash.match(/(?:^#|&)t=([A-Za-z0-9_-]{43})(?:&|$)/) || [])[1] || null;
  var sesion = null, LLAVE = null, PRE = null, DATOS = {}, SES = {}, EMPS = [], SESRUT = {};
  var NOMBRES = { sii_empresa: 'Clave SII de la empresa', sii_socio: 'Clave SII', previred: 'Previred', licencias: 'Portal de Licencias Médicas', caja: 'Caja de compensación' };
  var ESTADOS = { en_ficha: ['ok', 'Ya la tenemos'], entregada: ['ok', 'Recibida'], por_telefono: ['tel', 'Por teléfono'], no_aplica: ['na', 'No aplica'],
    pendiente: ['pend', 'Pendiente'], caducada: ['pend', 'Pendiente'] };
  var CAJAS = ['Los Andes', 'La Araucana', 'Los Héroes', '18 de Septiembre'];
  var MSG = { DEMASIADOS_INTENTOS: 'Demasiados intentos. Espera unos minutos y vuelve a probar.', CODIGO_INVALIDO: 'El código no es correcto o venció. Pide uno nuevo.',
    SESION_INVALIDA: 'Tu sesión venció. Vuelve a entrar con un código nuevo.', TITULAR_NO_COINCIDE: 'Ese RUT no corresponde a esta empresa o a sus socios.',
    CLAVE_NO_GUARDADA: 'No pudimos guardar esa clave. Recarga la página e inténtalo de nuevo.', RED: 'Sin conexión. Revisa tu internet e intenta de nuevo.',
    DATOS_INVALIDOS: 'Revisa los datos marcados.', NO_DISPONIBLE: 'Estamos con mantención. Intenta en unos minutos.',
    EMPRESA_REPETIDA: 'Esa empresa ya está en tu lista.', EMPRESA_REGISTRADA: 'Esa empresa ya está registrada en Contadoor. Escríbenos en tu grupo de WhatsApp y la vemos.',
    EMPRESAS_MAX: 'Aquí puedes tener hasta 6 empresas. Para más, escríbenos en tu grupo de WhatsApp.', EMPRESA_NO_DISPONIBLE: 'Esa empresa ya no está disponible en este enlace.' };

  function txt(e) { return MSG[e] || 'Algo falló. Intenta de nuevo o escríbenos en tu grupo de WhatsApp.'; }
  function el(tag, cls, t) { var x = document.createElement(tag); if (cls) x.className = cls; if (t != null) x.textContent = t; return x; }
  function ic(id) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#' + id); s.appendChild(u); return s; }
  function ver(id) { ['#v-entrar', '#v-form', '#v-error'].forEach(function (v) { $(v).hidden = v !== id; }); window.scrollTo(0, 0); }
  function err(id, m) { var e = $(id); e.textContent = m || ''; e.classList.toggle('on', !!m); }
  function rutF(r) { var p = String(r || '').split('-'); return p[0] ? p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + (p[1] || '') : ''; }
  function rutNormal(s) {
    var c = String(s || '').toUpperCase().replace(/[^0-9K]/g, ''); if (c.length < 8 || c.length > 9) return '';
    var cu = c.slice(0, -1), dv = c.slice(-1), su = 0, m = 2; if (!/^\d{7,8}$/.test(cu)) return '';
    for (var i = cu.length - 1; i >= 0; i--) { su += +cu[i] * m; m = m === 7 ? 2 : m + 1; }
    var r = 11 - (su % 11); return (r === 11 ? '0' : r === 10 ? 'K' : String(r)) === dv ? cu + '-' + dv : '';
  }

  function api(accion, extra) {
    var b = { accion: accion }; Object.keys(extra || {}).forEach(function (k) { b[k] = extra[k]; });
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: r.status === 503 ? 'NO_DISPONIBLE' : 'ERROR_INTERNO' }; })
        .then(function (d) { if (d && d.error === 'SESION_INVALIDA') salir(true); return d || {}; }); }, function () { return { ok: false, error: 'RED' }; });
  }
  function ocupado(btn, si) { btn.disabled = si; btn.classList.toggle('cargando', si); }

  /* ── Entrar ── */
  var reenvioT = null;
  function pedir(btn) {
    err('#e-entrar'); ocupado(btn, true);
    api('pedir_codigo', { token: token }).then(function (d) {
      ocupado(btn, false);
      if (!d.ok) return err('#e-entrar', txt(d.error));
      $('#caja-cod').hidden = false; $('#btn-pedir').hidden = true; $('#cod').focus();
      var r = $('#btn-reenviar'); r.disabled = true; clearTimeout(reenvioT); reenvioT = setTimeout(function () { r.disabled = false; }, 60000);
    });
  }
  function validar() {
    var c = $('#cod').value.replace(/\D/g, '');
    if (c.length !== 6) return err('#e-entrar', 'Escribe los 6 dígitos del código.');
    err('#e-entrar'); ocupado($('#btn-validar'), true);
    api('verificar', { token: token, codigo: c }).then(function (d) {
      ocupado($('#btn-validar'), false);
      if (!d.ok) return err('#e-entrar', txt(d.error));
      sesion = d.sesion; $('#cod').value = ''; cargar();
    });
  }
  function salir(vencida) {
    if (!vencida) { var todas = Object.keys(SES).map(function (k) { return SES[k]; }); if (sesion && todas.indexOf(sesion) < 0) todas.push(sesion);
      todas.forEach(function (s) { api('cerrar_sesion', { sesion: s }); }); }
    sesion = null; PRE = null; SES = {}; EMPS = []; SESRUT = {}; $('#caja-cod').hidden = true; $('#btn-pedir').hidden = false; ver('#v-entrar');
    if (vencida) err('#e-entrar', MSG.SESION_INVALIDA);
  }

  /* ── Formulario ── */
  function cargar() {
    return api('precarga', { sesion: sesion }).then(function (d) {
      if (!d.ok) return;
      // ONB-AUTO: se sella con la llave que anuncia el servidor (la del servidor → pasan solas a la ficha; la del Mac → como antes).
      var L = [CFG.RECEPCION_LLAVE_ONB, CFG.RECEPCION_LLAVE].filter(function (x) { return x && x.kid === d.kid; })[0] || null;
      LLAVE = L;
      if (!L || !window.RentaSobre || !window.crypto || !window.crypto.subtle) {
        ver('#v-error'); $('#t-error').textContent = 'Esta página está desactualizada o tu navegador no permite cifrar. Recarga la página; si sigue, escríbenos en tu grupo de WhatsApp.'; return;
      }
      PRE = d; DATOS = (d.resumen && d.resumen.datos) || {};
      $('#emp').textContent = d.empresa.razon_social || 'te damos la bienvenida';
      empresa();
      if (!$('#d-correo').dataset.tocado) {
        $('#d-correo').value = DATOS.correo_notificaciones || ''; $('#d-cnombre').value = DATOS.contacto_nombre || ''; $('#d-ctel').value = DATOS.contacto_telefono || '';
        $('#d-anom').value = DATOS.contador_nombre || ''; $('#d-acor').value = DATOS.contador_correo || ''; $('#d-atel').value = DATOS.contador_telefono || '';
      }
      pintar(); ver('#v-form'); empresas();
    });
  }
  /* ONB-5 · Tus empresas */
  function empresas() {
    return api('empresas', { sesion: sesion }).then(function (d) {
      if (!d.ok) return;
      EMPS = d.empresas || [];
      EMPS.forEach(function (x) { if (x.id == null) return; if (x.actual) SES[x.id] = sesion; else if (!SES[x.id] && x.rut && SESRUT[x.rut]) SES[x.id] = SESRUT[x.rut]; });
      var c = $('#l-empresas'); c.textContent = '';
      EMPS.forEach(function (x) {
        var f = el('div', 'ax-emp' + (x.actual ? ' actual' : '')), t = el('div', 'ax-emp-t');
        t.appendChild(el('b', '', x.razon_social || 'Empresa sin nombre')); t.appendChild(el('span', '', x.rut ? rutF(x.rut) : 'Falta el RUT'));
        f.appendChild(t);
        f.appendChild(el('span', 'ax-est ' + (x.completo ? 'ok' : 'pend'), x.completo ? 'Completa' : (x.faltan === 1 ? 'Falta 1 dato' : 'Faltan ' + x.faltan + ' datos')));
        if (x.actual) f.appendChild(el('span', 'ax-emp-aqui', 'Estás aquí'));
        else { var b = el('button', 'btn btn-sec', 'Ver'); b.type = 'button'; b.addEventListener('click', function () { cambiarEmpresa(x, b); }); f.appendChild(b); }
        c.appendChild(f);
      });
      $('#d-agregar').hidden = EMPS.length >= (d.max || 6);
    });
  }
  function limpiarForm() {
    ['#e-rut', '#e-razon', '#d-correo'].forEach(function (s) { delete $(s).dataset.tocado; });
    ['#ns-rut', '#ns-nombre'].forEach(function (s) { $(s).value = ''; });
    err('#e-form'); err('#e-empresa');
  }
  function irA(s) { if (PRE && PRE.empresa && PRE.empresa.rut) SESRUT[PRE.empresa.rut] = sesion; sesion = s; limpiarForm(); return cargar(); }
  function cambiarEmpresa(x, b) {
    err('#e-agregar');
    if (SES[x.id]) return irA(SES[x.id]);
    ocupado(b, true);
    api('empresa_abrir', { sesion: sesion, id: x.id }).then(function (d) {
      ocupado(b, false);
      if (!d.ok) { err('#e-agregar', txt(d.error)); return empresas(); }
      SES[x.id] = d.sesion; irA(d.sesion);
    });
  }
  function agregarEmpresa() {
    var r = rutNormal($('#ne-rut').value), n = $('#ne-razon').value.trim(), b = $('#btn-agregar-emp');
    if (!r) return err('#e-agregar', 'Revisa el RUT de la otra empresa.');
    if (n.length < 2) return err('#e-agregar', 'Escribe la razón social.');
    if (EMPS.some(function (x) { return x.rut === r; })) return err('#e-agregar', MSG.EMPRESA_REPETIDA);
    err('#e-agregar'); ocupado(b, true);
    api('empresa_agregar', { sesion: sesion, rut: r, razon_social: n }).then(function (d) {
      ocupado(b, false);
      if (!d.ok) return err('#e-agregar', d.campo === 'empresa_rut' ? 'Revisa el RUT de la otra empresa.' : d.campo === 'empresa_razon_social' ? 'Revisa la razón social.' : txt(d.error));
      $('#ne-rut').value = ''; $('#ne-razon').value = ''; $('#d-agregar').open = false;
      irA(d.sesion);
    });
  }
  /* ONB-3 · cliente nuevo desde Onboarding: RUT y razón social de la empresa. Sin RUT no se pueden sellar claves (el sobre lo lleva). */
  function empresa() {
    var e = PRE.empresa, caso = e.modo === 'caso', sinRut = caso && !e.rut;
    $('#c-empresa').hidden = !caso; $('#c-bloqueo').hidden = !sinRut;
    $('#c-resto').classList.toggle('apagado', sinRut); $('#c-resto').setAttribute('aria-hidden', String(sinRut));
    if (!caso) return;
    if (!$('#e-rut').dataset.tocado) $('#e-rut').value = e.rut ? rutF(e.rut) : '';
    if (!$('#e-razon').dataset.tocado) $('#e-razon').value = e.razon_social || '';
    $('#e-rut').readOnly = !e.rut_editable;
    $('#a-rut').textContent = e.rut_editable ? 'Tal como aparece en el SII.' : 'Ya recibimos claves con este RUT. Si está mal, escríbenos en tu grupo de WhatsApp.';
    $('#t-empresa').textContent = e.rut && e.razon_social ? 'Estos son los datos con los que crearemos tu ficha.' : 'Parte por aquí: con el RUT de la empresa podemos recibir tus claves.';
  }
  function guardarEmpresa() {
    var e = PRE.empresa, r = rutNormal($('#e-rut').value), n = $('#e-razon').value.trim(), dat = {};
    if (e.rut_editable) { if (!r) return err('#e-empresa', 'Revisa el RUT de la empresa.'); if (r !== e.rut) dat.empresa_rut = r; }
    if (n.length < 2) return err('#e-empresa', 'Escribe la razón social.');
    if (n !== (e.razon_social || '')) dat.empresa_razon_social = n;
    err('#e-empresa'); if (!Object.keys(dat).length) return;
    var b = $('#btn-empresa'); ocupado(b, true);
    api('guardar', { sesion: sesion, items: [], datos: dat }).then(function (d) {
      ocupado(b, false);
      if (!d.ok) return err('#e-empresa', d.campo === 'empresa_rut' ? 'Revisa el RUT de la empresa.' : d.campo === 'empresa_razon_social' ? 'Revisa la razón social.' : txt(d.error));
      delete $('#e-rut').dataset.tocado; delete $('#e-razon').dataset.tocado; cargar();
    });
  }
  function sn(campo, v) {
    document.querySelectorAll('.ax-sn[data-campo="' + campo + '"] button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); });
  }
  function pintar() {
    var r = PRE.resumen, items = r.items || [];
    var sii = items.filter(function (x) { return x.acceso === 'sii_empresa' || x.acceso === 'sii_socio'; });
    var rem = items.filter(function (x) { return x.acceso === 'previred' || x.acceso === 'licencias'; });
    var caja = items.filter(function (x) { return x.acceso === 'caja'; });
    var conTrab = DATOS.tiene_trabajadores !== false, conCaja = DATOS.tiene_caja === true;
    sn('tiene_trabajadores', DATOS.tiene_trabajadores == null ? '' : DATOS.tiene_trabajadores); sn('tiene_caja', DATOS.tiene_caja == null ? '' : DATOS.tiene_caja);
    lista('#l-sii', sii); lista('#l-rem', conTrab ? rem : []); $('#q-caja').hidden = !conTrab; lista('#l-caja', conTrab && conCaja ? caja : []);
    var p = $('#progreso'); p.textContent = '';
    if (r.completo) { p.className = 'ax-progreso card listo'; p.appendChild(ic('i-check')); p.appendChild(el('span', '', '¡Listo! Ya tenemos todo lo necesario. Si algo cambia, puedes volver a este enlace mientras esté vigente.')); }
    else {
      // 18-12 (Luciano: «hay que indicarle cuáles son los datos que faltan»): se nombran los pendientes obligatorios.
      var fal = items.filter(function (x) { return x.estado === 'pendiente' || x.estado === 'caducada'; }).map(function (x) {
        return x.acceso === 'sii_socio' ? 'Clave SII de ' + (x.titular_nombre || 'un socio') : NOMBRES[x.acceso] || x.acceso;
      });
      if (r.empresa_completa === false) fal.unshift('RUT y razón social de la empresa');
      if (!DATOS.correo_notificaciones) fal.push('Correo para notificaciones');
      p.className = 'ax-progreso card'; p.appendChild(ic('i-list'));
      var sp = el('span', '', 'Te ' + (r.faltan === 1 ? 'falta 1 dato' : 'faltan ' + r.faltan + ' datos') + (fal.length ? ': ' : '.'));
      if (fal.length) sp.appendChild(el('b', '', fal.join(' · ') + '.'));
      var conT = items.some(function (x) { return (x.acceso === 'previred' || x.acceso === 'licencias') && (x.estado === 'pendiente' || x.estado === 'caducada'); });
      sp.appendChild(document.createTextNode(' Puedes completarlo por partes: lo que guardas queda guardado.' + (conT && DATOS.tiene_trabajadores == null ? ' Si la empresa no tiene trabajadores, responde «No» en esa pregunta y no te pediremos Previred ni Licencias.' : '') + ' Si prefieres darnos una clave por teléfono, usa «Prefiero por teléfono».'));
      p.appendChild(sp);
    }
  }
  function lista(sel, items) {
    var c = $(sel); c.textContent = '';
    items.forEach(function (x) { c.appendChild(tarjeta(x)); });
  }
  function tarjeta(x) {
    var t = el('div', 'ax-item'), cab = el('div', 'ax-item-cab'), est = ESTADOS[x.estado] || ESTADOS.pendiente;
    var nombre = x.acceso === 'sii_socio' ? 'Clave SII de ' + (x.titular_nombre || 'socio') + ' · ' + rutF(x.titular_rut) : NOMBRES[x.acceso];
    cab.appendChild(el('b', '', nombre)); cab.appendChild(el('span', 'ax-est ' + est[0], est[1])); t.appendChild(cab);
    var abierto = x.estado === 'pendiente' || x.estado === 'caducada';
    var form = el('div', 'ax-form'); form.hidden = !abierto;
    var conUsuario = x.acceso === 'previred' || x.acceso === 'licencias' || x.acceso === 'caja';
    var g = el('div', 'grid c2'), cajaSel = null, usr = null;
    if (x.acceso === 'caja') {
      var cc = el('div', 'campo'), lb = el('label', '', '¿Cuál caja?'); cajaSel = el('select'); var idc = 'cj-' + Math.random().toString(36).slice(2, 8);
      lb.htmlFor = idc; cajaSel.id = idc; cajaSel.appendChild(new Option('Elige una opción', ''));
      CAJAS.forEach(function (n) { cajaSel.appendChild(new Option(n, n)); }); if (DATOS.caja_nombre) cajaSel.value = DATOS.caja_nombre;
      cc.appendChild(lb); cc.appendChild(cajaSel); g.appendChild(cc);
    }
    if (conUsuario) {
      var cu = el('div', 'campo'), lu = el('label', '', x.acceso === 'caja' ? 'Usuario de la sucursal virtual' : 'Usuario (normalmente un RUT)');
      usr = el('input'); usr.type = 'text'; usr.maxLength = 64; usr.autocomplete = 'off'; var idu = 'u-' + Math.random().toString(36).slice(2, 8); lu.htmlFor = idu; usr.id = idu;
      if (x.acceso !== 'caja') usr.placeholder = rutF(x.titular_rut);
      cu.appendChild(lu); cu.appendChild(usr); g.appendChild(cu);
    }
    var ck = el('div', 'campo'), lk = el('label', '', 'Clave'), clave = el('input'); clave.type = 'password'; clave.maxLength = 64; clave.autocomplete = 'off';
    var idk = 'k-' + Math.random().toString(36).slice(2, 8); lk.htmlFor = idk; clave.id = idk; ck.appendChild(lk); ck.appendChild(clave); g.appendChild(ck);
    form.appendChild(g);
    var e = el('p', 'err'), bs = el('div', 'ax-btns');
    var bG = el('button', 'btn btn-prim', 'Guardar clave'); bG.type = 'button';
    var bT = el('button', 'btn btn-sec', 'Prefiero por teléfono'); bT.type = 'button';
    bs.appendChild(bG); bs.appendChild(bT);
    if (x.acceso !== 'sii_empresa') { var bN = el('button', 'btn btn-sec', 'No aplica'); bN.type = 'button'; bs.appendChild(bN); bN.addEventListener('click', function () { declarar(x, 'no_aplica', e); }); }
    form.appendChild(bs); form.appendChild(e); t.appendChild(form);
    if (!abierto) {
      var cambiar = el('button', 'link', x.estado === 'en_ficha' || x.estado === 'entregada' ? 'Cambiar esta clave' : 'Entregarla ahora'); cambiar.type = 'button';
      cambiar.addEventListener('click', function () { form.hidden = false; cambiar.hidden = true; clave.focus(); }); t.appendChild(cambiar);
    }
    bT.addEventListener('click', function () { declarar(x, 'por_telefono', e); });
    bG.addEventListener('click', function () {
      var k = clave.value, u = usr ? usr.value.trim() : null, det = cajaSel ? cajaSel.value : null;
      if (k.length < 4 || k.length > 64 || /[\u0000-\u001f\u007f]/.test(k)) { e.textContent = 'Escribe la clave (entre 4 y 64 caracteres).'; e.classList.add('on'); return; }
      if (usr && !u) { e.textContent = 'Escribe el usuario.'; e.classList.add('on'); return; }
      if (cajaSel && !det) { e.textContent = 'Elige la caja de compensación.'; e.classList.add('on'); return; }
      e.classList.remove('on'); ocupado(bG, true);
      window.RentaSobre.sellar(k, LLAVE, { contexto: 'onb', rut_empresa: PRE.empresa.rut, acceso: x.acceso, titular_rut: x.titular_rut })
        .then(function (s) {
          clave.value = ''; k = null;
          return api('clave', { sesion: sesion, acceso: x.acceso, titular_rut: x.titular_rut, usuario: u || null, detalle: det || null, sobre: s });
        }, function () { return { ok: false, error: 'CLAVE_NO_GUARDADA' }; })
        .then(function (d) {
          ocupado(bG, false);
          if (!d.ok) { e.textContent = txt(d.error); e.classList.add('on'); return; }
          if (det) DATOS.caja_nombre = det;
          return guardar(true);
        });
    });
    return t;
  }
  function declarar(x, dec, e) {
    api('guardar', { sesion: sesion, items: [{ acceso: x.acceso, titular_rut: x.titular_rut, declaracion: dec }], datos: {} }).then(function (d) {
      if (!d.ok) { e.textContent = txt(d.error); e.classList.add('on'); return; }
      PRE.resumen = d.resumen; pintar();
    });
  }
  function datosForm() {
    var v = function (s) { return $(s).value.trim(); };
    return { correo_notificaciones: v('#d-correo'), contacto_nombre: v('#d-cnombre'), contacto_telefono: v('#d-ctel'), contador_nombre: v('#d-anom'),
      contador_correo: v('#d-acor'), contador_telefono: v('#d-atel') };
  }
  function guardar(silencioso, extra) {
    var dat = datosForm(); Object.keys(extra || {}).forEach(function (k) { dat[k] = extra[k]; });
    if (DATOS.caja_nombre) dat.caja_nombre = DATOS.caja_nombre;
    if (dat.correo_notificaciones && !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(dat.correo_notificaciones)) { err('#e-form', 'Revisa el correo para notificaciones.'); return Promise.resolve(); }
    err('#e-form'); var b = $('#btn-guardar'); if (!silencioso) ocupado(b, true);
    return api('guardar', { sesion: sesion, items: [], datos: dat }).then(function (d) {
      if (!silencioso) ocupado(b, false);
      if (!d.ok) return err('#e-form', d.campo === 'correo_notificaciones' ? 'Revisa el correo para notificaciones.' : d.campo ? 'Revisa el dato: ' + d.campo.replace(/_/g, ' ') + '.' : txt(d.error));
      PRE.resumen = d.resumen; DATOS = d.resumen.datos || DATOS; pintar();
      if (!silencioso) { var p = $('#progreso'); p.classList.add('pulso'); setTimeout(function () { p.classList.remove('pulso'); }, 600); }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!token) { ver('#v-error'); return; }
    $('#btn-pedir').addEventListener('click', function () { pedir($('#btn-pedir')); });
    $('#btn-reenviar').addEventListener('click', function () { pedir($('#btn-reenviar')); });
    $('#btn-validar').addEventListener('click', validar);
    $('#cod').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') validar(); });
    $('#btn-salir').addEventListener('click', function () { salir(false); });
    $('#btn-guardar').addEventListener('click', function () { guardar(false); });
    $('#btn-empresa').addEventListener('click', guardarEmpresa);
    $('#btn-agregar-emp').addEventListener('click', agregarEmpresa);
    ['#e-rut', '#e-razon'].forEach(function (s) { $(s).addEventListener('input', function () { this.dataset.tocado = '1'; }); });
    $('#d-correo').addEventListener('input', function () { this.dataset.tocado = '1'; });
    document.querySelectorAll('.ax-sn button').forEach(function (b) {
      b.addEventListener('click', function () {
        var campo = b.parentNode.dataset.campo, extra = {}; extra[campo] = b.dataset.v === 'true';
        if (campo === 'tiene_trabajadores' && !extra[campo]) extra.tiene_caja = false;
        DATOS[campo] = extra[campo]; guardar(true, extra);
      });
    });
    $('#btn-socio').addEventListener('click', function () {
      var r = rutNormal($('#ns-rut').value), n = $('#ns-nombre').value.trim();
      if (!r || n.length < 3) return err('#e-form', 'Escribe el nombre y un RUT válido del socio.');
      var socios = (PRE.resumen.items || []).filter(function (x) { return x.acceso === 'sii_socio'; }).map(function (x) { return x.titular_rut; });
      if (socios.indexOf(r) > -1 || r === PRE.empresa.rut) return err('#e-form', 'Ese socio ya está en la lista.');
      var prev = (DATOS.socios_agregados || []).slice(); prev.push({ rut: r, nombre: n });
      guardar(true, { socios_agregados: prev }).then(function () { $('#ns-rut').value = ''; $('#ns-nombre').value = ''; });
    });
  });
})();
