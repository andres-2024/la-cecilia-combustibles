import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SinCortarCodigos from './SinCortarCodigos.jsx';

// Devuelve los textos que quedaron protegidos (dentro de <span class="cod-txt">).
const codigos = texto => {
  const { container } = render(<SinCortarCodigos texto={texto} />);
  return {
    todo: container.textContent,
    cods: [...container.querySelectorAll('.cod-txt')].map(e => e.textContent)
  };
};

describe('SinCortarCodigos', () => {
  it('protege los códigos y deja el resto del texto igual', () => {
    const r = codigos('Regalo de bienvenida: Bienvenida 20% (LCV-AAAA-BBBB)');
    expect(r.todo).toBe('Regalo de bienvenida: Bienvenida 20% (LCV-AAAA-BBBB)');
    expect(r.cods).toEqual(['(LCV-AAAA-BBBB)']);
  });
  it('encuentra varios códigos en el mismo texto', () => {
    expect(codigos('Nafta Súper · ticket WEB-120 · socio LCC-000001').cods).toEqual([
      'WEB-120',
      'LCC-000001'
    ]);
  });
  it('no toma palabras con guion ni viscosidades de aceite', () => {
    expect(codigos('Mini-Mercado: Aceite 10W-40 - ROAD - 4T').cods).toEqual([]);
  });
  it('sin texto no muestra nada', () => {
    expect(codigos(undefined).todo).toBe('');
  });
});
