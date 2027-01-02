/*
 * CÓDIGOS QUE NO SE CORTAN: busca dentro de un texto los códigos con guion (LCV-AB12-CD34, WEB-120,
 * LCC-000001) y los envuelve en <span class="cod-txt">. En el CSS esa clase hace que el código baje
 * ENTERO al renglón siguiente en vez de partirse justo en el guion («LCV-» arriba y «AB12-CD34» abajo).
 */

/** Un código: de 2 a 4 letras mayúsculas y uno o más grupos «-ALGO» (letras mayúsculas o números),
 *  con sus paréntesis si los tiene (para que «(» no quede solo al final del renglón).
 *  No toma palabras comunes con guion («Mini-Mercado») ni viscosidades de aceite («10W-40»). */
const CODIGO = /(\(?\b[A-Z]{2,4}(?:-[A-Z0-9]+)+\b\)?)/;

/** Muestra el texto igual que siempre, pero con cada código protegido. */
export default function SinCortarCodigos({ texto }) {
  // split() con un grupo entre paréntesis deja los códigos en las posiciones impares del resultado.
  return String(texto ?? '')
    .split(CODIGO)
    .map((parte, i) =>
      i % 2 ? (
        <span className="cod-txt" key={i}>
          {parte}
        </span>
      ) : (
        parte
      )
    );
}
