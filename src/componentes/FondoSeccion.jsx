/**
 * Foto de fondo de una sección del sitio, suave y desvanecida hacia abajo. La usan el catálogo y
 * la vista previa del panel, así lo que se ve al elegirla es lo mismo que ven los clientes.
 * El contenedor necesita la clase "con-foto". Cuánto se nota cada intensidad está en styles.css
 * («Foto de fondo de las secciones»).
 */
export default function FondoSeccion({ url, intensidad = 'suave' }) {
  return (
    <div className={`sec-foto ${intensidad}`} aria-hidden="true">
      <img src={url} alt="" loading="lazy" decoding="async" />
    </div>
  );
}
