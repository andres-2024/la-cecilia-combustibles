// Utilidades puras compartidas por todo el sitio (se pueden probar sin navegador).

export const money = n => '$' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Texto que se envía a la estación por WhatsApp al consultar por un producto. */
export const mensajeConsulta = (nombre, precio, enlace) =>
  `Hola, quisiera consultar por: ${nombre} (${money(precio)}). Lo vi acá: ${enlace}`;
export const nf = n => Number(n || 0).toLocaleString('es-AR');
export const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-');
export const fecha = d => new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
export const digitos = v => String(v).replace(/\D/g, '');
export const telOk = v => /^\+?[0-9()\s.-]+$/.test(v) && digitos(v).length >= 8 && digitos(v).length <= 15;

export const ROLES = { cliente: 'Cliente', vendedor: 'Vendedor/a', encargado: 'Encargado/a', superadmin: 'Super admin' };
export const SECC = { mercado: 'Mini-Mercado', playa: 'Playa de combustibles' };

// Normaliza un celular argentino a 10 dígitos (código de área + número), quitando +54 9, el 0 y el 15.
export function normalizarCel(txt) {
  let d = String(txt || '').replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('54')) {           // +54 (y el 9 de celular)
    d = d.slice(2);
    if (d.startsWith('9') && d.length > 10) d = d.slice(1);
  }
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12) for (const i of [2, 3, 4]) if (d.slice(i, i + 2) === '15') { d = d.slice(0, i) + d.slice(i + 2); break; }
  return d;
}
export const verCel = t => (!t ? '' : t.startsWith('11') ? `11 ${t.slice(2, 6)}-${t.slice(6)}` : `${t.slice(0, 3)} ${t.slice(3, 6)}-${t.slice(6)}`);
export const celOk = v => normalizarCel(v).length === 10;

/** "Más información" de un producto: los renglones que empiezan con "-", "•" o "*" son viñetas;
 *  el resto, párrafos. Devuelve bloques de datos (React los dibuja como texto, sin HTML). */
export function parsearTexto(t) {
  const bloques = [];
  let lista = [];
  const cerrar = () => { if (lista.length) bloques.push({ tipo: 'ul', items: lista }); lista = []; };
  String(t || '').split(/\r?\n/).forEach(r => {
    const l = r.trim();
    const m = l.match(/^[-•*]\s*(.+)$/);
    if (m) lista.push(m[1]);
    else { cerrar(); if (l) bloques.push({ tipo: 'p', texto: l }); }
  });
  cerrar();
  return bloques;
}

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
