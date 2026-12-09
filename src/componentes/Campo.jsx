import { forwardRef, useEffect, useRef, useState } from 'react';
import { IconoOjo, IconoOjoNo } from './Iconos.jsx';

/**
 * Campo de formulario (etiqueta + control + mensaje de error), con validación en vivo:
 *  · tilde verde (clase "valido") cuando el dato está bien;
 *  · el error recién se muestra al salir del campo (no se reta al cliente mientras escribe);
 *  · si se pasa "formatear", al salir el dato queda ordenado.
 * Los errores de envío vienen de f.errores (ver useFormulario).
 */
export default function Campo({
  f, nombre, etiqueta, tipo = 'input', validar, mensaje, formatear, ayuda, ayudaId,
  oculto, clave = false, extra, idEtiqueta, claseEtiqueta, children, ...props
}) {
  const ref = useRef(null);
  const [tocado, setTocado] = useState(false);
  const valor = f.v[nombre] ?? '';
  const limpio = String(valor).trim();
  const ok = !!limpio && (validar ? validar(limpio) : true);
  const errorEnvio = f.errores[nombre];
  const error = errorEnvio || (tocado && limpio && validar && !ok ? mensaje : '');

  useEffect(() => { if (f.foco?.nombre === nombre) ref.current?.focus(); }, [f.foco, nombre]);

  const salir = () => {
    setTocado(true);
    if (ok && formatear) f.cambiar(nombre, formatear(limpio));
  };
  const comunes = {
    ref, name: nombre, value: valor,
    onChange: e => f.cambiar(nombre, e.target.value),
    onBlur: salir,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': ayudaId,
    ...props
  };
  if (validar && ok && tipo === 'input') comunes.className = 'valido';

  let control;
  if (tipo === 'textarea') control = <textarea {...comunes} />;
  else if (tipo === 'select') control = <select {...comunes}>{children}</select>;
  else if (clave) control = <CampoClave {...comunes} />;
  else control = <input {...comunes} />;

  return (
    <label hidden={oculto || undefined} id={idEtiqueta} className={claseEtiqueta}>
      {etiqueta}{control}<span className="err">{error}</span>
      {ayuda && <small className="ayuda" id={ayudaId}>{ayuda}</small>}
      {extra}
    </label>
  );
}

/** Campo de contraseña con el botón "mostrar / ocultar". */
export const CampoClave = forwardRef(function CampoClave(props, ref) {
  const [ver, setVer] = useState(false);
  const txt = ver ? 'Ocultar contraseña' : 'Mostrar contraseña';
  return (
    <span className="pass">
      <input ref={ref} {...props} type={ver ? 'text' : 'password'} />
      <button type="button" className="ojo" data-ojo aria-label={txt} aria-pressed={ver} data-tip={txt}
        onClick={e => { e.preventDefault(); setVer(!ver); e.currentTarget.parentElement.querySelector('input').focus(); }}>
        {ver ? <IconoOjoNo /> : <IconoOjo />}
      </button>
    </span>
  );
});
