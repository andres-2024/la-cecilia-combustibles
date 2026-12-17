import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Avatar from './Avatar.jsx';

describe('Avatar', () => {
  it('sin foto muestra la inicial', () => {
    const { container } = render(<Avatar inicial="A" />);
    expect(container.textContent).toBe('A');
    expect(container.querySelector('img')).toBeNull();
  });
  it('si la foto no carga vuelve a la inicial, y prueba de nuevo con otro enlace', () => {
    const { container, rerender } = render(<Avatar foto="http://x/1" inicial="A" />);
    fireEvent.error(container.querySelector('img'));
    expect(container.textContent).toBe('A');
    rerender(<Avatar foto="http://x/2" inicial="A" />);
    expect(container.querySelector('img').getAttribute('src')).toBe('http://x/2');
  });
});
