import { resaltar } from '../lib/buscador.js';

/** Texto con las palabras buscadas resaltadas. Sin palabras, muestra el texto tal cual. */
export default function Resaltado({ texto, terminos }) {
  if (!terminos?.length) return texto;
  return resaltar(texto, terminos).map((x, i) =>
    x.marca ? <mark key={i}>{x.texto}</mark> : x.texto
  );
}
