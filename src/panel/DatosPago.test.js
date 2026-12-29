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
