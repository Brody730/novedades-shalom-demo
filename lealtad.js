// Tarjeta de lealtad sin servidor: el teléfono del puesto firma cada sello y el del cliente
// lo comprueba con la clave pública. No pide cuenta, teléfono ni ningún dato personal.
// shortcut: un sello se puede abrir en más de un teléfono mientras está vigente; pasar a un servidor si alguien abusa.
export const VIGENCIA = 5 * 60 * 1000;
const CURVA = { name: 'ECDSA', namedCurve: 'P-256' };
const FIRMA = { name: 'ECDSA', hash: 'SHA-256' };

const aTexto = bytes =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const aBytes = texto =>
  Uint8Array.from(atob(texto.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));

export async function crearLlaves() {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(CURVA, true, ['sign', 'verify']);
  return {
    publica: aTexto(await crypto.subtle.exportKey('raw', publicKey)),
    privada: aTexto(await crypto.subtle.exportKey('pkcs8', privateKey)),
  };
}

// tipo: 's' da un sello, 'c' canjea el descuento.
export async function firmar(privada, tipo, ahora = Date.now()) {
  const llave = await crypto.subtle.importKey('pkcs8', aBytes(privada), CURVA, false, ['sign']);
  const cuerpo = `${tipo}.${Math.floor(ahora / 1000).toString(36)}.${aTexto(crypto.getRandomValues(new Uint8Array(6)))}`;
  return `${cuerpo}.${aTexto(await crypto.subtle.sign(FIRMA, llave, new TextEncoder().encode(cuerpo)))}`;
}

export async function validar(codigo, claves, ahora = Date.now()) {
  const partes = codigo.match(/^(([sc])\.([0-9a-z]{1,9})\.([\w-]{8}))\.([\w-]{86})$/);
  if (!partes) return { error: 'invalido' };
  const [, cuerpo, tipo, segundos, id, firma] = partes;
  for (const clave of claves) {
    try {
      const llave = await crypto.subtle.importKey('raw', aBytes(clave), CURVA, false, ['verify']);
      if (!await crypto.subtle.verify(FIRMA, llave, aBytes(firma), new TextEncoder().encode(cuerpo))) continue;
    } catch {
      continue; // una clave mal copiada no debe anular las demás
    }
    return Math.abs(ahora - parseInt(segundos, 36) * 1000) > VIGENCIA ? { error: 'vencido' } : { tipo, id };
  }
  return { error: 'invalido' };
}

export const TARJETA_NUEVA = { sellos: [], completas: 0, usados: [] };

export function aplicarSello(tarjeta, { tipo, id }, total, ahora = Date.now()) {
  if (tarjeta.usados.includes(id)) return { tarjeta, resultado: 'repetido' };
  const usados = [...tarjeta.usados, id].slice(-60);
  if (tipo === 'c') {
    if (tarjeta.sellos.length < total) return { tarjeta, resultado: 'faltan' };
    return { tarjeta: { sellos: [], completas: tarjeta.completas + 1, usados }, resultado: 'canje' };
  }
  if (tarjeta.sellos.length >= total) return { tarjeta, resultado: 'llena' };
  const sellos = [...tarjeta.sellos, ahora];
  return { tarjeta: { ...tarjeta, sellos, usados }, resultado: sellos.length === total ? 'premio' : 'sello' };
}
