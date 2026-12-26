// Reglas de los datos: las usan el build y el panel antes de publicar.
import { ESTADOS } from './pedido.js';

export function revisarProducto(id, p) {
  const errores = [];
  const variantes = p.variantes ?? [];
  if (!p.nombre?.trim()) errores.push('falta el nombre');
  if (!p.categoria?.trim()) errores.push('falta la categoría');
  if (!Number.isFinite(p.precio) || p.precio <= 0) errores.push('el precio debe ser un número mayor que 0');
  if (!Object.hasOwn(ESTADOS, p.disponibilidad)) errores.push(`disponibilidad debe ser: ${Object.keys(ESTADOS).join(', ')}`);
  if (variantes.some(v => typeof v !== 'string' || !v.trim())) errores.push('hay una variante vacía');
  if (new Set(variantes).size !== variantes.length) errores.push('hay variantes repetidas');
  return errores.map(e => `${id}: ${e}`);
}

export function revisarNegocio(n) {
  const errores = [];
  if (!n.nombre?.trim()) errores.push('negocio: falta el nombre');
  if (n.whatsapp && !/^\d{11,15}$/.test(n.whatsapp)) {
    errores.push('negocio: WhatsApp va con clave de país y solo dígitos (México: 52 y los 10 dígitos)');
  }
  for (const red of ['instagram', 'facebook']) {
    if (n[red] && !new RegExp(`^https://(www\\.)?${red}\\.com/.+`).test(n[red])) {
      errores.push(`negocio: el enlace debe empezar con https://www.${red}.com/`);
    }
  }
  if (n.grupo_whatsapp && !/^https:\/\/chat\.whatsapp\.com\/\w+$/.test(n.grupo_whatsapp)) {
    errores.push('negocio: el grupo debe empezar con https://chat.whatsapp.com/');
  }
  for (const { nombre, punto } of n.lugares ?? []) {
    if (!nombre?.trim() || !/^-?\d{1,2}\.\d+,-?\d{1,3}\.\d+$/.test(punto)) {
      errores.push('negocio: cada lugar lleva nombre y punto. Ejemplo: 20.9365577,-97.5552738');
    }
  }
  if (n.tianguis_fecha && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(n.tianguis_fecha)) {
    errores.push('negocio: la fecha del tianguis va como 2027-01-02T18:00');
  }
  for (const campo of ['lealtad_sellos', 'lealtad_minimo', 'lealtad_descuento']) {
    if (!Number.isInteger(n[campo]) || n[campo] < 1) errores.push(`negocio: ${campo} debe ser un número entero mayor que 0`);
  }
  if ((n.claves_sello ?? []).some(c => !/^[\w-]{87}$/.test(c))) errores.push('negocio: hay una clave de sellos mal copiada');
  return errores;
}

export const revisar = ({ negocio, productos }) =>
  [...revisarNegocio(negocio), ...productos.flatMap(p => revisarProducto(p.nombre || p.id, p))];
