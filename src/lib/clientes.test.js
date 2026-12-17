import { describe, expect, it } from 'vitest';
import {
  agruparFamilia,
  cumpleTxt,
  edad,
  faltaMigracionClientes,
  faltantesCliente,
  filaCSVCliente,
  filtrarClientes,
  incompleto,
  inicial,
  mesAnio,
  nomCompleto,
  verVehiculo
} from './clientes.js';

const C = (o = {}) => ({
  user_id: 'u1',
  nombre: 'Ana',
  apellido: 'Paz',
  email: 'a@x.com',
  telefono: '3511234567',
  dni: '30111222',
  numero: 'LC-000001',
  saldo: 120,
  fecha_nacimiento: '1990-03-07',
  acepta_whatsapp: true,
  acepta_email: false,
  rol: 'cliente',
  pedidos: 2,
  alta: '2026-01-05T12:00:00Z',
  vehiculos: [],
  ...o
});

describe('nombre e inicial', () => {
  it('une nombre y apellido; sin datos, guion', () => {
    expect(nomCompleto(C())).toBe('Ana Paz');
    expect(nomCompleto(C({ apellido: null }))).toBe('Ana');
    expect(nomCompleto(C({ nombre: '', apellido: '' }))).toBe('—');
  });
  it('inicial en mayúscula', () => {
    expect(inicial(C({ nombre: 'luis' }))).toBe('L');
    expect(inicial(C({ nombre: '', apellido: '' }))).toBe('—');
  });
});

describe('datos incompletos', () => {
  it('completo no figura', () => {
    expect(incompleto(C())).toBe(false);
    expect(faltantesCliente(C())).toEqual([]);
  });
  it('detecta cada faltante', () => {
    expect(
      faltantesCliente(C({ apellido: null, telefono: null, dni: null, fecha_nacimiento: null }))
    ).toEqual(['apellido', 'celular', 'DNI (no es socio)', 'cumpleaños']);
    expect(incompleto(C({ dni: null }))).toBe(true);
  });
});

describe('fechas', () => {
  it('cumpleaños en texto', () => {
    expect(cumpleTxt('1990-03-07')).toBe('7 de marzo');
    expect(cumpleTxt('2000-12-25')).toBe('25 de diciembre');
    expect(cumpleTxt(null)).toBe('');
  });
  it('mes y año del aceite', () => {
    expect(mesAnio('2025-05-10')).toBe('may. 2025');
    expect(mesAnio(null)).toBe('—');
  });
  it('edad cumplida: antes y después del cumpleaños, y el mismo día', () => {
    expect(edad('1990-03-07', '2026-03-06')).toBe(35);
    expect(edad('1990-03-07', '2026-03-07')).toBe(36);
    expect(edad('1990-03-07', '2026-12-31')).toBe(36);
    expect(edad(null, '2026-01-01')).toBeNull();
  });
});

describe('vehículos', () => {
  it('emoji, marca, modelo, año y combustible', () => {
    expect(
      verVehiculo({
        tipo: 'auto',
        marca: 'Toyota',
        modelo: 'Corolla',
        anio: 2020,
        combustible: 'nafta'
      })
    ).toBe('🚗 Toyota Corolla 2020 · Nafta');
    expect(
      verVehiculo({ tipo: 'moto', marca: 'Honda', modelo: null, anio: null, combustible: 'gnc' })
    ).toBe('🏍️ Honda · GNC');
  });
  it('valores desconocidos no rompen', () =>
    expect(verVehiculo({ tipo: 'tractor', marca: 'X', combustible: 'agua' })).toBe(
      'tractor X · agua'
    ));
});

describe('filtros', () => {
  const L = [
    C({ user_id: 'a' }),
    C({ user_id: 'b', numero: null, dni: null, vehiculos: [{}] }),
    C({ user_id: 'c', acepta_whatsapp: false }),
    C({ user_id: 'd', telefono: null })
  ];
  const ids = f => filtrarClientes(L, f).map(c => c.user_id);
  it('todos', () => {
    expect(ids('')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('inexistente')).toEqual(['a', 'b', 'c', 'd']);
  });
  it('socios y sin club', () => {
    expect(ids('socios')).toEqual(['a', 'c', 'd']);
    expect(ids('sin_club')).toEqual(['b']);
  });
  it('con vehículo', () => expect(ids('vehiculo')).toEqual(['b']));
  it('aceptan WhatsApp: exige permiso y teléfono', () =>
    expect(ids('whatsapp')).toEqual(['a', 'b']));
  it('incompletos', () => expect(ids('incompletos')).toEqual(['b', 'd']));
});

describe('familia y CSV', () => {
  const fam = agruparFamilia([
    { user_id: 'u1', nombre: 'Sofi', parentesco: 'hijo', dia: 2, mes: 8 },
    { user_id: 'u1', nombre: 'Tomi', parentesco: 'hijo', dia: 15, mes: 11 }
  ]);
  it('agrupa por cliente', () => {
    expect(fam.u1).toHaveLength(2);
    expect(agruparFamilia(null)).toEqual({});
  });
  it('fila del CSV', () => {
    const f = filaCSVCliente(
      C({
        vehiculos: [
          { tipo: 'auto', marca: 'Fiat', modelo: 'Cronos', anio: 2022, combustible: 'gnc' }
        ]
      }),
      fam
    );
    expect(f.slice(0, 11)).toEqual([
      'Ana',
      'Paz',
      'a@x.com',
      'No',
      '+5493511234567',
      'Sí',
      '30111222',
      'LC-000001',
      120,
      '7 de marzo',
      'Sofi 2/8 | Tomi 15/11'
    ]);
    expect(f[11]).toBe('🚗 Fiat Cronos 2022 · GNC');
    expect(f[12]).toBe('Cliente');
    expect(f[13]).toBe(2);
  });
  it('sin teléfono, DNI ni club: celdas vacías (no "null")', () => {
    const f = filaCSVCliente(
      C({ telefono: null, dni: null, numero: null, fecha_nacimiento: null })
    );
    expect(f[4]).toBe('');
    expect(f[6]).toBe('');
    expect(f[7]).toBe('');
    expect(f[8]).toBe('');
    expect(f[9]).toBe('');
  });
});

describe('migración pendiente', () => {
  it('reconoce el error de función inexistente', () => {
    expect(
      faltaMigracionClientes({ message: 'Could not find the function public.clientes_listado' })
    ).toBe(true);
    expect(faltaMigracionClientes({ message: 'otro' })).toBe(false);
    expect(faltaMigracionClientes(null)).toBe(false);
  });
});
