import { describe, it, expect } from 'vitest';
import {
  diaAR,
  verDia,
  sumarDias,
  vigente,
  saldoClub,
  porVencer,
  estadoVoucher,
  enRango,
  rangoInvertido,
  movimientos,
  gruposCombustible,
  pesosParaPuntos,
  puntosDeTicket,
  puntosNuevos,
  ultimoLote
} from './club.js';

const AHORA = new Date('2026-12-07T15:00:00Z').getTime(); // 12:00 en Argentina

describe('fechas (hora argentina)', () => {
  it('diaAR usa el día de Argentina, no el de UTC', () => {
    expect(diaAR('2026-12-08T01:30:00Z')).toBe('2026-12-07'); // 22:30 del 7 en Argentina
    expect(diaAR('2026-12-08T03:00:00Z')).toBe('2026-12-08'); // 00:00 del 8
  });
  it('verDia pasa AAAA-MM-DD a DD/MM/AAAA y tolera horas', () => {
    expect(verDia('2026-01-05')).toBe('05/01/2026');
    expect(verDia('2026-01-05T10:00:00Z')).toBe('05/01/2026');
  });
  it.each([
    ['2026-12-07', 30, '2027-01-06'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'], // año bisiesto
    ['2027-03-01', -1, '2027-02-28'],
    ['2026-12-07', 0, '2026-12-07']
  ])('sumarDias(%s, %i) = %s', (d, n, esperado) => expect(sumarDias(d, n)).toBe(esperado));
});

describe('vigencia y saldo', () => {
  const lotes = [
    { restantes: 100, vence_at: '2026-12-20T03:00:00Z' },
    { restantes: 50, vence_at: '2026-12-07T14:59:59Z' }, // venció un segundo antes de AHORA
    { restantes: 200, vence_at: '2027-05-01T03:00:00Z' }
  ];
  it('un lote vencido ya no cuenta', () => {
    expect(vigente(lotes[1], AHORA)).toBe(false);
    expect(vigente(lotes[0], AHORA)).toBe(true);
  });
  it('el saldo suma solo lo vigente', () => expect(saldoClub(lotes, AHORA)).toBe(300));
  it('sin lotes el saldo es 0', () => expect(saldoClub([], AHORA)).toBe(0));

  it('porVencer toma lo que vence en los próximos 30 días (no lo lejano ni lo ya vencido)', () => {
    const r = porVencer(lotes, AHORA);
    expect(r.puntos).toBe(100);
    expect(r.lista).toHaveLength(1);
  });
  it('los lotes sin puntos restantes no generan aviso', () => {
    expect(porVencer([{ restantes: 0, vence_at: '2026-12-20T03:00:00Z' }], AHORA).puntos).toBe(0);
  });
});

describe('estadoVoucher', () => {
  it('vigente: válido hasta el día anterior al instante de vencimiento', () => {
    const [c, t] = estadoVoucher({ estado: 'vigente', vence_at: '2026-12-22T03:00:00Z' }, AHORA);
    expect(c).toBe('vigente');
    expect(t).toBe('Válido hasta el 21/12/2026');
  });
  it('vencido por fecha', () =>
    expect(estadoVoucher({ estado: 'vigente', vence_at: '2026-12-01T03:00:00Z' }, AHORA)[0]).toBe(
      'vencido'
    ));
  it('usado y anulado tienen prioridad sobre la fecha', () => {
    expect(
      estadoVoucher(
        { estado: 'usado', usado_at: '2026-12-05T20:00:00Z', vence_at: '2027-01-01T00:00:00Z' },
        AHORA
      )
    ).toEqual(['usado', 'Usado el 05/12/2026']);
    expect(estadoVoucher({ estado: 'anulado', vence_at: '2027-01-01T00:00:00Z' }, AHORA)[0]).toBe(
      'anulado'
    );
  });
});

describe('filtros por fecha', () => {
  it('sin filtros incluye todo', () =>
    expect(enRango('2026-05-05', { desde: '', hasta: '' })).toBe(true));
  it('respeta desde y hasta (inclusive)', () => {
    const F = { desde: '2026-05-01', hasta: '2026-05-31' };
    expect(enRango('2026-05-01', F)).toBe(true);
    expect(enRango('2026-05-31', F)).toBe(true);
    expect(enRango('2026-04-30', F)).toBe(false);
    expect(enRango('2026-06-01', F)).toBe(false);
  });
  it('rango invertido: no filtra y se detecta para avisar', () => {
    const F = { desde: '2026-06-01', hasta: '2026-05-01' };
    expect(rangoInvertido(F)).toBe(true);
    expect(enRango('2026-01-01', F)).toBe(true);
  });
});

describe('movimientos (historial)', () => {
  const productos = [{ codigo: 'super', nombre: 'Nafta Súper' }];
  const base = {
    productos,
    consumos: [{ id: 1, producto: 'super', ticket: 'T-1', fecha: '2026-11-20', nota: null }],
    lotes: [
      {
        id: 1,
        origen: 'bienvenida',
        puntos: 10,
        restantes: 10,
        vence_at: '2027-06-01T03:00:00Z',
        created_at: '2026-11-01T15:00:00Z'
      },
      {
        id: 2,
        origen: 'consumo',
        consumo_id: 1,
        puntos: 600,
        restantes: 100,
        anulados: 0,
        vence_at: '2027-05-20T03:00:00Z',
        created_at: '2026-11-20T15:00:00Z'
      },
      {
        id: 3,
        origen: 'consumo',
        puntos: 40,
        restantes: 40,
        anulados: 0,
        vence_at: '2026-12-01T03:00:00Z',
        created_at: '2026-06-01T15:00:00Z'
      } // ya venció
    ],
    vouchers: [
      {
        codigo: 'LCV-1',
        nombre: 'Voucher 5%',
        tipo: 'canje',
        puntos: 500,
        created_at: '2026-12-01T15:00:00Z'
      },
      {
        codigo: 'LCV-2',
        nombre: 'Voucher 20%',
        tipo: 'bienvenida',
        puntos: 0,
        created_at: '2026-11-01T15:00:00Z'
      }
    ]
  };
  const m = movimientos(base, AHORA);
  it('incluye suma, canje, regalo y vencimiento', () => {
    expect(m.map(x => x.tipo).sort()).toEqual(['canje', 'regalo', 'suma', 'suma', 'suma', 'vence']);
  });
  it('el consumo se nombra con producto y ticket, y usa la fecha del ticket', () => {
    const x = m.find(y => y.texto.includes('ticket T-1'));
    expect(x.texto).toBe('Nafta Súper · ticket T-1');
    expect(x.dia).toBe('2026-11-20');
    expect(x.pts).toBe(600);
  });
  it('el canje resta los puntos y el regalo no mueve puntos', () => {
    expect(m.find(x => x.tipo === 'canje').pts).toBe(-500);
    expect(m.find(x => x.tipo === 'regalo').pts).toBe(0);
  });
  it('lo vencido aparece restando lo que quedaba', () =>
    expect(m.find(x => x.tipo === 'vence').pts).toBe(-40));
  it('va del más nuevo al más viejo', () => {
    const dias = m.map(x => x.dia);
    expect(dias).toEqual([...dias].sort().reverse());
  });
  it('un consumo anulado aparece con su nota', () => {
    const r = movimientos(
      {
        ...base,
        lotes: [
          {
            id: 9,
            origen: 'consumo',
            consumo_id: 1,
            puntos: 600,
            restantes: 0,
            anulados: 600,
            vence_at: '2027-05-20T03:00:00Z',
            created_at: '2026-11-20T15:00:00Z'
          }
        ],
        consumos: [
          { ...base.consumos[0], nota: 'Ticket duplicado', revisado_at: '2026-11-22T15:00:00Z' }
        ],
        vouchers: []
      },
      AHORA
    );
    const a = r.find(x => x.tipo === 'anula');
    expect(a.pts).toBe(-600);
    expect(a.texto).toContain('Ticket duplicado');
  });
});

describe('objetivos', () => {
  const productos = [
    { codigo: 'super', nombre: 'Nafta Súper', seccion: 'playa', puntos_por_mil: 1 },
    { codigo: 'gasoil', nombre: 'Gasoil 500', seccion: 'playa', puntos_por_mil: 1 },
    { codigo: 'euro', nombre: 'Euro Diesel', seccion: 'playa', puntos_por_mil: 2 },
    { codigo: 'premium', nombre: 'Nafta Premium', seccion: 'playa', puntos_por_mil: 2 },
    { codigo: 'mini', nombre: 'Mini-Mercado', seccion: 'mercado', puntos_por_mil: 1 }
  ];
  it('agrupa combustibles por puntos, con las naftas primero y sin el mini-mercado', () => {
    const { base, mejor } = gruposCombustible(productos);
    expect(base).toEqual({ puntos_por_mil: 1, nombre: 'Nafta Súper o Gasoil 500' });
    expect(mejor).toEqual({ puntos_por_mil: 2, nombre: 'Nafta Premium o Euro Diesel' });
  });
  it('sin combustibles no hay grupos', () =>
    expect(gruposCombustible([productos[4]])).toEqual({ base: null, mejor: null }));
  it('pesosParaPuntos redondea hacia arriba a miles', () => {
    expect(pesosParaPuntos(390, { puntos_por_mil: 1 })).toBe(390000);
    expect(pesosParaPuntos(391, { puntos_por_mil: 2 })).toBe(196000);
  });
  it('puntosDeTicket cuenta solo miles completos', () => {
    expect(puntosDeTicket(25000, productos[3])).toBe(50);
    expect(puntosDeTicket(999, productos[0])).toBe(0);
    expect(puntosDeTicket(1999.99, productos[0])).toBe(1);
    expect(puntosDeTicket(0, productos[0])).toBe(0);
    expect(puntosDeTicket(5000, undefined)).toBe(0);
  });
});

describe('puntos nuevos (festejo)', () => {
  const lote = (id, puntos, x = {}) => ({
    id,
    puntos,
    restantes: puntos,
    anulados: 0,
    origen: 'consumo',
    created_at: '2026-12-07T14:00:00Z',
    vence_at: '2027-06-01T03:00:00Z',
    ...x
  });
  const canjes = [
    { id: 2, nombre: 'Voucher 10%', puntos: 1000 },
    { id: 1, nombre: 'Voucher 5%', puntos: 500 }
  ];
  const productos = [{ codigo: 'super', nombre: 'Nafta Súper' }];
  const consumos = [
    { id: 70, producto: 'super', ticket: '0001-9', fecha: '2026-12-06', monto: '12500.00' }
  ];
  const ver = (lotes, desde) => puntosNuevos({ lotes, consumos, productos, canjes }, desde, AHORA);

  it('ultimoLote sirve aunque no haya lotes o vengan desordenados', () => {
    expect(ultimoLote([])).toBe(0);
    expect(ultimoLote([lote(3, 1), lote(9, 1), lote(4, 1)])).toBe(9);
  });
  it('sin lotes nuevos no hay festejo', () => {
    expect(ver([lote(1, 10)], 1)).toBeNull();
  });
  it('muestra el detalle para comprobarlo: producto, ticket, fecha, monto y saldos', () => {
    const f = ver([lote(1, 480), lote(2, 12, { consumo_id: 70 })], 1);
    expect(f).toMatchObject({ puntos: 12, antes: 480, saldo: 492, motivo: 'consumo' });
    expect(f.detalle).toEqual([
      { id: 2, texto: 'Nafta Súper · ticket 0001-9', dia: '2026-12-06', monto: 12500, pts: 12 }
    ]);
    expect(f.objetivos).toEqual([]);
    expect(f.proximo).toMatchObject({ canje: { id: 1 }, falta: 8 });
  });
  it('avisa los objetivos alcanzados con estos puntos, no los anteriores', () => {
    expect(ver([lote(1, 490), lote(2, 20)], 1).objetivos.map(k => k.id)).toEqual([1]);
    expect(ver([lote(1, 600), lote(2, 20)], 1).objetivos).toEqual([]);
    const todos = ver([lote(1, 490), lote(2, 600)], 1);
    expect(todos.objetivos.map(k => k.id)).toEqual([1, 2]);
    expect(todos.proximo).toBeNull();
  });
  it('reconoce el regalo de bienvenida y el de completar los datos', () => {
    expect(ver([lote(1, 10, { origen: 'bienvenida' })], 0).motivo).toBe('bienvenida');
    expect(ver([lote(2, 20, { origen: 'perfil', detalle: 'x' })], 1).motivo).toBe('perfil');
    expect(ver([lote(1, 10, { origen: 'bienvenida' }), lote(2, 5)], 0).motivo).toBe('consumo');
  });
  it('no festeja devoluciones ni puntos ya anulados', () => {
    expect(ver([lote(2, 500, { origen: 'ajuste' })], 1)).toBeNull();
    expect(ver([lote(2, 12, { anulados: 12, restantes: 0 })], 1)).toBeNull();
  });
});

describe('compras en la web y vouchers de carga', () => {
  it('la compra web se lee «Compra en la web · pedido N°…»', async () => {
    const { textoConsumo } = await import('./club.js');
    expect(textoConsumo({ origen: 'web', ticket: 'WEB-12', pedido_id: 12 }, [])).toBe(
      'Compra en la web · pedido N° 12'
    );
    expect(
      textoConsumo({ origen: 'personal', producto: 'super', ticket: '0001' }, [
        { codigo: 'super', nombre: 'Nafta Súper' }
      ])
    ).toBe('Nafta Súper · ticket 0001');
  });
  it('un voucher de carga (comprado con dinero) no aparece como canje de puntos', async () => {
    const { movimientos } = await import('./club.js');
    const v = {
      tipo: 'carga',
      nombre: 'Voucher de carga $20.000',
      codigo: 'X',
      puntos: 0,
      created_at: '2026-12-01T12:00:00Z'
    };
    expect(movimientos({ lotes: [], consumos: [], vouchers: [v], productos: [] })).toEqual([]);
  });
});
