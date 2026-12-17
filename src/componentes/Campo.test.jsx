import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Campo from './Campo.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { emailOk, celOk, normalizarCel, verCel } from '../lib/utils.js';

function Prueba({ campo }) {
  const f = useFormulario({ e: '', t: '', p: '' });
  return (
    <form>
      <Campo
        f={f}
        nombre="e"
        etiqueta="Correo"
        validar={emailOk}
        mensaje="Ingresa un correo válido."
        {...campo}
      />
      <Campo
        f={f}
        nombre="t"
        etiqueta="Celular"
        validar={celOk}
        mensaje="Celular inválido."
        formatear={t => verCel(normalizarCel(t))}
      />
      <Campo f={f} nombre="p" etiqueta="Clave" clave />
      <button
        type="button"
        onClick={() => f.validar([['e', emailOk(f.v.e), 'Ingresa tu correo.']])}
      >
        Enviar
      </button>
    </form>
  );
}

describe('Campo', () => {
  it('no muestra error mientras se escribe, recién al salir', () => {
    render(<Prueba />);
    const e = screen.getByLabelText('Correo');
    fireEvent.change(e, { target: { value: 'ana@' } });
    expect(screen.queryByText('Ingresa un correo válido.')).toBeNull();
    fireEvent.blur(e);
    expect(screen.getByText('Ingresa un correo válido.')).toBeInTheDocument();
    expect(e).toHaveAttribute('aria-invalid', 'true');
  });

  it('con un dato correcto muestra la tilde (clase valido) y sin error', () => {
    render(<Prueba />);
    const e = screen.getByLabelText('Correo');
    fireEvent.change(e, { target: { value: 'ana@x.com' } });
    fireEvent.blur(e);
    expect(e).toHaveClass('valido');
    expect(e).not.toHaveAttribute('aria-invalid');
  });

  it('formatea al salir (celular ordenado)', () => {
    render(<Prueba />);
    const t = screen.getByLabelText('Celular');
    fireEvent.change(t, { target: { value: '0351 15 555-1234' } });
    fireEvent.blur(t);
    expect(t).toHaveValue('351 555-1234');
  });

  it('los errores de envío aparecen y el foco va al primer campo con error', () => {
    render(<Prueba />);
    fireEvent.click(screen.getByText('Enviar'));
    expect(screen.getByText('Ingresa tu correo.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Correo/)).toHaveFocus();
  });

  it('el error de envío se borra al escribir', () => {
    render(<Prueba />);
    fireEvent.click(screen.getByText('Enviar'));
    fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: 'a' } });
    expect(screen.queryByText('Ingresa tu correo.')).toBeNull();
  });

  it('el botón del ojo alterna mostrar y ocultar la contraseña', () => {
    render(<Prueba />);
    const clave = screen.getByLabelText('Clave');
    expect(clave).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByLabelText('Mostrar contraseña'));
    expect(clave).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Ocultar contraseña')).toHaveAttribute('aria-pressed', 'true');
  });

  it('no filtra propiedades internas al HTML', () => {
    render(<Prueba campo={{ idEtiqueta: 'etqCorreo' }} />);
    expect(screen.getByLabelText(/^Correo/)).not.toHaveAttribute('idEtiqueta');
    expect(document.getElementById('etqCorreo').tagName).toBe('LABEL');
  });
});
