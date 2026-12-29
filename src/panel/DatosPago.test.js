import { describe, expect, it } from 'vitest';
import { validarDatosPago } from './DatosPago.jsx';

describe('datos para transferir', () => {
  const ok = {
    alias: 'la.cecilia.ok',
    cbu: '0000003100012345678901',
    titular: 'La Cecilia SRL',
    banco: ''
  };
  it('datos completos: sin errores', () => expect(validarDatosPago(ok)).toEqual({}));
  it('todo vacío también vale (se ofrece pedirlos por WhatsApp)', () =>
    expect(validarDatosPago({ alias: '', cbu: '', titular: '', banco: '' })).toEqual({}));
  it('CBU de menos de 22 números, alias corto o sin titular: avisa', () => {
    const e = validarDatosPago({ alias: 'abc', cbu: '123', titular: '', banco: '' });
    expect(Object.keys(e).sort()).toEqual(['alias', 'cbu', 'titular']);
  });
});

describe('contador del CBU', async () => {
  const { estadoCbu, controlCbuOk } = await import('./DatosPago.jsx');
  it('cuenta hacia atrás lo que falta', () => {
    expect(estadoCbu('').tipo).toBe('vacio');
    expect(estadoCbu('0'.repeat(21)).texto).toBe(
      'Faltan 1 número.'.replace('1 número', '1 número')
    );
    expect(estadoCbu('123').texto).toBe('Faltan 19 números.');
  });
  it('avisa si sobran', () => {
    const e = estadoCbu('01115448484425115428541522'); // 26 números
    expect(e.tipo).toBe('sobra');
    expect(e.texto).toMatch(/^Sobran 4 números/);
  });
  it('completo y válido: ok; completo con un número mal copiado: revisar', () => {
    expect(controlCbuOk('2850590940090418135201')).toBe(true);
    expect(estadoCbu('2850590940090418135201').tipo).toBe('ok');
    expect(estadoCbu('2850590940090418135211').tipo).toBe('revisar'); // un número cambiado
    expect(estadoCbu('2860590940090418135201').tipo).toBe('revisar');
  });
  it('al guardar: rechaza si no tiene 22, deja guardar si solo falla el control', () => {
    const base = { alias: '', titular: 'La Cecilia', banco: '' };
    expect(validarDatosPago({ ...base, cbu: '123' }).cbu).toMatch(/tiene que tener 22/);
    expect(validarDatosPago({ ...base, cbu: '2850590940090418135211' })).toEqual({});
  });
});
