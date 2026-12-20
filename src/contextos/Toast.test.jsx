import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dialogo from '../componentes/Dialogo.jsx';
import { ToastProvider, useToast } from './Toast.jsx';

function Probar({ aviso, intentar }) {
  const toast = useToast();
  return (
    <Dialogo abierto intentarCerrar={intentar}>
      <button onClick={() => toast(aviso)}>avisar</button>
    </Dialogo>
  );
}
const montar = (aviso, intentar) =>
  render(
    <ToastProvider>
      <Probar aviso={aviso} intentar={intentar} />
    </ToastProvider>
  );
const $ = s => document.querySelector(s);
afterEach(() => vi.useRealTimers());

describe('avisos', () => {
  it('muestra título y texto, los repite dentro de la ventana abierta y se va solo', () => {
    vi.useFakeTimers();
    montar({ titulo: '¡Todo listo!', texto: 'Se guardó con éxito.' });
    fireEvent.click(screen.getByText('avisar'));
    expect($('#toast')).toHaveClass('on', 't-ok');
    expect($('#toast')).toHaveTextContent('¡Todo listo! Se guardó con éxito.');
    expect($('dialog [data-avisos]')).toHaveTextContent('¡Todo listo! Se guardó con éxito.');
    act(() => vi.advanceTimersByTime(6000));
    expect($('#toast')).not.toHaveClass('on');
  });
  it('un texto suelto se muestra como aviso simple', () => {
    montar('Guardado.');
    fireEvent.click(screen.getByText('avisar'));
    expect($('#toast')).toHaveClass('t-simple');
    expect($('#toast')).toHaveTextContent(/^Guardado\.$/);
  });
});

describe('Esc con algo sin guardar', () => {
  it('pregunta siempre y no cierra la ventana', () => {
    const intentar = vi.fn(() => false);
    montar('x', intentar);
    for (let i = 0; i < 3; i++) fireEvent.keyDown($('dialog'), { key: 'Escape' });
    expect(intentar).toHaveBeenCalledTimes(3);
    expect($('dialog')).toHaveAttribute('open');
  });
});
