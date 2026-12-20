// Textos fijos de la página que se usan en más de un lugar (la sección y el buscador).
// Al cambiarlos acá se actualizan en los dos.

/** Frase que acompaña el título de la sección «Nosotros». */
export const NOSOTROS_FRASE = 'Somos los dueños y te atendemos nosotros, como siempre.';

/** Sección «Nosotros»: historia, visión y valores. */
export const NOSOTROS = [
  {
    titulo: 'Nuestra historia',
    texto:
      'La Cecilia está en un pueblo donde nos conocemos todos. Sabemos quién sale temprano a trabajar, quién pasa con los chicos a la vuelta de la escuela y quién viene a cargar y se queda un rato conversando. Así crecimos: con vecinos que primero fueron clientes y hoy son amigos.'
  },
  {
    titulo: 'Visión',
    texto:
      'Queremos seguir siendo la estación donde te saludan por tu nombre. La que te da una mano cuando algo no anda y te recibe con el mismo cariño si vienes todos los días o si estás de paso.'
  },
  {
    titulo: 'Valores',
    texto:
      'Cumplir con la palabra, hablar claro y tratar a cada persona como nos gusta que nos traten. Y tener siempre un minuto para preguntarte cómo estás.'
  }
];

/** Enlace del botón de una promoción: el cargado en el panel si es válido; si no, la sección de promociones. */
export const enlacePromo = s =>
  /^(#[a-z0-9-]{1,40}|https:\/\/\S+)$/i.test(s.enlace || '') ? s.enlace : '#promos';
