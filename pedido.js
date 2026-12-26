// Reglas del pedido, sin tocar la página: las usan app.js, build.mjs y las pruebas.

export const ESTADOS = {
  disponible: 'Disponible',
  por_confirmar: 'Disponibilidad por confirmar',
  agotado: 'Agotado',
};

export const dinero = n =>
  n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', trailingZeroDisplay: 'stripIfInteger' });

export const titulo = l => (l.variante ? `${l.nombre} (${l.variante})` : l.nombre);

export const total = lineas => lineas.reduce((suma, l) => suma + l.precio * l.cantidad, 0);

export const piezas = lineas => lineas.reduce((suma, l) => suma + l.cantidad, 0);

export function cambiar(lineas, { id, nombre, precio }, variante, delta) {
  const esta = l => l.id === id && l.variante === variante;
  const base = lineas.some(esta) ? lineas : [...lineas, { id, nombre, variante, precio, cantidad: 0 }];
  return base.map(l => (esta(l) ? { ...l, cantidad: l.cantidad + delta } : l)).filter(l => l.cantidad > 0);
}

// Un pedido guardado puede tener precios viejos o productos que ya se agotaron.
export function conciliar(lineas, productos) {
  const avisos = [];
  const vigentes = lineas.flatMap(l => {
    const p = productos.find(p => p.id === l.id);
    const varianteValida = p && (l.variante ? p.variantes.includes(l.variante) : p.variantes.length === 0);
    if (!varianteValida || p.disponibilidad === 'agotado') {
      avisos.push(`${titulo(l)} ya no está disponible. Lo quitamos de tu pedido.`);
      return [];
    }
    if (p.precio !== l.precio) avisos.push(`${p.nombre} cambió de ${dinero(l.precio)} a ${dinero(p.precio)}.`);
    return [{ ...l, nombre: p.nombre, precio: p.precio }];
  });
  return { lineas: vigentes, avisos };
}

// Sin 0/O ni 1/I/L, para que el folio se pueda dictar sin confusiones.
const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const nuevoFolio = () =>
  'SH-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), n => LETRAS[n % LETRAS.length]).join('');

export function mensaje(negocio, { folio, lineas, nota, dedicatoria }) {
  const hayRegalo = lineas.some(l => l.regalo);
  return [
    `Hola, ${negocio.nombre}. Quiero hacer este pedido:`,
    `Folio: ${folio}`,
    '',
    ...lineas.map(l => `• ${l.cantidad} × ${titulo(l)}: ${dinero(l.precio * l.cantidad)} (${dinero(l.precio)} c/u)${l.regalo ? ' 🎁' : ''}`),
    '',
    `Total estimado: ${dinero(total(lineas))}${hayRegalo ? ' (sin envoltura)' : ''}`,
    ...(hayRegalo ? ['Envolver para regalo: lo marcado con 🎁'] : []),
    ...(hayRegalo && dedicatoria?.trim() ? [`Dedicatoria: ${dedicatoria.trim()}`] : []),
    ...(nota?.trim() ? [`Nota: ${nota.trim()}`] : []),
    '',
    '¿Me confirman disponibilidad, total y cómo recibirlo?',
  ].join('\n');
}

// Sin número configurado, WhatsApp deja elegir el contacto: sirve para probar.
export const enlaceWhatsApp = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

export const esVistaPrevia = ({ negocio, productos }) =>
  !negocio.whatsapp || !negocio.quienes_somos || negocio.por_confirmar.length > 0 || productos.some(p => p.ejemplo);

// La hora del tianguis es la del centro de México, que ya no cambia de horario (UTC-6).
export function cuentaRegresiva(fecha, ahora = Date.now()) {
  const inicio = Date.parse(`${fecha}:00-06:00`);
  if (Number.isNaN(inicio)) return { estado: 'sin_fecha' };
  const s = Math.floor((inicio - ahora) / 1000);
  if (s > 0) {
    return { estado: 'falta', dias: Math.floor(s / 86400), horas: Math.floor(s / 3600) % 24, minutos: Math.floor(s / 60) % 60, segundos: s % 60 };
  }
  const dia = t => new Date(t - 6 * 3600e3).toISOString().slice(0, 10);
  return { estado: dia(inicio) === dia(ahora) ? 'hoy' : 'sin_fecha' };
}

export const pendientes = ({ negocio, productos }) =>
  [
    !negocio.whatsapp && 'número de WhatsApp',
    productos.some(p => p.ejemplo) && 'productos y precios reales',
    !negocio.quienes_somos && 'texto de Quiénes somos',
    !negocio.ubicacion && 'ubicación del tianguis',
    !negocio.horario && 'días y horario',
    !negocio.tianguis_fecha && 'fecha del próximo tianguis',
    !negocio.envoltura && 'costo de la envoltura',
    !negocio.entrega && 'cómo se aparta, paga y entrega',
    !negocio.instagram && 'Instagram',
    !negocio.facebook && 'Facebook',
    ...negocio.por_confirmar,
  ].filter(Boolean);
