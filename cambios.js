// Los cambios del panel se guardan aparte de los datos y campo por campo:
// así dos personas pueden editar a la vez sin borrarse lo que hizo la otra.
export const CLAVE_PRACTICA = 'shalom-panel-practica';
export const sinCambios = () => ({ productos: {}, negocio: {}, clientas: {} });

export const ordenar = productos =>
  productos.sort((a, b) => b.novedad - a.novedad || a.nombre.localeCompare(b.nombre, 'es'));

// Cada cambio es un objeto con los campos nuevos, o null si se borró.
function mezclar(lista, cambios, campoObligatorio) {
  const mapa = new Map(lista.map(x => [x.id, x]));
  for (const [id, cambio] of Object.entries(cambios)) {
    if (!cambio) mapa.delete(id);
    // Si la otra persona ya lo borró, un cambio parcial no lo revive incompleto.
    else if (mapa.has(id) || cambio[campoObligatorio]) mapa.set(id, { ...mapa.get(id), ...cambio, id });
  }
  return [...mapa.values()];
}

export const aplicar = (datos, cambios) => ({
  negocio: { ...datos.negocio, ...cambios.negocio },
  productos: ordenar(mezclar(datos.productos, cambios.productos, 'nombre')),
  clientas: mezclar(datos.clientas, cambios.clientas, 'foto'),
});

export const fotosDe = ({ productos, clientas }) =>
  new Set([...productos.flatMap(p => p.fotos.flatMap(f => [f.chica, f.grande])), ...clientas.map(c => c.foto)]);

export function idNuevo(nombre, usados) {
  const base = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'producto';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
  return id;
}

// Borrador del modo práctica: las fotos nuevas viven dentro del mismo texto.
export function conBorrador(texto, { cambios, fotos = {} }) {
  if (!cambios) return texto;
  let nuevo = JSON.stringify(aplicar(JSON.parse(texto), cambios));
  for (const [ruta, imagen] of Object.entries(fotos)) nuevo = nuevo.replaceAll(`"${ruta}"`, `"${imagen}"`);
  return nuevo;
}
