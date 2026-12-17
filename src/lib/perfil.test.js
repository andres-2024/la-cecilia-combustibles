import { describe, it, expect } from 'vitest';
import {
  conY,
  primerNombre,
  sugerirNombre,
  estadoAceite,
  pasosPerfil,
  pctPerfil,
  faltantes,
  premioPendiente,
  proximoCumple,
  validarNacimiento,
  validarCumpleFamiliar,
  validarUltimoAceite,
  formatoKm,
  mayuscula
} from './perfil.js';

const HOY = '2026-12-07';

describe('textos', () => {
  it.each([
    [[], ''],
    [['a'], 'a'],
    [['a', 'b'], 'a y b'],
    [['a', 'b', 'c'], 'a, b y c']
  ])('conY(%j) = "%s"', (l, e) => expect(conY(l)).toBe(e));
  it('mayuscula', () => expect(mayuscula('enero')).toBe('Enero'));
  it('primerNombre', () => {
    expect(primerNombre({ nombre: ' Ana María Pérez ' })).toBe('Ana');
    expect(primerNombre(null)).toBe('');
    expect(primerNombre({})).toBe('');
  });
  it('formatoKm separa miles y descarta lo que no son números', () => {
    expect(formatoKm('85000')).toBe('85.000');
    expect(formatoKm('8a5.0x00')).toBe('85.000');
    expect(formatoKm('')).toBe('');
    expect(formatoKm('abc')).toBe('');
  });
});

describe('sugerirNombre (cuentas viejas con nombre y apellido juntos)', () => {
  it('separa el primer nombre del resto', () => {
    expect(sugerirNombre({ nombre: 'Ana Pérez Gómez' })).toEqual({
      nombre: 'Ana',
      apellido: 'Pérez Gómez',
      separado: true
    });
  });
  it('si ya hay apellido no toca nada', () => {
    expect(sugerirNombre({ nombre: 'Ana María', apellido: 'Pérez' })).toEqual({
      nombre: 'Ana María',
      apellido: 'Pérez',
      separado: false
    });
  });
  it('un solo nombre queda igual', () => {
    expect(sugerirNombre({ nombre: 'Ana' })).toEqual({
      nombre: 'Ana',
      apellido: '',
      separado: false
    });
  });
  it('tolera perfil vacío', () =>
    expect(sugerirNombre(null)).toEqual({ nombre: '', apellido: '', separado: false }));
});

describe('estadoAceite', () => {
  it('eléctrico: no aplica', () =>
    expect(estadoAceite({ combustible: 'electrico' }, HOY)).toBeNull());
  it('sin fecha: invita a cargarla', () =>
    expect(estadoAceite({ combustible: 'nafta' }, HOY).cls).toBe('sin'));
  it('hace 6 meses justos: ya toca', () =>
    expect(estadoAceite({ ultimo_aceite: '2026-06-01' }, HOY).cls).toBe('toca'));
  it('hace 5 meses: todavía no, y dice cuándo', () => {
    const e = estadoAceite({ ultimo_aceite: '2026-07-01' }, HOY);
    expect(e.cls).toBe('ok');
    expect(e.txt).toBe('Próximo cambio de aceite: enero de 2027');
  });
  it('cruza el fin de año', () =>
    expect(estadoAceite({ ultimo_aceite: '2026-10-01' }, HOY).txt).toBe(
      'Próximo cambio de aceite: abril de 2027'
    ));
  it('respeta el intervalo configurado', () => {
    expect(estadoAceite({ ultimo_aceite: '2026-09-01' }, HOY, 3).cls).toBe('toca');
    expect(estadoAceite({ ultimo_aceite: '2026-09-01' }, HOY, 12).cls).toBe('ok');
  });
});

describe('pasos del perfil', () => {
  const base = {
    perfil: { apellido: 'Pérez' },
    datos: {},
    vehiculos: [],
    familia: [],
    sinFamilia: false
  };
  it('cuenta nueva: 6 pasos y ninguno completo salvo el apellido', () => {
    const p = pasosPerfil(base);
    expect(p.map(x => x[0])).toEqual(['apellido', 'tel', 'cumple', 'veh', 'benef', 'familia']);
    expect(pctPerfil(p)).toBe(17);
    expect(faltantes(p).map(x => x[0])).toEqual(['tel', 'cumple', 'veh', 'benef', 'familia']);
  });
  it('sin apellido en la cuenta: el paso figura pendiente; si la cuenta no tiene ese campo, no existe', () => {
    expect(pasosPerfil({ ...base, perfil: { apellido: '' } })[0][2]).toBe(false);
    expect(pasosPerfil({ ...base, perfil: {} }).map(x => x[0])).not.toContain('apellido');
  });
  it('familia: se completa con un familiar o marcando "no tengo"', () => {
    const f = o => pasosPerfil({ ...base, ...o }).find(x => x[0] === 'familia')[2];
    expect(f({})).toBe(false);
    expect(f({ familia: [{ id: 1 }] })).toBe(true);
    expect(f({ sinFamilia: true })).toBe(true);
  });
  it('sin la migración de familia (sinFamilia null) el paso no existe', () => {
    expect(pasosPerfil({ ...base, sinFamilia: null }).map(x => x[0])).not.toContain('familia');
  });
  it('todo completo = 100%', () => {
    const p = pasosPerfil({
      perfil: { apellido: 'P' },
      datos: { telefono: '3515551234', fecha_nacimiento: '1985-05-10', acepta_email: true },
      vehiculos: [{ id: 1 }],
      familia: [],
      sinFamilia: true
    });
    expect(pctPerfil(p)).toBe(100);
    expect(faltantes(p)).toEqual([]);
  });
  it('beneficios: alcanza con WhatsApp o con correo', () => {
    const b = d => pasosPerfil({ ...base, datos: d }).find(x => x[0] === 'benef')[2];
    expect(b({ acepta_whatsapp: true })).toBe(true);
    expect(b({ acepta_email: true })).toBe(true);
    expect(b({})).toBe(false);
  });
  it('pctPerfil de lista vacía es 0', () => expect(pctPerfil([])).toBe(0));
});

describe('premioPendiente', () => {
  const cfg = { puntos_perfil: 20 };
  it('solo socios y una vez', () => {
    expect(premioPendiente({ datos: {}, esSocio: true, cfg })).toBe(20);
    expect(premioPendiente({ datos: {}, esSocio: false, cfg })).toBe(0);
    expect(premioPendiente({ datos: { premio_at: '2026-01-01' }, esSocio: true, cfg })).toBe(0);
    expect(premioPendiente({ datos: null, esSocio: true, cfg: null })).toBe(0);
  });
});

describe('proximoCumple', () => {
  it('hoy mismo = 0 días', () =>
    expect(proximoCumple(7, 12, HOY)).toMatchObject({ faltan: 0, fecha: '2026-12-07' }));
  it('mañana', () => expect(proximoCumple(8, 12, HOY).faltan).toBe(1));
  it('ya pasó: el año que viene', () =>
    expect(proximoCumple(6, 12, HOY)).toMatchObject({
      fecha: '2027-12-06',
      anio: 2027,
      faltan: 364
    }));
  it('cruza el año', () =>
    expect(proximoCumple(1, 1, HOY)).toMatchObject({ fecha: '2027-01-01', faltan: 25 }));
  it('29/2 en año no bisiesto se festeja el 28/2', () =>
    expect(proximoCumple(29, 2, '2027-01-10')).toMatchObject({ fecha: '2027-02-28', faltan: 49 }));
  it('29/2 en año bisiesto se festeja el 29/2', () =>
    expect(proximoCumple(29, 2, '2028-01-10').fecha).toBe('2028-02-29'));
  it('29/2 después del 28/2 de un año no bisiesto: pasa al próximo año (bisiesto)', () =>
    expect(proximoCumple(29, 2, '2027-03-01').fecha).toBe('2028-02-29'));
});

describe('validarNacimiento', () => {
  it('sin nada: vacío', () =>
    expect(validarNacimiento({ dia: '', mes: '', anio: '' }, HOY)).toEqual({ vacio: true }));
  it('fecha válida', () =>
    expect(validarNacimiento({ dia: '10', mes: '5', anio: '1985' }, HOY)).toEqual({
      fecha: '1985-05-10'
    }));
  it('incompleta: pide lo que falta y manda el foco al primer campo vacío', () => {
    expect(validarNacimiento({ dia: '', mes: '5', anio: '1985' }, HOY)).toMatchObject({
      msg: 'Completa día, mes y año.',
      foco: 'dia'
    });
    expect(validarNacimiento({ dia: '10', mes: '', anio: '1985' }, HOY).foco).toBe('mes');
    expect(validarNacimiento({ dia: '10', mes: '5', anio: '' }, HOY).foco).toBe('anio');
  });
  it('fecha inexistente: foco en el día', () => {
    expect(validarNacimiento({ dia: '31', mes: '4', anio: '1990' }, HOY)).toMatchObject({
      msg: 'Esa fecha no existe. Revisa el día y el mes.',
      foco: 'dia'
    });
    expect(validarNacimiento({ dia: '29', mes: '2', anio: '2001' }, HOY).foco).toBe('dia');
  });
  it('29/2 de un año bisiesto existe', () =>
    expect(validarNacimiento({ dia: '29', mes: '2', anio: '2000' }, HOY).fecha).toBe('2000-02-29'));
  it('menor de 16: rechaza; cumple 16 hoy: acepta', () => {
    expect(validarNacimiento({ dia: '8', mes: '12', anio: '2010' }, HOY).msg).toMatch(/16 años/);
    expect(validarNacimiento({ dia: '7', mes: '12', anio: '2010' }, HOY).fecha).toBe('2010-12-07');
  });
  it('antes de 1920: rechaza', () =>
    expect(validarNacimiento({ dia: '1', mes: '1', anio: '1919' }, HOY).msg).toMatch(
      /Revisa el año/
    ));
  it('año con menos de 4 cifras no es una fecha real', () =>
    expect(validarNacimiento({ dia: '1', mes: '1', anio: '85' }, HOY).msg).toBeTruthy());
});

describe('validarCumpleFamiliar', () => {
  it('día y mes válidos, sin año', () =>
    expect(validarCumpleFamiliar({ dia: '5', mes: '6', anio: '' }, HOY)).toBeNull());
  it('con año válido', () =>
    expect(validarCumpleFamiliar({ dia: '5', mes: '6', anio: '2017' }, HOY)).toBeNull());
  it('falta el día o el mes', () => {
    expect(validarCumpleFamiliar({ dia: '', mes: '6' }, HOY)).toMatchObject({ foco: 'dia' });
    expect(validarCumpleFamiliar({ dia: '5', mes: '' }, HOY)).toMatchObject({ foco: 'mes' });
  });
  it('31 de febrero no existe', () =>
    expect(validarCumpleFamiliar({ dia: '31', mes: '2', anio: '' }, HOY)).toMatchObject({
      msg: 'Esa fecha no existe. Revisa el día y el mes.',
      foco: 'dia'
    }));
  it('29/2 sin año se acepta (se usa un año bisiesto de referencia)', () =>
    expect(validarCumpleFamiliar({ dia: '29', mes: '2', anio: '' }, HOY)).toBeNull());
  it('año en el futuro, muy viejo o mal escrito', () => {
    expect(validarCumpleFamiliar({ dia: '5', mes: '6', anio: '2030' }, HOY)).toMatchObject({
      foco: 'anio'
    });
    expect(validarCumpleFamiliar({ dia: '5', mes: '6', anio: '1900' }, HOY)).toMatchObject({
      foco: 'anio'
    });
    expect(validarCumpleFamiliar({ dia: '5', mes: '6', anio: '20' }, HOY)).toMatchObject({
      foco: 'anio'
    });
  });
});

describe('validarUltimoAceite', () => {
  it('vacío es válido y guarda null', () =>
    expect(validarUltimoAceite({ mes: '', anio: '' }, HOY)).toEqual({ valor: null }));
  it('mes y año', () =>
    expect(validarUltimoAceite({ mes: '3', anio: '2026' }, HOY)).toEqual({ valor: '2026-03-01' }));
  it('solo uno de los dos: avisa y manda el foco al que falta', () => {
    expect(validarUltimoAceite({ mes: '3', anio: '' }, HOY)).toMatchObject({ foco: 'uanio' });
    expect(validarUltimoAceite({ mes: '', anio: '2026' }, HOY)).toMatchObject({ foco: 'umes' });
  });
  it('mes futuro: rechaza; el mes actual: acepta', () => {
    expect(validarUltimoAceite({ mes: '1', anio: '2027' }, HOY)).toMatchObject({
      msg: 'Ese mes todavía no llegó.',
      foco: 'umes'
    });
    expect(validarUltimoAceite({ mes: '12', anio: '2026' }, HOY).valor).toBe('2026-12-01');
  });
});
