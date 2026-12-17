import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Qr from './Qr.jsx';

describe('Qr', () => {
  it('dibuja un SVG accesible con el texto como descripción', () => {
    render(<Qr texto="LCC-000123" />);
    const svg = screen.getByRole('img', { name: 'Código QR LCC-000123' });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.querySelector('path').getAttribute('d').length).toBeGreaterThan(100);
  });
  it('el mismo texto da siempre el mismo dibujo, y otro texto da otro', () => {
    const d = t => {
      const { container, unmount } = render(<Qr texto={t} />);
      const v = container.querySelector('path').getAttribute('d');
      unmount();
      return v;
    };
    expect(d('LCC-1')).toBe(d('LCC-1'));
    expect(d('LCC-1')).not.toBe(d('LCC-2'));
  });
  it('no inserta HTML aunque el texto lo contenga', () => {
    const { container } = render(<Qr texto={'<img src=x onerror=alert(1)>'} />);
    expect(container.querySelector('img')).toBeNull();
  });
  it('si el texto es demasiado largo para un QR, muestra el texto', () => {
    render(<Qr texto={'x'.repeat(5000)} />);
    expect(screen.getByText(/^x+$/)).toHaveClass('qr-txt');
  });
});
