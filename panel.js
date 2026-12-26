import { ESTADOS, dinero } from './pedido.js';
import { CLAVE_PRACTICA, aplicar, idNuevo, sinCambios } from './cambios.js';
import { cifrar, claveNueva, descifrar, guardarAcceso, publicar } from './github.js';
import { crearLlaves } from './lealtad.js';
import { revisarNegocio, revisarProducto } from './revisar.js';

// Repositorio donde vive la página publicada. Cambiarlo si se pasa a la cuenta de Shalom.
const REPO = 'Brody730/novedades-shalom-demo';

const $ = s => document.querySelector(s);
const crear = (etiqueta, propiedades, ...hijos) => {
  const nodo = Object.assign(document.createElement(etiqueta), propiedades);
  nodo.append(...hijos);
  return nodo;
};

let practica;
let llave;
let base;
let borrador;
let editando;

const claveBorrador = () => (practica ? CLAVE_PRACTICA : 'shalom-panel-borrador');
const vista = () => aplicar(base, borrador.cambios);
const verFoto = ruta => borrador.fotos[ruta] ?? ruta;
const cuantos = () => Object.values(borrador.cambios).reduce((n, grupo) => n + Object.keys(grupo).length, 0);

function guardarBorrador() {
  try {
    localStorage.setItem(claveBorrador(), JSON.stringify(borrador));
  } catch {
    decir(practica
      ? 'Ya no caben más fotos en la práctica. Toca Descartar para empezar de nuevo.'
      : 'Este teléfono ya no puede guardar más fotos pendientes. Publica lo que llevas antes de cerrar.');
    return;
  }
  decir('');
}

// Entrar

async function abrir(modo) {
  practica = modo === 'practica';
  const respuesta = await fetch(`datos.json?${Date.now()}`, { cache: 'no-store' });
  if (!respuesta.ok) throw new Error('No se pudieron cargar los productos');
  base = await respuesta.json();
  try { borrador = JSON.parse(localStorage.getItem(claveBorrador())); } catch {}
  borrador ??= { cambios: sinCambios(), fotos: {} };
  $('#entrar').hidden = true;
  $('#trabajo').hidden = false;
  $('#modo').hidden = !practica;
  $('#publicar').textContent = practica ? 'Ver cómo queda' : 'Publicar';
  mostrar('productos');
  pintar();
}

$('#form-entrar').addEventListener('submit', async e => {
  e.preventDefault();
  const boton = e.submitter;
  boton.disabled = true;
  $('#entrar-error').textContent = '';
  try {
    const respuesta = await fetch(`acceso.json?${Date.now()}`, { cache: 'no-store' });
    if (!respuesta.ok) throw new Error('El panel todavía no tiene clave. Mientras, puedes practicar.');
    const caja = await respuesta.json();
    llave = await descifrar(caja, $('#clave').value).catch(() => { throw new Error('Esa clave no es. Revisa cómo la escribiste.'); });
    await abrir('real');
  } catch (error) {
    $('#entrar-error').textContent = error.message;
  }
  boton.disabled = false;
});
$('#practicar').addEventListener('click', () => abrir('practica').catch(error => { $('#entrar-error').textContent = error.message; }));

if (location.hash === '#preparar') {
  $('#entrar').hidden = true;
  $('#preparar').hidden = false;
  $('#nombre-repo').textContent = REPO.split('/')[1];
  $('#crear-llave').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
    name: 'Panel de Novedades Shalom', target_name: REPO.split('/')[0], expires_in: '366', contents: 'write',
  })}`;
}

$('#form-preparar').addEventListener('submit', async e => {
  e.preventDefault();
  const nueva = $('#llave').value.trim();
  const estado = $('#preparar-estado');
  // Las llaves clásicas (ghp_) abren toda la cuenta; aquí solo se acepta una limitada a este repositorio.
  if (!/^github_pat_\w+$/.test(nueva)) {
    estado.textContent = 'Esa llave no sirve. Debe empezar con github_pat_.';
    return;
  }
  e.submitter.disabled = true;
  estado.textContent = 'Creando la clave…';
  try {
    const clave = claveNueva();
    await guardarAcceso({ llave: nueva, repo: REPO, caja: await cifrar(nueva, clave) });
    $('#llave').value = '';
    estado.replaceChildren('La clave del panel es ', crear('b', { textContent: clave }),
      '. Guárdala y mándasela solo a quien va a editar: no se puede volver a ver. Funciona en uno o dos minutos.');
  } catch (error) {
    estado.textContent = `No se pudo: ${error.message}. Revisa que la llave tenga permiso de escribir en ese repositorio.`;
    e.submitter.disabled = false;
  }
});

// Pantallas

function mostrar(nombre) {
  for (const boton of document.querySelectorAll('[data-vista]')) {
    boton.setAttribute('aria-pressed', boton.dataset.vista === nombre);
    $(`#vista-${boton.dataset.vista}`).hidden = boton.dataset.vista !== nombre;
  }
}
for (const boton of document.querySelectorAll('[data-vista]')) boton.addEventListener('click', () => mostrar(boton.dataset.vista));

function pintar() {
  pintarProductos();
  pintarNegocio();
  pintarClientas();
  pintarBarra();
}

let mensajeBarra = '';
function decir(texto) {
  mensajeBarra = texto;
  pintarBarra();
}

function pintarBarra() {
  const n = cuantos();
  $('#barra').hidden = !n && !mensajeBarra;
  $('#publicar').hidden = $('#descartar').hidden = !n;
  $('#barra-texto').textContent = mensajeBarra || `Tienes ${n} ${n === 1 ? 'cambio' : 'cambios'} sin publicar.`;
}

function cambiar(grupo, id, cambio) {
  const cambios = borrador.cambios[grupo];
  const enBase = base[grupo].some(x => x.id === id);
  if (cambio) cambios[id] = { ...cambios[id], ...cambio };
  else if (enBase) cambios[id] = null;
  else delete cambios[id];
  guardarBorrador();
  pintar();
}

function cambiarNegocio(campo, valor) {
  borrador.cambios.negocio[campo] = valor;
  guardarBorrador();
  pintarRevision(); // sin repintar los campos, para no quitarle el lugar a quien está escribiendo
}

// Productos

function estados(nombre, actual, alCambiar) {
  const textos = { ...ESTADOS, por_confirmar: 'Por confirmar' };
  return Object.entries(textos).map(([valor, texto]) => {
    const campo = crear('input', { type: 'radio', name: nombre, value: valor, checked: valor === actual });
    campo.addEventListener('change', () => alCambiar?.(valor));
    return crear('label', {}, campo, crear('span', { textContent: texto }));
  });
}

function miniatura(p) {
  return p.fotos.length
    ? crear('img', { src: verFoto(p.fotos[0].chica), alt: '', loading: 'lazy' })
    : crear('span', { className: 'sin-foto', textContent: 'Sin foto' });
}

function pintarProductos() {
  const { productos } = vista();
  const limpio = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const busqueda = limpio($('#filtro').value.trim());
  const lista = productos.filter(p => limpio(`${p.nombre} ${p.categoria}`).includes(busqueda));
  const agotados = productos.filter(p => p.disponibilidad === 'agotado').length;
  $('#conteo').textContent = `${productos.length} productos, ${agotados} ${agotados === 1 ? 'agotado' : 'agotados'}`;
  const enfocado = document.activeElement?.closest('.estados input');
  $('#lista').replaceChildren(...lista.map(p => {
    const editar = crear('button', { className: 'boton borde', textContent: 'Editar' });
    editar.setAttribute('aria-label', `Editar ${p.nombre}`);
    editar.addEventListener('click', () => abrirEditor(p));
    const opciones = crear('div', { className: 'estados' }, ...estados(`e-${p.id}`, p.disponibilidad,
      disponibilidad => cambiar('productos', p.id, { disponibilidad })));
    opciones.setAttribute('role', 'radiogroup');
    opciones.setAttribute('aria-label', `Disponibilidad de ${p.nombre}`);
    return crear('div', { className: `fila-producto ${p.id in borrador.cambios.productos ? 'cambiado' : ''}` }, miniatura(p),
      crear('div', {}, crear('b', { textContent: p.nombre }), `${dinero(p.precio)}, ${p.categoria}`), editar, opciones);
  }));
  if (enfocado) $(`#lista [name="${enfocado.name}"]:checked`)?.focus();
}
$('#filtro').addEventListener('input', pintarProductos);

function abrirEditor(p) {
  const nuevo = !p;
  p ??= { nombre: '', precio: '', categoria: '', descripcion: '', detalles: [], variantes: [], fotos: [], disponibilidad: 'disponible', novedad: true, envuelve: false, ejemplo: false };
  editando = { id: p.id, nuevo, fotos: [...p.fotos], imagenes: {} };
  const campos = $('#form-producto').elements;
  for (const campo of ['nombre', 'precio', 'categoria', 'descripcion']) campos[campo].value = p[campo];
  for (const campo of ['detalles', 'variantes']) campos[campo].value = p[campo].join('\n');
  for (const campo of ['novedad', 'envuelve']) campos[campo].checked = p[campo];
  $('#editar-titulo').textContent = nuevo ? 'Producto nuevo' : 'Editar producto';
  $('#categorias').replaceChildren(...[...new Set(vista().productos.map(x => x.categoria))].map(value => crear('option', { value })));
  $('#estado-producto').replaceChildren(...estados('disponibilidad', p.disponibilidad));
  $('#producto-error').textContent = '';
  $('#borrar').hidden = nuevo;
  $('#borrar').textContent = 'Borrar producto';
  pintarFotos();
  $('#editar').showModal();
  $('#editar').scrollTop = 0;
}
$('#nuevo').addEventListener('click', () => abrirEditor());
$('#cancelar').addEventListener('click', () => $('#editar').close());

function pintarFotos() {
  $('#fotos').replaceChildren(...editando.fotos.map((f, i) => {
    const quitar = crear('button', { type: 'button', textContent: '×' });
    quitar.setAttribute('aria-label', `Quitar foto ${i + 1}`);
    quitar.addEventListener('click', () => { editando.fotos.splice(i, 1); pintarFotos(); });
    return crear('figure', {}, crear('img', { src: editando.imagenes[f.chica] ?? verFoto(f.chica), alt: `Foto ${i + 1}` }), quitar,
      crear('figcaption', { textContent: f.mano ? 'En la mano' : i ? '' : 'Portada' }));
  }));
}

// JPEG y no WebP: el iPhone no sabe crear WebP. Redibujar también borra la ubicación GPS de la foto.
async function reducir(archivo, ancho) {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
    .catch(() => { throw new Error('No se pudo abrir esa foto. Prueba con otra o tómala de nuevo.'); });
  const escala = Math.min(1, ancho / imagen.width, ancho * 1.5 / imagen.height);
  const lienzo = crear('canvas', { width: Math.round(imagen.width * escala), height: Math.round(imagen.height * escala) });
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL('image/jpeg', .8);
}

const sello = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

async function agregarFotos(campo, mano) {
  const error = $('#producto-error');
  error.textContent = 'Preparando fotos…';
  try {
    for (const archivo of campo.files) {
      const nombre = `fotos/panel-${sello()}`;
      const f = { chica: `${nombre}-500.jpg`, grande: `${nombre}-1100.jpg`, mano };
      editando.imagenes[f.chica] = await reducir(archivo, 500);
      editando.imagenes[f.grande] = await reducir(archivo, 1100);
      editando.fotos.push(f);
    }
    error.textContent = '';
  } catch (problema) {
    error.textContent = problema.message;
  }
  campo.value = '';
  pintarFotos();
}
$('#agregar-fotos').addEventListener('change', e => agregarFotos(e.target, false));
$('#agregar-mano').addEventListener('change', e => agregarFotos(e.target, true));

$('#form-producto').addEventListener('submit', e => {
  e.preventDefault();
  const campos = e.target.elements;
  const renglones = campo => [...new Set(campos[campo].value.split('\n').map(x => x.trim()).filter(Boolean))];
  const p = {
    nombre: campos.nombre.value.trim(),
    precio: Number(campos.precio.value),
    categoria: campos.categoria.value.trim(),
    descripcion: campos.descripcion.value.trim(),
    detalles: renglones('detalles'),
    variantes: renglones('variantes'),
    disponibilidad: campos.disponibilidad.value,
    novedad: campos.novedad.checked,
    envuelve: campos.envuelve.checked,
    fotos: editando.fotos,
    ejemplo: false,
  };
  const errores = revisarProducto('Falta algo', p);
  if (errores.length) {
    $('#producto-error').textContent = errores.join('. ');
    return;
  }
  for (const f of p.fotos) for (const ruta of [f.chica, f.grande]) if (editando.imagenes[ruta]) borrador.fotos[ruta] = editando.imagenes[ruta];
  cambiar('productos', editando.id ?? idNuevo(p.nombre, new Set(vista().productos.map(x => x.id))), p);
  $('#editar').close();
});

$('#borrar').addEventListener('click', e => {
  if (e.target.textContent !== '¿Seguro? Toca otra vez') {
    e.target.textContent = '¿Seguro? Toca otra vez';
    return;
  }
  cambiar('productos', editando.id, null);
  $('#editar').close();
});

// Negocio

const CAMPOS = [
  ['whatsapp', 'WhatsApp que recibe los pedidos', 'tel', 'Los 10 dígitos. Aquí llegan todos los pedidos: revísalo dos veces.'],
  ['tianguis_fecha', 'Próximo tianguis', 'datetime-local', 'Enciende la cuenta regresiva. Cuando pasa la fecha, se quita sola.'],
  ['horario', 'Días y horario', 'text'],
  ['entrega', 'Cómo se aparta, paga y entrega', 'textarea'],
  ['envoltura', 'Costo de envolver un regalo', 'text', 'Ejemplo: Envoltura desde $10, según el tamaño.'],
  ['quienes_somos', 'Quiénes somos', 'textarea'],
  ['ubicacion', 'Dónde estamos', 'textarea'],
  ['grupo_whatsapp', 'Enlace del grupo de WhatsApp', 'url'],
  ['facebook', 'Enlace de Facebook', 'url'],
  ['instagram', 'Enlace de Instagram', 'url'],
  ['lealtad_sellos', 'Tarjeta: compras para llenarla', 'number'],
  ['lealtad_minimo', 'Tarjeta: compra mínima en pesos', 'number'],
  ['lealtad_descuento', 'Tarjeta: porcentaje de descuento', 'number'],
];

function pintarNegocio() {
  pintarRevision();
  pintarCampos();
}

function pintarRevision() {
  const { negocio } = vista();
  $('#confirmar').hidden = negocio.por_confirmar.length === 0;
  $('#confirmar').replaceChildren(crear('h2', { textContent: 'Falta que revisen' }),
    ...negocio.por_confirmar.map(dato => {
      const boton = crear('button', { className: 'boton', textContent: 'Ya está bien' });
      boton.addEventListener('click', () => cambiarNegocio('por_confirmar', vista().negocio.por_confirmar.filter(x => x !== dato)));
      return crear('div', {}, dato, boton);
    }));

  const mia = leerPuesto()?.publica;
  $('#telefonos').replaceChildren(...negocio.claves_sello.map(clave => {
    const quitar = crear('button', { className: 'quitar', textContent: 'Quitar' });
    quitar.addEventListener('click', () => cambiarNegocio('claves_sello', vista().negocio.claves_sello.filter(x => x !== clave)));
    return crear('div', {}, clave === mia ? 'Este teléfono' : `Teléfono con clave …${clave.slice(-5)}`, quitar);
  }));
  $('#autorizar').hidden = negocio.claves_sello.includes(mia);
}

function pintarCampos() {
  const { negocio } = vista();
  $('#campos').replaceChildren(...CAMPOS.map(([campo, etiqueta, tipo, ayuda = '']) => {
    const control = tipo === 'textarea' ? crear('textarea', { rows: 3 }) : crear('input', { type: tipo });
    control.value = campo === 'whatsapp' ? negocio.whatsapp.replace(/^52(?=\d{10}$)/, '') : negocio[campo];
    const nota = crear('small', { textContent: ayuda });
    control.addEventListener('change', () => {
      let valor = tipo === 'number' ? Number(control.value) : control.value.trim();
      if (campo === 'whatsapp') {
        valor = valor.replace(/\D/g, '');
        if (valor.length === 10) valor = `52${valor}`;
      }
      const errores = revisarNegocio({ ...vista().negocio, [campo]: valor });
      if (errores.length) {
        nota.textContent = campo === 'whatsapp' ? 'Escribe los 10 dígitos del número.' : errores[0].replace('negocio: ', '');
        nota.className = 'error';
        return;
      }
      nota.textContent = ayuda;
      nota.className = '';
      cambiarNegocio(campo, valor);
    });
    return crear('label', {}, etiqueta, control, nota);
  }));
}

function leerPuesto() {
  try { return JSON.parse(localStorage.getItem('shalom-puesto')); } catch { return null; }
}

$('#autorizar').addEventListener('click', async () => {
  let llaves = leerPuesto();
  if (!llaves) {
    llaves = await crearLlaves();
    localStorage.setItem('shalom-puesto', JSON.stringify(llaves));
  }
  cambiarNegocio('claves_sello', [...vista().negocio.claves_sello, llaves.publica]);
});

// Clientas

function pintarClientas() {
  $('#lista-clientas').replaceChildren(...vista().clientas.map(c => {
    const quitar = crear('button', { className: 'quitar', textContent: 'Quitar' });
    quitar.addEventListener('click', () => cambiar('clientas', c.id, null));
    return crear('figure', {}, crear('img', { src: verFoto(c.foto), alt: 'Clienta con su compra' }), crear('figcaption', { textContent: c.texto }), quitar);
  }));
}

$('#form-clienta').addEventListener('submit', async e => {
  e.preventDefault();
  const formulario = e.target;
  try {
    const foto = `fotos/clienta-${sello()}.jpg`;
    borrador.fotos[foto] = await reducir(formulario.elements.foto.files[0], 900);
    cambiar('clientas', foto.slice(6, -4), { foto, texto: formulario.elements.texto.value.trim() });
    formulario.reset();
  } catch (error) {
    decir(error.message);
  }
});

// Publicar

$('#descartar').addEventListener('click', e => {
  if (e.target.textContent !== '¿Seguro?') {
    e.target.textContent = '¿Seguro?';
    setTimeout(() => { e.target.textContent = 'Descartar'; }, 4000);
    return;
  }
  e.target.textContent = 'Descartar';
  borrador = { cambios: sinCambios(), fotos: {} };
  guardarBorrador();
  pintar();
});

$('#publicar').addEventListener('click', async e => {
  if (practica) {
    open('./?practica', '_blank');
    return;
  }
  e.target.disabled = true;
  decir('Publicando…');
  const n = cuantos();
  try {
    const archivos = Object.fromEntries(Object.entries(borrador.fotos).map(([ruta, imagen]) => [ruta, imagen.split(',')[1]]));
    base = await publicar({ llave, repo: REPO, cambios: borrador.cambios, archivos, mensaje: `Panel: ${n} ${n === 1 ? 'cambio' : 'cambios'}` });
    borrador = { cambios: sinCambios(), fotos: {} };
    guardarBorrador();
    pintar();
    comprobar(JSON.stringify(base));
  } catch (error) {
    decir(error.estado === 401
      ? 'La llave del panel ya venció. Hay que crear una clave nueva. Tus cambios siguen guardados aquí.'
      : `No se publicó: ${error.message}. Tus cambios siguen guardados aquí.`);
  }
  e.target.disabled = false;
});

async function comprobar(esperado) {
  decir('Guardado. La página se está actualizando, tarda uno o dos minutos…');
  for (let i = 0; i < 36; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const texto = await fetch(`datos.json?${Date.now()}`, { cache: 'no-store' }).then(r => r.text()).catch(() => '');
    if (texto === esperado) return decir('¡Listo! Tus cambios ya se ven en la página.');
  }
  decir('Se guardó, pero la página está tardando más de lo normal. Ábrela en unos minutos para comprobar.');
}
