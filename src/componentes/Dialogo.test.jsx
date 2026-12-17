import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Dialogo, { CabeceraDialogo } from './Dialogo.jsx';

const Ejemplo = ({ abierto, onCerrar }) => (
  <Dialogo abierto={abierto} onCerrar={onCerrar} enfocar="input" aria-label="Prueba">
    <CabeceraDialogo>Título</CabeceraDialogo>
    <input aria-label="campo" />
  </Dialogo>
);

describe('Dialogo', () => {
  it('cerrado: no monta el contenido', () => {
    render(<Ejemplo abierto={false} />);
    expect(screen.queryByLabelText('campo')).toBeNull();
  });

  it('abierto: se muestra y enfoca el elemento pedido', () => {
    render(<Ejemplo abierto />);
    expect(document.querySelector('dialog')).toHaveAttribute('open');
    expect(screen.getByLabelText('campo')).toHaveFocus();
  });

  it('el botón ✕ cierra y avisa', () => {
    const onCerrar = vi.fn();
    render(<Ejemplo abierto onCerrar={onCerrar} />);
    fireEvent.click(screen.getByLabelText('Cerrar'));
    expect(onCerrar).toHaveBeenCalledTimes(1);
    expect(document.querySelector('dialog')).not.toHaveAttribute('open');
  });

  it('al pasar abierto a false se cierra', () => {
    const { rerender } = render(<Ejemplo abierto />);
    rerender(<Ejemplo abierto={false} />);
    expect(document.querySelector('dialog')).not.toHaveAttribute('open');
  });

  it('cada vez que se abre arranca con el contenido limpio', () => {
    const { rerender } = render(<Ejemplo abierto />);
    fireEvent.change(screen.getByLabelText('campo'), { target: { value: 'sucio' } });
    rerender(<Ejemplo abierto={false} />);
    rerender(<Ejemplo abierto />);
    expect(screen.getByLabelText('campo')).toHaveValue('');
  });

  describe('intentarCerrar (guarda de cambios sin guardar)', () => {
    const Guardado = ({ permitir, onCerrar }) => (
      <Dialogo abierto onCerrar={onCerrar} intentarCerrar={permitir} aria-label="Guardado">
        <CabeceraDialogo>Título</CabeceraDialogo>
      </Dialogo>
    );
    it('si devuelve false, el ✕ no cierra', () => {
      const permitir = vi.fn(() => false);
      const onCerrar = vi.fn();
      render(<Guardado permitir={permitir} onCerrar={onCerrar} />);
      fireEvent.click(screen.getByLabelText('Cerrar'));
      expect(permitir).toHaveBeenCalledTimes(1);
      expect(onCerrar).not.toHaveBeenCalled();
      expect(document.querySelector('dialog')).toHaveAttribute('open');
    });
    it('si devuelve false, Esc (cancel) se frena', () => {
      render(<Guardado permitir={() => false} onCerrar={vi.fn()} />);
      const ev = new Event('cancel', { cancelable: true });
      document.querySelector('dialog').dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    });
    it('si devuelve true (o nada), cierra normalmente', () => {
      const onCerrar = vi.fn();
      render(<Guardado permitir={() => true} onCerrar={onCerrar} />);
      fireEvent.click(screen.getByLabelText('Cerrar'));
      expect(onCerrar).toHaveBeenCalledTimes(1);
      const ev = new Event('cancel', { cancelable: true });
      document.querySelector('dialog').dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    });
  });
});
