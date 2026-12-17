// =====================================================================
//  Edge Function: enviar-reclamo
//  Genera un PDF con un mensaje del libro de quejas y lo envía por correo
//  (servicio Resend) a la casilla institucional.
//
//  Se llama desde el sitio con: { numero: "LC-2026-000001" }
//  Desde el panel (personal):   { numero: "...", reenviar: true }   → vuelve a enviar el correo
//                               { numero: "...", descargar: true }  → devuelve el PDF (no envía)
//
//  Secrets necesarios (Supabase → Edge Functions → Secrets):
//    RESEND_API_KEY   clave de la API de Resend (re_...)
//    MAIL_DESTINO     correo institucional que recibe los PDF
//    MAIL_REMITENTE   (opcional) remitente. Por defecto: onboarding@resend.dev
//
//  IMPORTANTE: desactivar "Verify JWT" / "Enforce JWT verification" en los
//  ajustes de la función (el sitio la llama con la publishable key).
//  La función valida por su cuenta qué puede hacer cada llamada.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const responder = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });

// Clave con permisos de servidor (nunca sale de Supabase).
function claveServidor(): string {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (k?.default) return k.default;
  } catch {
    /* formato inesperado: se usa la clave anterior */
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

type Reclamo = {
  id: number;
  numero: string;
  nombre: string;
  apellido: string;
  telefono: string | null;
  email: string | null;
  tipo: string;
  sector: string;
  detalle: string;
  estado: string;
  created_at: string;
};

const fechaAR = (d: string) =>
  new Date(d)
    .toLocaleString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    })
    .replace(',', ' a las') + ' hs';

/* ---------------------------------------------------------------------
   PDF
--------------------------------------------------------------------- */
const VERDE = rgb(0.024, 0.373, 0.275); // #065f46
const GRIS = rgb(0.38, 0.42, 0.4);
const LINEA = rgb(0.85, 0.88, 0.86);
const COLOR_TIPO: Record<string, ReturnType<typeof rgb>> = {
  Queja: rgb(0.73, 0.11, 0.11),
  Sugerencia: rgb(0.71, 0.45, 0.04),
  Felicitación: rgb(0.02, 0.47, 0.34)
};

async function generarPdf(r: Reclamo): Promise<string> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Libro de quejas ${r.numero}`);
  pdf.setAuthor('La Cecilia Combustibles');
  pdf.setSubject(`${r.tipo} - ${r.sector}`);
  pdf.setCreationDate(new Date());

  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const fb = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Las fuentes estándar no tienen emojis ni algunos símbolos: se reemplazan.
  const limpiar = (s: unknown) =>
    [
      ...String(s ?? '')
        .replace(/\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, '')
        .replace(/[\r\t]/g, ' ')
    ]
      .map(ch => {
        try {
          f.encodeText(ch);
          return ch;
        } catch {
          return '?';
        }
      })
      .join('');

  const W = 595.28,
    H = 841.89,
    M = 50,
    ANCHO = W - 2 * M;
  const paginas: PDFPage[] = [];
  let page!: PDFPage,
    y = 0;

  const nuevaPagina = (primera: boolean) => {
    page = pdf.addPage([W, H]);
    paginas.push(page);
    if (primera) {
      page.drawRectangle({ x: 0, y: H - 100, width: W, height: 100, color: VERDE });
      page.drawText('La Cecilia Combustibles', {
        x: M,
        y: H - 50,
        size: 20,
        font: fb,
        color: rgb(1, 1, 1)
      });
      page.drawText('Libro de quejas y sugerencias', {
        x: M,
        y: H - 72,
        size: 12,
        font: f,
        color: rgb(0.82, 0.95, 0.89)
      });
      const n = limpiar(r.numero);
      page.drawText('N° de seguimiento', {
        x: W - M - f.widthOfTextAtSize('N° de seguimiento', 9),
        y: H - 46,
        size: 9,
        font: f,
        color: rgb(0.82, 0.95, 0.89)
      });
      page.drawText(n, {
        x: W - M - fb.widthOfTextAtSize(n, 14),
        y: H - 64,
        size: 14,
        font: fb,
        color: rgb(1, 1, 1)
      });
      y = H - 130;
    } else {
      page.drawText(`La Cecilia Combustibles · ${limpiar(r.numero)} (continuación)`, {
        x: M,
        y: H - 40,
        size: 9,
        font: f,
        color: GRIS
      });
      y = H - 70;
    }
  };
  const espacio = (alto: number) => {
    if (y - alto < 70) nuevaPagina(false);
  };

  // Corta un texto en líneas que entran en el ancho indicado.
  const envolver = (texto: string, font: PDFFont, size: number, ancho: number) => {
    const lineas: string[] = [];
    for (const parrafo of limpiar(texto).split('\n')) {
      let linea = '';
      for (let palabra of parrafo.split(/ +/)) {
        while (font.widthOfTextAtSize(palabra, size) > ancho) {
          // palabra larguísima
          let i = palabra.length;
          while (i > 1 && font.widthOfTextAtSize(palabra.slice(0, i), size) > ancho) i--;
          if (linea) {
            lineas.push(linea);
            linea = '';
          }
          lineas.push(palabra.slice(0, i));
          palabra = palabra.slice(i);
        }
        const prueba = linea ? linea + ' ' + palabra : palabra;
        if (font.widthOfTextAtSize(prueba, size) > ancho) {
          lineas.push(linea);
          linea = palabra;
        } else linea = prueba;
      }
      lineas.push(linea);
    }
    return lineas;
  };

  const titulo = (t: string) => {
    espacio(40);
    page.drawText(t, { x: M, y, size: 12, font: fb, color: VERDE });
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINEA });
    y -= 20;
  };
  const fila = (etiqueta: string, valor: string | null) => {
    const lineas = envolver(valor || '—', f, 11, ANCHO - 150);
    espacio(16 * lineas.length + 4);
    page.drawText(etiqueta, { x: M, y, size: 10, font: fb, color: GRIS });
    lineas.forEach((l, i) => page.drawText(l, { x: M + 150, y: y - i * 16, size: 11, font: f }));
    y -= 16 * lineas.length + 6;
  };

  nuevaPagina(true);

  // Etiqueta de tipo + fecha
  const tipo = limpiar(r.tipo).toUpperCase();
  const anchoTipo = fb.widthOfTextAtSize(tipo, 10) + 20;
  page.drawRectangle({
    x: M,
    y: y - 6,
    width: anchoTipo,
    height: 22,
    color: COLOR_TIPO[r.tipo] ?? VERDE
  });
  page.drawText(tipo, { x: M + 10, y: y + 1, size: 10, font: fb, color: rgb(1, 1, 1) });
  page.drawText(`Recibido el ${fechaAR(r.created_at)}`, {
    x: M + anchoTipo + 12,
    y: y + 1,
    size: 10,
    font: f,
    color: GRIS
  });
  y -= 44;

  titulo('Datos de contacto');
  fila('Nombre', r.nombre);
  fila('Apellido', r.apellido);
  fila('Teléfono', r.telefono);
  fila('Correo electrónico', r.email);
  y -= 10;

  titulo('Detalle del registro');
  fila('Tipo', r.tipo);
  fila('Sector', r.sector);
  fila('Estado', r.estado);
  y -= 10;

  titulo('Mensaje');
  for (const l of envolver(r.detalle, f, 11, ANCHO)) {
    espacio(17);
    page.drawText(l, { x: M, y, size: 11, font: f });
    y -= 17;
  }

  // Pie de página en todas las hojas
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 50 }, end: { x: W - M, y: 50 }, thickness: 0.5, color: LINEA });
    p.drawText('Documento generado automáticamente por el sitio web de La Cecilia Combustibles.', {
      x: M,
      y: 35,
      size: 8,
      font: f,
      color: GRIS
    });
    const pag = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(pag, {
      x: W - M - f.widthOfTextAtSize(pag, 8),
      y: 35,
      size: 8,
      font: f,
      color: GRIS
    });
  });

  return await pdf.saveAsBase64();
}

/* ---------------------------------------------------------------------
   Correo
--------------------------------------------------------------------- */
const escHtml = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  );

function cuerpoHtml(r: Reclamo) {
  const filaH = (k: string, v: string | null) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#5f6b66"><b>${k}</b></td><td style="padding:6px 0">${escHtml(v || '—')}</td></tr>`;
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937;max-width:560px">
    <div style="background:#065f46;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0">
      <b style="font-size:18px">Nuevo mensaje en el libro de quejas</b><br>N° ${escHtml(r.numero)}</div>
    <div style="border:1px solid #d9e0dc;border-top:0;padding:16px 20px;border-radius:0 0 8px 8px">
      <table style="border-collapse:collapse">
        ${filaH('Tipo', r.tipo)}${filaH('Sector', r.sector)}${filaH('Fecha', fechaAR(r.created_at))}
        ${filaH('Nombre', `${r.nombre} ${r.apellido}`)}${filaH('Teléfono', r.telefono)}${filaH('Correo', r.email)}
      </table>
      <p style="white-space:pre-wrap;background:#f3f6f4;padding:12px;border-radius:6px">${escHtml(r.detalle)}</p>
      <p style="color:#5f6b66;font-size:12px">El detalle completo va adjunto en PDF.${r.email ? ' Puedes responder este correo para contestarle al cliente.' : ''}</p>
    </div></div>`;
}

/* ---------------------------------------------------------------------
   Servidor
--------------------------------------------------------------------- */
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  let body: { numero?: unknown; reenviar?: unknown; descargar?: unknown };
  try {
    body = await req.json();
  } catch {
    return responder({ error: 'Solicitud inválida' }, 400);
  }
  const numero = String(body?.numero ?? '').trim();
  const reenviar = body?.reenviar === true;
  const descargar = body?.descargar === true;
  if (!/^LC-\d{4}-\d{6}$/.test(numero))
    return responder({ error: 'Número de seguimiento inválido' }, 400);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, claveServidor(), {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // Reenviar y descargar solo puede hacerlo el personal (encargado o super admin).
  if (reenviar || descargar) {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = token ? await db.auth.getUser(token) : { data: null };
    const uid = u?.user?.id;
    const { data: perfil } = uid
      ? await db.from('profiles').select('rol').eq('id', uid).maybeSingle()
      : { data: null };
    if (!perfil || !['encargado', 'superadmin'].includes(perfil.rol)) {
      return responder({ error: 'No autorizado' }, 403);
    }
  }

  // Descargar: devuelve el mismo PDF que se envía por correo (no envía nada).
  if (descargar) {
    const { data: rd, error: ed } = await db
      .from('reclamos')
      .select('*')
      .eq('numero', numero)
      .maybeSingle<Reclamo>();
    if (ed) {
      console.error(ed);
      return responder({ error: 'Error al leer el mensaje' }, 500);
    }
    if (!rd) return responder({ error: 'El mensaje no existe' }, 404);
    try {
      return responder({ ok: true, nombre: `${rd.numero}.pdf`, pdf: await generarPdf(rd) });
    } catch (e) {
      console.error('Error al generar el PDF', numero, e);
      return responder({ error: 'No se pudo generar el PDF' }, 500);
    }
  }

  const RESEND = Deno.env.get('RESEND_API_KEY');
  const DESTINO = Deno.env.get('MAIL_DESTINO');
  const REMITENTE =
    Deno.env.get('MAIL_REMITENTE') || 'La Cecilia Combustibles <onboarding@resend.dev>';
  if (!RESEND || !DESTINO) {
    console.error('Faltan los secrets RESEND_API_KEY o MAIL_DESTINO');
    return responder({ error: 'El envío por correo no está configurado' }, 500);
  }

  // "Reserva" el mensaje para que dos llamadas simultáneas no envíen dos correos.
  // Desde el sitio solo se envían mensajes nuevos (última hora) y no enviados.
  const ahora = new Date();
  let q = db
    .from('reclamos')
    .update({ pdf_intento_at: ahora.toISOString() })
    .eq('numero', numero)
    .or(
      `pdf_intento_at.is.null,pdf_intento_at.lt.${new Date(ahora.getTime() - 120_000).toISOString()}`
    );
  if (!reenviar) {
    q = q
      .eq('pdf_enviado', false)
      .gte('created_at', new Date(ahora.getTime() - 3_600_000).toISOString());
  }
  const { data: r, error } = await q.select('*').maybeSingle<Reclamo>();
  if (error) {
    console.error(error);
    return responder({ error: 'Error al leer el mensaje' }, 500);
  }
  if (!r)
    return responder(
      { ok: false, error: 'El mensaje no existe, ya fue enviado o se está enviando' },
      409
    );

  try {
    const pdfBase64 = await generarPdf(r);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: REMITENTE,
        to: DESTINO.split(',')
          .map(s => s.trim())
          .filter(Boolean),
        ...(r.email ? { reply_to: r.email } : {}),
        subject: `[${r.tipo}] ${r.numero} · ${r.nombre} ${r.apellido}`.trim(),
        html: cuerpoHtml(r),
        attachments: [{ filename: `${r.numero}.pdf`, content: pdfBase64 }]
      })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out?.message || `Resend respondió ${res.status}`);

    await db
      .from('reclamos')
      .update({ pdf_enviado: true, pdf_enviado_at: new Date().toISOString(), pdf_error: null })
      .eq('id', r.id);
    return responder({ ok: true, enviado: true, id_correo: out?.id ?? null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('Envío fallido', r.numero, msg);
    await db
      .from('reclamos')
      .update({ pdf_error: msg.slice(0, 300), pdf_intento_at: null })
      .eq('id', r.id);
    return responder({ ok: false, error: 'No se pudo enviar el correo' }, 502);
  }
});
