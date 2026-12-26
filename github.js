// Publica los cambios del panel en el repositorio de la página. GitHub la actualiza solo.
import { aplicar, fotosDe } from './cambios.js';
import { revisar } from './revisar.js';

async function pedir(llave, ruta, { cuerpo, ...opciones } = {}) {
  const respuesta = await fetch(`https://api.github.com/repos/${ruta}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${llave}`, Accept: 'application/vnd.github+json' },
    ...(cuerpo && { method: 'POST', body: JSON.stringify(cuerpo) }),
    ...opciones,
  });
  if (!respuesta.ok) throw Object.assign(new Error(`GitHub respondió ${respuesta.status}`), { estado: respuesta.status });
  return respuesta.json();
}

const deBase64 = texto => new TextDecoder().decode(Uint8Array.from(atob(texto.replace(/\s/g, '')), c => c.charCodeAt(0)));

// archivos: { ruta: textoEnBase64 }. Todo entra en un solo commit: o se publica completo o no cambia nada.
export async function publicar({ llave, repo, rama = 'main', cambios, archivos = {}, mensaje }) {
  const subidos = {};
  for (let intento = 1; ; intento++) {
    const { object: { sha: anterior } } = await pedir(llave, `${repo}/git/ref/heads/${rama}`);
    const { tree: arbol } = await pedir(llave, `${repo}/git/commits/${anterior}`);
    const { tree: lista } = await pedir(llave, `${repo}/git/trees/${arbol.sha}`);
    const blob = await pedir(llave, `${repo}/git/blobs/${lista.find(x => x.path === 'datos.json').sha}`);
    const actuales = JSON.parse(deBase64(blob.content));
    const datos = aplicar(actuales, cambios);
    const errores = revisar(datos);
    if (errores.length) throw new Error(errores.join('. '));

    const usadas = fotosDe(datos);
    const cambiosDeArbol = [{ path: 'datos.json', mode: '100644', type: 'blob', content: JSON.stringify(datos) }];
    for (const [ruta, contenido] of Object.entries(archivos)) {
      if (ruta.startsWith('fotos/') && !usadas.has(ruta)) continue;
      subidos[ruta] ??= (await pedir(llave, `${repo}/git/blobs`, { cuerpo: { content: contenido, encoding: 'base64' } })).sha;
      cambiosDeArbol.push({ path: ruta, mode: '100644', type: 'blob', sha: subidos[ruta] });
    }
    for (const ruta of fotosDe(actuales)) {
      if (!usadas.has(ruta)) cambiosDeArbol.push({ path: ruta, mode: '100644', type: 'blob', sha: null });
    }
    const nuevo = await pedir(llave, `${repo}/git/trees`, { cuerpo: { base_tree: arbol.sha, tree: cambiosDeArbol } });
    const commit = await pedir(llave, `${repo}/git/commits`, { cuerpo: { message: mensaje, tree: nuevo.sha, parents: [anterior] } });
    try {
      await pedir(llave, `${repo}/git/refs/heads/${rama}`, { method: 'PATCH', cuerpo: { sha: commit.sha } });
      return datos;
    } catch (error) {
      // 422: alguien más publicó mientras tanto. Se vuelve a leer y se mezclan los dos cambios.
      if (error.estado !== 422 || intento === 3) throw error;
    }
  }
}

// La llave de GitHub se guarda cifrada con la clave del panel. La clave la genera la página
// porque el archivo cifrado es público: una clave corta se podría adivinar.
const VUELTAS = 800_000;
const SILABAS = [...'bcdfgjlmnprstvyz'].flatMap(c => [...'aeiou'].map(v => c + v));
const aBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const aBytes = texto => Uint8Array.from(atob(texto), c => c.charCodeAt(0));

export function claveNueva() {
  const limite = 256 - (256 % SILABAS.length);
  const silabas = [];
  while (silabas.length < 8) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < limite) silabas.push(SILABAS[n % SILABAS.length]);
  }
  return silabas.join('').match(/.{4}/g).join('-');
}

async function derivar(clave, sal, vueltas) {
  const limpia = clave.toLowerCase().replace(/[^a-z]/g, '');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(limpia), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: vueltas }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function cifrar(texto, clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const llave = await derivar(clave, sal, VUELTAS);
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, new TextEncoder().encode(texto));
  return { vueltas: VUELTAS, sal: aBase64(sal), iv: aBase64(iv), datos: aBase64(datos) };
}

export async function descifrar({ vueltas, sal, iv, datos }, clave) {
  const llave = await derivar(clave, aBytes(sal), vueltas);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: aBytes(iv) }, llave, aBytes(datos)));
}

export async function guardarAcceso({ llave, repo, caja }) {
  const ruta = `${repo}/contents/acceso.json`;
  const anterior = await pedir(llave, ruta).catch(error => {
    if (error.estado === 404) return {};
    throw error;
  });
  await pedir(llave, ruta, {
    method: 'PUT',
    cuerpo: { message: 'Clave nueva del panel', content: btoa(JSON.stringify(caja)), sha: anterior.sha },
  });
}
