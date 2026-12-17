import { describe, expect, it } from 'vitest';
import {
  barras,
  BAJA,
  claveEnviadoFamilia,
  contactable,
  contactables,
  fechaCorta,
  filasCSVAceite,
  filasCSVCumple,
  filasCSVFamilia,
  hastaVoucher,
  llevaRegalo,
  mensajeAceite,
  mensajeCumple,
  mensajeFamilia,
  migracionFaltante,
  nombreCorto,
  ofertaReciente,
  porcentaje,
  puedeMail,
  puedeWA,
  regaloCumple,
  tipoConEmoji,
  urlMailto,
  urlWhatsApp
} from './campanas.js';

const F = (o = {}) => ({
  user_id: 'u',
  nombre: 'María José',
  apellido: 'Paz',
  telefono: '3511234567',
  email: 'm@x.com',
  acepta_whatsapp: true,
  acepta_email: true,
  numero: 'LC-000001',
  ...o
});

describe('contacto', () => {
  it('WhatsApp exige permiso y teléfono; correo, permiso y dirección', () => {
    expect(puedeWA(F())).toBe(true);
    expect(puedeWA(F({ acepta_whatsapp: false }))).toBe(false);
    expect(puedeWA(F({ telefono: null }))).toBe(false);
    expect(puedeMail(F())).toBe(true);
    expect(puedeMail(F({ acepta_email: false }))).toBe(false);
    expect(puedeMail(F({ email: '' }))).toBe(false);
  });
  it('contactable: cualquiera de los dos', () => {
    expect(contactable(F({ acepta_whatsapp: false, acepta_email: false }))).toBe(false);
    expect(contactable(F({ acepta_whatsapp: false }))).toBe(true);
    expect(contactables([F(), F({ acepta_whatsapp: false, acepta_email: false })])).toHaveLength(1);
  });
});

describe('textos auxiliares', () => {
  it('nombre corto', () => {
    expect(nombreCorto('María José')).toBe('María');
    expect(nombreCorto('  ')).toBe('');
    expect(nombreCorto(null)).toBe('');
  });
  it('fecha corta', () => expect(fechaCorta('2026-08-02')).toBe('2 de agosto'));
  it('tipo con emoji; desconocido se deja', () => {
    expect(tipoConEmoji('moto')).toBe('🏍️ Moto');
    expect(tipoConEmoji('x')).toBe('x');
  });
  it('porcentaje: sin clientes da 0', () => {
    expect(porcentaje(1, 3)).toBe(33);
    expect(porcentaje(5, 0)).toBe(0);
  });
  it('vigencia del voucher: el último día es el anterior al vencimiento', () =>
    expect(hastaVoucher({ vence_at: '2026-09-11T03:00:00Z' })).toBe('10/09/2026'));
});

describe('urls', () => {
  it('WhatsApp con +549 y texto codificado', () =>
    expect(urlWhatsApp('3511234567', 'Hola ñ\n¡')).toBe(
      'https://wa.me/5493511234567?text=Hola%20%C3%B1%0A%C2%A1'
    ));
  it('mailto codifica asunto y cuerpo', () =>
    expect(urlMailto('a@x.com', '¡Feliz!', 'x y')).toBe(
      'mailto:a%40x.com?subject=%C2%A1Feliz!&body=x%20y'
    ));
});

describe('barras', () => {
  it('ordena de mayor a menor con ancho en %', () => {
    const b = barras({ auto: 3, moto: 1 }, { auto: 'Auto' });
    expect(b.map(x => [x.nombre, x.n, x.ancho])).toEqual([
      ['Auto', 3, 75],
      ['moto', 1, 25]
    ]);
  });
  it('sin datos devuelve lista vacía', () => {
    expect(barras({})).toEqual([]);
    expect(barras({ a: 0 })).toEqual([]);
    expect(barras(null)).toEqual([]);
  });
});

describe('cumpleaños', () => {
  it('estado del regalo', () => {
    expect(regaloCumple(F({ numero: null }), true).tipo).toBe('no_socio');
    expect(regaloCumple(F({ voucher_codigo: 'ABC', voucher_estado: 'usado' }), true)).toEqual({
      tipo: 'voucher',
      estado: 'usado',
      codigo: 'ABC'
    });
    expect(regaloCumple(F({ apto_regalo: false }), true).tipo).toBe('reciente');
    expect(regaloCumple(F({ apto_regalo: true }), true).texto).toBe(
      'Se genera al enviar el saludo'
    );
    expect(regaloCumple(F({ apto_regalo: true }), false).texto).toBe('Se genera en su mes');
  });
  it('lleva regalo solo si es socio y apto', () => {
    expect(llevaRegalo(F({ apto_regalo: true }))).toBe(true);
    expect(llevaRegalo(F({ apto_regalo: false }))).toBe(false);
    expect(llevaRegalo(F({ numero: null, apto_regalo: true }))).toBe(false);
  });
  it('saludo sin regalo a un no socio invita al club', () => {
    const m = mensajeCumple(F({ numero: null }), null);
    expect(m.asunto).toBe('¡Feliz cumpleaños de parte de La Cecilia!');
    expect(m.texto).toContain('¡Feliz cumpleaños, María! 🎉');
    expect(m.texto).toContain('Súmate gratis a La Cecilia Club');
    expect(m.texto.endsWith(BAJA)).toBe(true);
  });
  it('saludo sin regalo a un socio no repite la invitación', () =>
    expect(mensajeCumple(F(), null).texto).not.toContain('Súmate'));
  it('saludo con voucher incluye porcentaje, código y vigencia', () => {
    const m = mensajeCumple(F(), {
      porcentaje: 15,
      codigo: 'CUMPLE-1',
      vence_at: '2026-09-11T03:00:00Z'
    });
    expect(m.asunto).toBe('¡Feliz cumpleaños! Te regalamos un 15%');
    expect(m.texto).toContain('15% de descuento de regalo');
    expect(m.texto).toContain('Muestra este código al pagar: CUMPLE-1');
    expect(m.texto).toContain('Válido hasta el 10/09/2026');
  });
  it('sin nombre no deja una coma suelta', () =>
    expect(
      mensajeCumple(F({ nombre: '', numero: null }), null).texto.startsWith('¡Feliz cumpleaños! 🎉')
    ).toBe(true));
  it('CSV: solo contactables, teléfono con +549', () => {
    const f = filasCSVCumple([
      F({ dia: 5, cumple: 36, voucher_codigo: 'V1', voucher_estado: 'vigente' }),
      F({ acepta_whatsapp: false, acepta_email: false })
    ]);
    expect(f).toEqual([
      [5, 'María José', 'LC-000001', 36, '+5493511234567', 'Sí', 'm@x.com', 'Sí', 'V1', 'vigente']
    ]);
  });
});

describe('familiares', () => {
  const fam = F({
    familiar: 'Sofi',
    faltan: 3,
    proximo: '2026-08-02',
    cumple: 7,
    parentesco: 'hijo',
    familiar_id: 9
  });
  it('hoy, mañana y fecha', () => {
    expect(mensajeFamilia({ ...fam, faltan: 0 }).texto).toContain(
      'Hoy el cumpleaños de Sofi (¡7 años!). Desde'
    );
    expect(mensajeFamilia({ ...fam, faltan: 1 }).texto).toContain(
      'Se acerca el cumpleaños de Sofi (¡7 años!): mañana.'
    );
    expect(mensajeFamilia(fam).texto).toContain(': el 2 de agosto.');
  });
  it('sin edad no la menciona; con oferta la agrega', () => {
    expect(mensajeFamilia({ ...fam, cumple: null }).texto).not.toContain('años!');
    expect(mensajeFamilia(fam, '10% en hielo').texto).toContain('🎁 10% en hielo');
    expect(mensajeFamilia(fam).texto).not.toContain('🎁');
  });
  it('asunto', () =>
    expect(mensajeFamilia(fam).asunto).toBe('¡Se viene el cumpleaños de Sofi! 🎂'));
  it('clave de "enviado" por familiar y año', () =>
    expect(claveEnviadoFamilia(fam, '2026')).toBe('lc_fam_env_9_2026'));
  it('CSV', () =>
    expect(filasCSVFamilia([fam])[0]).toEqual([
      '2 de agosto',
      3,
      'Sofi',
      'Hijo/a',
      7,
      'María José Paz',
      'LC-000001',
      '+5493511234567',
      'Sí',
      'm@x.com',
      'Sí'
    ]));
});

describe('aceite', () => {
  const v = F({
    marca: 'Toyota',
    modelo: 'Etios',
    anio: 2019,
    tipo: 'auto',
    combustible: 'nafta',
    km: 85000,
    ultimo_aceite: '2025-08-01',
    proximo: '2026-02-01'
  });
  it('con dato del último cambio, y con voucher', () => {
    const m = mensajeAceite(v, {
      porcentaje: 10,
      codigo: 'ACE-1',
      vence_at: '2026-09-11T03:00:00Z'
    });
    expect(m.asunto).toBe('10% de descuento en el cambio de aceite de tu Toyota Etios');
    expect(m.texto).toContain(
      'según nuestros registros, a tu Toyota Etios le toca el cambio de aceite'
    );
    expect(m.texto).toContain('por única vez');
  });
  it('sin dato pregunta cuándo fue; no socio invita al club', () => {
    const m = mensajeAceite({ ...v, ultimo_aceite: null, numero: null }, null);
    expect(m.texto).toContain('¿cuándo le hiciste el último cambio de aceite a tu Toyota Etios?');
    expect(m.texto).toContain('Si te sumas gratis a La Cecilia Club');
    expect(m.asunto).toBe('¿Le toca el cambio de aceite a tu Toyota Etios?');
  });
  it('oferta reciente: menos de 60 días', () => {
    const ahora = Date.parse('2026-06-01T12:00:00Z');
    expect(ofertaReciente({ ultima_oferta: '2026-05-01T00:00:00Z' }, ahora)).toBe(true);
    expect(ofertaReciente({ ultima_oferta: '2026-03-01T00:00:00Z' }, ahora)).toBe(false);
    expect(ofertaReciente({}, ahora)).toBe(false);
  });
  it('CSV: tipo sin emoji, mes del último cambio y del próximo', () =>
    expect(filasCSVAceite([v])[0]).toEqual([
      'María José',
      'LC-000001',
      '+5493511234567',
      'Sí',
      'm@x.com',
      'Sí',
      'Auto',
      'Toyota Etios 2019',
      'Nafta',
      85000,
      '2025-08',
      '2026-02'
    ]));
  it('CSV: km o fechas vacías quedan en blanco', () => {
    const f = filasCSVAceite([{ ...v, km: null, ultimo_aceite: null, proximo: null }])[0];
    expect(f.slice(9)).toEqual(['', '', '']);
  });
});

describe('migración faltante', () => {
  it('familia (10) y campañas (06)', () => {
    expect(
      migracionFaltante({ message: 'function campana_cumple_familia does not exist' }, 'familia')
    ).toBe('familia');
    expect(
      migracionFaltante({ message: 'function campana_resumen does not exist' }, 'resumen')
    ).toBe('campanas');
    expect(
      migracionFaltante({ message: 'function campana_cumple_familia does not exist' }, 'cumple')
    ).toBe('campanas');
    expect(migracionFaltante({ message: 'permission denied' }, 'familia')).toBeNull();
  });
});
