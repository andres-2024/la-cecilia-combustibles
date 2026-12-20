/*
 * "TU FOTO", dentro de "Mis datos". La foto se guarda al elegirla y confirmarla (no espera al botón
 * "Guardar mis datos"), igual que los vehículos y la familia. Es opcional: no cuenta para
 * completar el perfil.
 */
import { useRef, useState } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { quitarFoto, subirFoto } from '../lib/fotos.js';
import { TIPOS_IMAGEN, prepararAvatar, validarArchivoImagen } from '../lib/imagen.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { inicialDe } from '../lib/utils.js';

export default function SeccionFoto() {
  const { user, perfil } = useAuth();
  const { foto, recargarFoto } = usePerfil();
  const confirmar = useConfirmar();
  const toast = useToast();
  const archivo = useRef(null); // el <input type="file">, que está oculto
  const [ocupado, setOcupado] = useState(false);
  const [err, setErr] = useState('');

  // Elegir la foto → revisarla → recortarla y achicarla → preguntar → subirla → mostrarla.
  const elegir = async e => {
    const file = e.target.files[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    const problema = validarArchivoImagen(file);
    setErr(problema);
    if (problema) return;
    setOcupado(true);
    let blob = null;
    try {
      blob = await prepararAvatar(file);
    } catch {
      setErr('No pudimos leer esa imagen. Prueba con otra.');
    }
    // Se muestra cómo queda y se pregunta antes de guardarla.
    const vista = blob && URL.createObjectURL(blob);
    if (blob && (await confirmar(PREGUNTA.foto(vista, !!foto))))
      try {
        await subirFoto(user.id, blob);
        await recargarFoto();
        toast(LISTO.foto());
      } catch (error) {
        setErr(traducirError(error));
      }
    if (vista) URL.revokeObjectURL(vista);
    setOcupado(false);
  };

  // Borra la foto, después de preguntar.
  const quitar = async () => {
    if (!(await confirmar(PREGUNTA.quitarFoto()))) return;
    setErr('');
    setOcupado(true);
    try {
      await quitarFoto(user.id);
      await recargarFoto();
      toast(LISTO.quitarFoto());
    } catch (error) {
      setErr(traducirError(error));
    }
    setOcupado(false);
  };

  return (
    <div className="pf-foto" id="pfFoto">
      <Avatar foto={foto} inicial={inicialDe(perfil?.nombre || user.email)} />
      <div>
        <b>Tu foto</b> <span className="muted">(opcional)</span>
        <div className="pf-foto-acc">
          <button
            type="button"
            className="btn p s"
            id="fotoElegir"
            disabled={ocupado}
            onClick={() => archivo.current.click()}
          >
            {ocupado ? 'Un momento…' : foto ? 'Cambiar foto' : 'Agregar foto'}
          </button>
          {foto && (
            <button
              type="button"
              className="btn s d"
              id="fotoQuitar"
              disabled={ocupado}
              onClick={quitar}
            >
              Quitar
            </button>
          )}
        </div>
        <input
          ref={archivo}
          type="file"
          id="fotoArchivo"
          accept={TIPOS_IMAGEN.join(',')}
          aria-label="Elegir tu foto"
          hidden
          onChange={elegir}
        />
        <small className="ayuda">
          Solo la ven tú y el personal de la estación. No es pública. JPG, PNG o WEBP.
        </small>
        <span className="err" role="alert">
          {err}
        </span>
      </div>
    </div>
  );
}
