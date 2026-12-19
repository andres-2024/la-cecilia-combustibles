// Textos fijos de la página que se usan en más de un lugar (la sección y el buscador).
// Al cambiarlos acá se actualizan en los dos.

/** Sección «Nosotros»: historia, visión y valores. */
export const NOSOTROS = [
  {
    titulo: 'Nuestra historia',
    texto:
      'Empezamos como una estación de barrio y crecimos junto a nuestros clientes. (Reemplaza este texto con la biografía real de la empresa.)'
  },
  {
    titulo: 'Visión',
    texto:
      'Ser la estación de confianza de la zona, con atención rápida y tecnología al servicio del cliente.'
  },
  { titulo: 'Valores', texto: 'Confianza, rapidez y trato cercano.' }
];

/** Enlace del botón de una promoción: el cargado en el panel si es válido; si no, la sección de promociones. */
export const enlacePromo = s =>
  /^(#[a-z0-9-]{1,40}|https:\/\/\S+)$/i.test(s.enlace || '') ? s.enlace : '#promos';
