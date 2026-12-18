/* ═══════════════════════════════════════════════════════════════════════
   Preparemos tu Renta 2027 · configuración del sitio público
   Único archivo que se edita para operar el sitio (sin build).
   Aquí NO hay secretos: todo lo de este archivo es público por diseño.
   ═══════════════════════════════════════════════════════════════════════ */
window.RENTA_CONFIG = Object.freeze({
  /* API pública (Edge Function renta-publica). Debe calzar EXACTO con connect-src de la CSP en index.html. */
  API_URL: 'https://ulxoxqbuxiuylaolaqxj.supabase.co/functions/v1/renta-publica',

  /* VIDEO (MP4 propio, sin YouTube): el Editor deja assets/renta_video.mp4 y assets/renta_poster.jpg.
     Ya está en el sitio (true). Si se quita el MP4, poner false: así se muestra el póster con "Video disponible pronto". */
  VIDEO_DISPONIBLE: true,
  VIDEO_MP4: 'assets/renta_video.mp4',

  /* Interruptor manual de la campaña. false = el sitio muestra "Todavía no abrimos el formulario" sin llamar a la API.
     (Además, si la API responde NO_DISPONIBLE, el sitio muestra el mismo mensaje.) */
  FORMULARIO_ABIERTO: true,   /* AT2027 abierto: el servidor (prep_renta_config.abierto y el plan) decide quién entra. */

  /* Fecha sugerida que se muestra en el hero (tanda 1: 15 de noviembre; tanda Cumplimiento: 22 de noviembre). */
  FECHA_LIMITE: '15 de noviembre',

  /* Versión del aviso de privacidad que se acepta (debe ser la misma que exige el servidor). */
  AVISO_PRIVACIDAD: 'renta-2027-v2',

  /* LLAVE PÚBLICA de recepción de las claves SII (no es secreta). El navegador sella cada clave con ella (assets/js/sobre.js) y ni la Edge ni la
     base pueden abrirla: la llave PRIVADA vive solo en el llavero del Mac del Master. La genera Luciano con `node llave.mjs generar` y se pega aquí
     ({ kid: '…16 hex…', spki_b64: '…' }); debe ser la MISMA registrada en la base. null = el formulario NO envía claves (fail-closed). */
  RECEPCION_LLAVE: { kid: 'b72597095b0879b0', spki_b64: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEvn5JtYtEcvkhY/LDrOrAzU90582ZtHr/8+Jubmk/0eGgswHZxPvSOvZuVHQDl5pLYZDXiGIpN8i/FRomW2Kfdg==' },

  /* ONB-AUTO (11-12-2026) · LLAVE PÚBLICA del SERVIDOR solo para el enlace «Tus accesos» (no es secreta). Con ella las claves pasan solas a la ficha:
     la privada vive como secreto de la Edge. La página usa la que el servidor anuncie en la precarga (esta o la del Mac); si no calza ninguna, no envía. */
  RECEPCION_LLAVE_ONB: { kid: '928ed3efe1ad049b', spki_b64: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAElXKDvXZkfiy2hTwSUyodmimL2UgZFh1/jt8jo7BDgRF0vfwbzbJiU0AGptcTld9SOjZOZDMh73EM7G2fVNe/AA==' },   // 18-12: la registrada el 14-12 (onb_accesos_llaves activa = secreto ONB_ACCESOS_LLAVE)

  /* Autoguardado del borrador en el servidor (segundos). Nunca se guarda nada en el navegador. */
  AUTOGUARDADO_SEG: 60,

  /* La Edge NO exige apikey (verify_jwt = false). Si algún día la exigiera, poner true:
     se enviaría la clave "anon" del proyecto, que es PÚBLICA (rol anon, la misma que ya publica Gestoor en supabase.js).
     No da acceso a tablas desde este sitio: la CSP solo permite conectarse a la Edge. NUNCA poner aquí service_role. */
  ENVIAR_APIKEY: false,
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVseG94cWJ1eGl1eWxhb2xhcXhqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQxNDMwNDcsImV4cCI6MjA5OTcxOTA0N30.bN_KeSJFEBKSBzwTixRQs92y6aEhBo-SJs4fGxZgAbA'
});
