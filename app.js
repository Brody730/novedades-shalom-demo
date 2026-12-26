import {
  ESTADOS, dinero, titulo, total, piezas, cambiar, conciliar,
  nuevoFolio, mensaje, enlaceWhatsApp, esVistaPrevia, pendientes, cuentaRegresiva,
} from './pedido.js';
import { TARJETA_NUEVA, aplicarSello, validar } from './lealtad.js';
import { CLAVE_PRACTICA, conBorrador } from './cambios.js';

const $ = s => document.querySelector(s);
const crear = (etiqueta, propiedades) => Object.assign(document.createElement(etiqueta), propiedades);
const CLAVE = 'shalom-pedido';
// El modo práctica del panel abre la página con ?practica: muestra cambios que solo existen en ese teléfono.
const PRACTICA = new URLSearchParams(location.search).has('practica');
const VACIO = { folio: '', lineas: [], nota: '', dedicatoria: '', enviado: false };

let datos;
let textoDatos;
let pedido = leerPedido();
let favoritos = leer('shalom-favoritos', []);
let tarjetaLealtad = { ...TARJETA_NUEVA, ...leer('shalom-tarjeta', {}) };
let avisos = [];
let filtro = 'Todo';
let enDetalle;
let fotoDeOrigen;

function leer(clave, vacio) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? vacio; } catch { return vacio; }
}

function guardar(clave, valor) {
  // En modo privado puede fallar; todo sigue vivo mientras la página esté abierta.
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch {}
}

function leerPedido() {
  const guardado = leer(CLAVE, {});
  return Array.isArray(guardado.lineas) ? { ...VACIO, ...guardado } : { ...VACIO };
}

const guardarPedido = () => guardar(CLAVE, pedido);

async function bajarDatos() {
  const respuesta = await fetch('datos.json', { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`datos.json: ${respuesta.status}`);
  const texto = await respuesta.text();
  return PRACTICA ? conBorrador(texto, leer(CLAVE_PRACTICA, {})) : texto;
}

async function cargar() {
  // compartir.mjs incluye los datos dentro del archivo único.
  const texto = $('#datos-incluidos')?.textContent ?? await bajarDatos();
  if (texto === textoDatos) return;
  datos = JSON.parse(texto);
  textoDatos = texto;

  const resultado = conciliar(pedido.lineas, datos.productos);
  pedido.lineas = resultado.lineas;
  avisos = resultado.avisos;
  guardarPedido();
  pintarNegocio();
  pintarTendedero();
  pintarFiltros();
  pintarCatalogo();
  pintarRegalo();
  pintarTarjeta();
  pintarClientas();
  pintarPedido();
  atenderRuta();
}

// Cambia la pantalla con una transición si el navegador puede y la persona no pidió menos movimiento.
function transicion(cambio) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return cambio();
  document.startViewTransition(cambio);
}

function foto(p, medidas, i = 0) {
  const f = p.fotos[i];
  if (!f) return crear('span', { className: 'sin-foto', textContent: 'Foto pendiente' });
  const img = crear('img', { alt: i ? `${p.nombre}, foto ${i + 1}` : p.nombre, loading: 'lazy', decoding: 'async' });
  if (f.chica) Object.assign(img, { sizes: medidas, srcset: `${f.chica} 500w, ${f.grande} 1100w` });
  img.src = f.grande;
  return img;
}

function pintarNegocio() {
  const { negocio } = datos;
  const previa = esVistaPrevia(datos);
  $('#previa').hidden = !previa;
  if (PRACTICA) $('#previa summary').textContent = 'Así se ve tu práctica. Nadie más la ve.';
  if (previa) {
    $('#previa-lista').replaceChildren(...pendientes(datos).map(p => crear('li', { textContent: p })));
    if (!$('meta[name=robots]')) document.head.append(crear('meta', { name: 'robots', content: 'noindex' }));
  }
  $('#texto-nosotros').textContent = negocio.quienes_somos || 'Texto por confirmar con Shalom.';
  for (const campo of ['ubicacion', 'horario', 'entrega']) {
    $(`#${campo}`).textContent = negocio[campo] || 'Pregúntanos por WhatsApp';
  }
  const enlaces = { instagram: negocio.instagram, facebook: negocio.facebook, grupo: negocio.grupo_whatsapp, 'cita-grupo': negocio.grupo_whatsapp };
  for (const [id, url] of Object.entries(enlaces)) {
    $(`#${id}`).hidden = !url;
    if (url) $(`#${id}`).href = url;
  }
  pintarMapa(negocio.lugares[0]);
  pintarCita();
  $('#duda').href = enlaceWhatsApp(negocio.whatsapp, `Hola, ${negocio.nombre}. Tengo una duda: `);
}

function pintarMapa(elegido) {
  const { lugares } = datos.negocio;
  $('#mapa').hidden = !elegido;
  if (!elegido) return;
  const [lat, lon] = elegido.punto.split(',').map(Number);
  const marco = [lon - .004, lat - .0024, lon + .004, lat + .0024].map(n => n.toFixed(5)).join(',');
  $('#mapa iframe').title = `Mapa: ${elegido.nombre}`;
  $('#mapa iframe').src = `https://www.openstreetmap.org/export/embed.html?bbox=${marco}&layer=mapnik&marker=${lat},${lon}`;
  $('#mapa > a').href = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  $('#mapa > a').textContent = `Cómo llegar: ${elegido.nombre}`;
  $('#lugares').replaceChildren(...lugares.map(l => {
    const boton = crear('button', { textContent: l.nombre });
    boton.setAttribute('aria-pressed', l === elegido);
    boton.addEventListener('click', () => pintarMapa(l));
    return boton;
  }));
}

let relojCita;
function pintarCita() {
  const { tianguis_fecha: fecha, por_confirmar } = datos.negocio;
  const cuenta = cuentaRegresiva(fecha);
  const falta = cuenta.estado === 'falta';
  $('#cita-titulo').textContent = { falta: 'Próximo tianguis nocturno', hoy: '¡Hoy hay tianguis!', sin_fecha: 'Próximo tianguis: fecha por anunciar' }[cuenta.estado];
  $('#cita-fecha').textContent = cuenta.estado === 'sin_fecha' ? '' : new Date(`${fecha}:00-06:00`).toLocaleString('es-MX',
    { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  $('#cita-ejemplo').hidden = !falta || !por_confirmar.some(p => p.startsWith('fecha'));
  $('#cuenta').hidden = !falta;
  clearTimeout(relojCita);
  if (!falta) return;
  const valores = [cuenta.dias, cuenta.horas, cuenta.minutos, cuenta.segundos];
  $('#cuenta').querySelectorAll('b').forEach((b, i) => { b.textContent = String(valores[i]).padStart(2, '0'); });
  relojCita = setTimeout(pintarCita, 1000);
}

const vendibles = () => datos.productos.filter(p => p.disponibilidad !== 'agotado');

function enlaceA(p, clase, medidas) {
  const enlace = crear('a', { className: clase, href: `#producto/${p.id}` });
  enlace.append(foto(p, medidas), crear('span', { textContent: p.nombre }), crear('b', { textContent: dinero(p.precio) }));
  return enlace;
}

function pintarTendedero() {
  // datos.json ya trae primero las novedades.
  $('#tendedero').replaceChildren(...vendibles().slice(0, 5).map(p => enlaceA(p, 'colgado', '210px')));
  for (const img of $('#tendedero').querySelectorAll('img')) img.loading = 'eager';
}

function pintarFiltros() {
  const categorias = [...new Set(datos.productos.map(p => p.categoria))].sort((a, b) => a.localeCompare(b, 'es'));
  const opciones = ['Todo', ...(datos.productos.some(p => p.novedad) ? ['Novedades'] : []), ...(favoritos.length ? ['Favoritos'] : []), ...categorias];
  if (!opciones.includes(filtro)) filtro = 'Todo';
  $('#filtros').replaceChildren(...opciones.map(nombre => {
    const boton = crear('button', { className: 'chip' });
    const muestra = vendibles().reverse().find(p => p.categoria === nombre && p.fotos.length);
    const imagen = muestra ? foto(muestra, '76px') : crear('span', { textContent: { Todo: '✿', Novedades: '★', Favoritos: '♥' }[nombre] ?? '' });
    if (muestra) imagen.alt = '';
    else imagen.setAttribute('aria-hidden', 'true');
    boton.append(imagen, nombre);
    boton.setAttribute('aria-pressed', nombre === filtro);
    boton.addEventListener('click', () => {
      filtro = nombre;
      for (const b of $('#filtros').children) b.setAttribute('aria-pressed', b === boton);
      transicion(pintarCatalogo);
    });
    return boton;
  }));
}

const sinAcentos = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function pintarCatalogo() {
  const busqueda = sinAcentos($('#buscar').value.trim());
  const entra = { Todo: () => true, Novedades: p => p.novedad, Favoritos: p => favoritos.includes(p.id) }[filtro] ?? (p => p.categoria === filtro);
  const lista = datos.productos.filter(p => entra(p) &&
    sinAcentos(`${p.nombre} ${p.categoria} ${p.descripcion}`).includes(busqueda));
  $('#productos').classList.toggle('completo', filtro === 'Todo' && !busqueda);
  $('#productos').replaceChildren(...lista.map(tarjeta));
  $('#resultado').textContent = lista.length
    ? `${lista.length} ${lista.length === 1 ? 'producto' : 'productos'}`
    : 'No encontramos productos con esa búsqueda. Prueba con otra palabra o toca Todo.';
}

const estadoDe = p => (p.ejemplo && p.disponibilidad !== 'agotado' ? 'Producto de ejemplo' : ESTADOS[p.disponibilidad]);

function tarjeta(p) {
  const nodo = $('#plantilla-producto').content.cloneNode(true);
  const q = s => nodo.querySelector(s);
  const agotado = p.disponibilidad === 'agotado';

  q('.tarjeta').classList.toggle('agotado', agotado);
  q('.foto').append(foto(p, '(min-width: 1080px) 280px, (min-width: 700px) 33vw, 50vw'));
  if (p.novedad) q('.foto').append(crear('span', { className: 'nuevo', textContent: 'Nuevo' }));
  q('a').textContent = p.nombre;
  q('a').href = `#producto/${p.id}`;
  q('.precio').textContent = dinero(p.precio);
  q('.estado').textContent = estadoDe(p);

  prepararFavorito(q('.favorito'), p);

  const boton = q('.agregar');
  boton.hidden = agotado;
  boton.setAttribute('aria-label', p.variantes.length ? `Elegir opción de ${p.nombre}` : `Agregar ${p.nombre}`);
  boton.addEventListener('click', () => {
    if (p.variantes.length) return boton.closest('.tarjeta').querySelector('a').click();
    modificar(p, '', 1);
    avisar(`Agregado: ${p.nombre}`);
  });
  return nodo;
}

function prepararFavorito(boton, p, texto = '') {
  const marcado = favoritos.includes(p.id);
  boton.textContent = `${marcado ? '♥' : '♡'}${texto && ` ${marcado ? 'En favoritos' : texto}`}`;
  boton.setAttribute('aria-pressed', marcado);
  if (!texto) boton.setAttribute('aria-label', `Guardar ${p.nombre} en favoritos`);
  boton.onclick = () => {
    favoritos = favoritos.includes(p.id) ? favoritos.filter(id => id !== p.id) : [...favoritos, p.id];
    guardar('shalom-favoritos', favoritos);
    prepararFavorito(boton, p, texto);
    const viendoFavoritos = filtro === 'Favoritos'; // al quitar el último, pintarFiltros regresa a Todo
    pintarFiltros();
    if (texto || viendoFavoritos) pintarCatalogo();
  };
}

const regalo = { bolsa: '', detalles: new Set() };

function pintarRegalo() {
  // shortcut: los productos con variantes no entran aquí; agregar un selector si Shalom empieza a usarlas mucho.
  const posibles = vendibles().filter(p => p.variantes.length === 0);
  const bolsas = posibles.filter(p => p.envuelve);
  const detalles = posibles.filter(p => !p.envuelve).sort((a, b) => a.precio - b.precio);
  $('#regalo').hidden = !bolsas.length || !detalles.length;
  regalo.bolsa = bolsas.some(p => p.id === regalo.bolsa) ? regalo.bolsa : bolsas[0]?.id;
  regalo.detalles = new Set(detalles.map(p => p.id).filter(id => regalo.detalles.has(id)));

  const opcion = (p, tipo) => {
    const etiqueta = crear('label', { className: 'opcion' });
    const campo = crear('input', { type: tipo, name: `regalo-${tipo}`, value: p.id });
    campo.checked = tipo === 'radio' ? p.id === regalo.bolsa : regalo.detalles.has(p.id);
    campo.addEventListener('change', () => {
      if (tipo === 'radio') regalo.bolsa = p.id;
      else if (campo.checked) regalo.detalles.add(p.id);
      else regalo.detalles.delete(p.id);
      resumirRegalo();
    });
    const imagen = foto(p, '110px');
    imagen.alt = '';
    etiqueta.append(campo, imagen, crear('span', { textContent: p.nombre }), crear('b', { textContent: dinero(p.precio) }));
    return etiqueta;
  };
  $('#regalo-bolsas').replaceChildren(...bolsas.map(p => opcion(p, 'radio')));
  $('#regalo-detalles').replaceChildren(...detalles.map(p => opcion(p, 'checkbox')));
  resumirRegalo();
}

function productosDelRegalo() {
  const buscar = id => datos.productos.find(p => p.id === id);
  return { bolsa: buscar(regalo.bolsa), detalles: [...regalo.detalles].map(buscar) };
}

function resumirRegalo() {
  const { bolsa, detalles } = productosDelRegalo();
  const caja = $('#regalo-asoman');
  const visibles = detalles.slice(-5);
  for (const img of [...caja.children]) if (!visibles.some(p => p.id === img.dataset.id)) img.remove();
  for (const p of visibles) {
    if ([...caja.children].some(img => img.dataset.id === p.id)) continue;
    const img = foto(p, '110px');
    img.dataset.id = p.id;
    caja.append(img);
  }
  const suma = detalles.reduce((s, p) => s + p.precio, bolsa?.precio ?? 0);
  $('#regalo-resumen').textContent = detalles.length
    ? `${bolsa.nombre} con ${detalles.length} ${detalles.length === 1 ? 'detalle' : 'detalles'}: ${dinero(suma)}, más envoltura`
    : 'Elige al menos un detalle para llenar la bolsa.';
  $('#regalo-agregar').disabled = !detalles.length;
}

function agregarRegalo() {
  const { bolsa, detalles } = productosDelRegalo();
  for (const p of [bolsa, ...detalles]) modificar(p, '', 1);
  pedido.lineas = pedido.lineas.map(l => (regalo.detalles.has(l.id) ? { ...l, regalo: true } : l));
  guardarPedido();
  pintarPedido();
  regalo.detalles.clear();
  pintarRegalo();
  abrirPedido();
}

const CORAZON = '<svg viewBox="0 0 100 92" aria-hidden="true"><path d="M50 88C20 65 4 48 4 28 4 13 15 4 28 4c10 0 18 5 22 14C54 9 62 4 72 4c13 0 24 9 24 24 0 20-16 37-46 60Z"/></svg>';
const RESULTADOS = {
  sello: '¡Sello agregado! Gracias por tu compra.',
  premio: '¡Tarjeta llena! Tu descuento te espera en la próxima compra.',
  canje: '¡Descuento aplicado! Empezaste una tarjeta nueva.',
  repetido: 'Ese código ya lo usaste en este teléfono.',
  llena: 'Tu tarjeta ya está llena. Pide tu descuento en esta compra.',
  faltan: 'Todavía te faltan sellos para el descuento.',
  vencido: 'Ese código ya venció. Pide otro en el puesto.',
  invalido: 'Ese código no es de Novedades Shalom.',
};

function pintarTarjeta(aviso = '') {
  const { lealtad_sellos: total, lealtad_minimo: minimo, lealtad_descuento: descuento, claves_sello: claves } = datos.negocio;
  const { sellos, completas } = tarjetaLealtad;
  const lleno = sellos.length >= total;
  const prueba = claves.length === 0;
  $('#sellos').replaceChildren(...Array.from({ length: total + 1 }, (_, i) => {
    const premio = i === total;
    const li = crear('li', { innerHTML: CORAZON, className: premio ? `premio ${lleno ? 'listo' : ''}` : i < sellos.length ? 'sellado' : '' });
    const fecha = sellos[i] && new Date(sellos[i]).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    li.append(crear('b', { textContent: premio ? `${descuento}%` : fecha ? '✓' : `${i + 1}.ª` }),
      crear('span', { textContent: premio ? 'menos' : fecha || 'compra' }));
    return li;
  }));
  const faltan = total - sellos.length;
  $('#lealtad-pie').textContent = `Válida en compras de ${dinero(minimo)} o más`;
  $('#lealtad-reglas').textContent = `Junta ${total} compras de ${dinero(minimo)} o más y en la siguiente te damos ${descuento}% de descuento.`;
  $('#lealtad-estado').textContent = [
    aviso,
    lleno ? `Ya tienes tu ${descuento}%.` : `Te ${faltan === 1 ? 'falta 1 compra' : `faltan ${faltan} compras`}.`,
    completas ? `Tarjetas completadas: ${completas}.` : '',
  ].filter(Boolean).join(' ');
  $('#lealtad-demo').hidden = !prueba;
  $('#lealtad-demo').textContent = lleno ? 'Probar el descuento' : 'Probar un sello';
  $('#lealtad-nota').textContent = prueba
    ? 'Demostración: los sellos de prueba no se guardan ni valen en el puesto.'
    : 'Tus sellos viven en este navegador. Si borras sus datos o cambias de teléfono, se pierden.';
}

function ponerSello(sello) {
  const { tarjeta, resultado } = aplicarSello(tarjetaLealtad, sello, datos.negocio.lealtad_sellos);
  tarjetaLealtad = tarjeta;
  pintarTarjeta(RESULTADOS[resultado]);
}

async function recibirSello(codigo) {
  history.replaceState(null, '', '#tarjeta');
  $('#tarjeta').scrollIntoView();
  const sello = await validar(codigo, datos.negocio.claves_sello);
  if (sello.error) return pintarTarjeta(RESULTADOS[sello.error]);
  ponerSello(sello);
  guardar('shalom-tarjeta', tarjetaLealtad);
}

function pintarClientas() {
  $('#clientas-enviar').href = enlaceWhatsApp(datos.negocio.whatsapp,
    `Hola, ${datos.negocio.nombre}. Les mando la foto de mi compra. Doy permiso de publicarla en su página.`);
  $('#clientas-fotos').hidden = datos.clientas.length === 0;
  $('#clientas-fotos').replaceChildren(...datos.clientas.map(c => {
    const figura = crear('figure');
    figura.append(crear('img', { src: c.foto, alt: 'Clienta con su compra', loading: 'lazy' }), crear('figcaption', { textContent: c.texto }));
    return figura;
  }));
}

// El detalle vive en la dirección (#producto/...): se puede compartir y se cierra con "atrás".
const enRuta = () => datos.productos.find(p => location.hash === `#producto/${p.id}`);

function atenderRuta() {
  const codigo = location.hash.match(/^#sello\/(.+)$/)?.[1];
  if (codigo) return recibirSello(codigo);
  const p = enRuta();
  const dialogo = $('#detalle');
  if (!p) return dialogo.close();
  if (dialogo.open) {
    pintarDetalle(p);
    dialogo.scrollTop = 0;
    return;
  }
  const origen = fotoDeOrigen;
  if (origen) origen.style.viewTransitionName = 'foto';
  transicion(() => {
    if (origen) origen.style.viewTransitionName = '';
    pintarDetalle(p);
    dialogo.showModal();
    dialogo.scrollTop = 0;
  });
}

function pintarDetalle(p) {
  enDetalle = p;
  const agotado = p.disponibilidad === 'agotado';
  const fotos = p.fotos.length ? p.fotos.map((_, i) => foto(p, '(min-width: 800px) 500px, 100vw', i)) : [foto(p)];
  $('#detalle-fotos').replaceChildren(...fotos.map((img, i) => {
    const figura = crear('figure');
    figura.append(img);
    if (p.fotos[i]?.mano) figura.append(crear('figcaption', { textContent: 'Así se ve en la mano' }));
    return figura;
  }));
  $('#detalle-fotos').scrollLeft = 0;
  $('#detalle-miniaturas').hidden = fotos.length < 2;
  $('#detalle-miniaturas').replaceChildren(...p.fotos.map((_, i) => {
    const boton = crear('button');
    boton.setAttribute('aria-label', `Ver foto ${i + 1}`);
    boton.append(foto(p, '64px', i));
    boton.addEventListener('click', () => { $('#detalle-fotos').scrollTo({ left: i * $('#detalle-fotos').clientWidth }); });
    return boton;
  }));

  $('#detalle-nombre').textContent = p.nombre;
  $('#detalle-precio').textContent = dinero(p.precio);
  $('#detalle-estado').textContent = ESTADOS[p.disponibilidad];
  $('#detalle-descripcion').textContent = p.descripcion;
  $('#detalle-detalles').replaceChildren(...p.detalles.map(d => crear('li', { textContent: d })));
  $('#detalle-variantes').hidden = p.variantes.length === 0;
  $('#detalle-variantes div').replaceChildren(...p.variantes.map(v => {
    const etiqueta = crear('label');
    etiqueta.append(crear('input', { type: 'radio', name: 'variante', value: v }), crear('span', { textContent: v }));
    return etiqueta;
  }));
  $('#detalle-error').textContent = '';
  $('#detalle-agregar').disabled = agotado;
  $('#detalle-agregar').textContent = agotado ? 'Agotado' : 'Agregar al pedido';
  $('#detalle-ejemplo').hidden = !p.ejemplo;
  prepararFavorito($('#detalle-favorito'), p, 'Guardar en favoritos');
  $('#detalle-preguntar').href = enlaceWhatsApp(datos.negocio.whatsapp,
    `Hola, ${datos.negocio.nombre}. Me interesa: ${p.nombre}. ¿Lo tienen disponible?`);

  const otros = vendibles().filter(x => x.id !== p.id);
  const parecidos = [...otros.filter(x => x.categoria === p.categoria), ...otros.filter(x => x.categoria !== p.categoria)];
  $('#parecidos').hidden = otros.length === 0;
  $('#parecidos div').replaceChildren(...parecidos.slice(0, 4).map(x => enlaceA(x, 'mini', '(min-width: 700px) 210px, 45vw')));
}

function agregarDesdeDetalle() {
  const variante = $('#detalle-variantes input:checked')?.value ?? '';
  if (enDetalle.variantes.length && !variante) {
    $('#detalle-error').textContent = 'Elige una opción para agregarlo.';
    return $('#detalle-variantes input').focus();
  }
  $('#detalle-error').textContent = '';
  modificar(enDetalle, variante, 1);
  avisar(`Agregado: ${titulo({ nombre: enDetalle.nombre, variante })}`);
}

async function compartir() {
  const enlace = { title: enDetalle.nombre, url: location.href };
  try {
    if (navigator.share) return await navigator.share(enlace);
    await navigator.clipboard.writeText(enlace.url);
    avisar('Enlace copiado');
  } catch (error) {
    if (error.name !== 'AbortError') avisar('No se pudo compartir. Copia la dirección del navegador');
  }
}

function modificar(producto, variante, delta) {
  pedido.folio ||= nuevoFolio();
  pedido.lineas = cambiar(pedido.lineas, producto, variante, delta);
  guardarPedido();
  pintarPedido();
}

function pintarPedido() {
  const { lineas } = pedido;
  const enfocado = document.activeElement?.dataset.control;

  for (const contador of document.querySelectorAll('.contador')) {
    const cambio = contador.textContent !== String(piezas(lineas));
    contador.textContent = piezas(lineas);
    if (!cambio) continue;
    contador.classList.remove('late');
    contador.getBoundingClientRect(); // reinicia la animación
    contador.classList.add('late');
  }
  for (const boton of document.querySelectorAll('.flotante, .comprar .abrir-pedido')) boton.hidden = lineas.length === 0;
  $('#avisos').replaceChildren(...avisos.map(a => crear('li', { textContent: a })));
  $('#avisos').hidden = avisos.length === 0;
  $('#vacio').hidden = lineas.length > 0;
  $('#resumen').hidden = lineas.length === 0;
  $('#lineas').replaceChildren(...lineas.map(renglon));
  $('#total').textContent = dinero(total(lineas));
  $('#folio').textContent = pedido.folio;
  $('#envoltura').hidden = !lineas.some(l => l.regalo);
  $('#envoltura-costo').textContent = datos.negocio.envoltura || 'Shalom te confirma el costo de la envoltura.';
  $('#tras-envio').hidden = !pedido.enviado;
  $('#enviar').textContent = pedido.enviado ? 'Volver a abrir WhatsApp' : 'Enviar por WhatsApp';
  $('#enviar').href = enlaceWhatsApp(datos.negocio.whatsapp, mensaje(datos.negocio, pedido));

  if (enfocado) {
    const mismo = [...document.querySelectorAll('[data-control]')].find(b => b.dataset.control === enfocado);
    (mismo ?? $('#pedido .cerrar')).focus();
  }
}

function renglon(l) {
  const nodo = $('#plantilla-renglon').content.cloneNode(true);
  const producto = datos.productos.find(p => p.id === l.id);
  const imagen = foto(producto, '64px');
  imagen.alt = '';
  nodo.querySelector('.foto').append(imagen);
  nodo.querySelector('b').textContent = titulo(l);
  nodo.querySelector('small').textContent = `${dinero(l.precio)} c/u`;
  nodo.querySelector('output').textContent = l.cantidad;
  for (const boton of nodo.querySelectorAll('button')) {
    const delta = Number(boton.value);
    boton.dataset.control = `${l.id}|${l.variante}|${delta}`;
    boton.setAttribute('aria-label', `${delta > 0 ? 'Agregar' : 'Quitar'} uno: ${titulo(l)}`);
    boton.addEventListener('click', () => modificar(l, l.variante, delta));
  }
  const envolver = nodo.querySelector('.envolver');
  envolver.hidden = producto.envuelve;
  const casilla = envolver.querySelector('input');
  casilla.checked = Boolean(l.regalo);
  casilla.dataset.control = `${l.id}|${l.variante}|regalo`;
  casilla.addEventListener('change', () => {
    pedido.lineas = pedido.lineas.map(x => (x === l ? { ...x, regalo: casilla.checked } : x));
    guardarPedido();
    pintarPedido();
  });
  return nodo;
}

let reloj;
function avisar(texto) {
  const aviso = $('#aviso');
  // popover lo pone encima del detalle abierto; sin soporte, se ve igual pero detrás.
  if (aviso.matches('.visible')) aviso.hidePopover?.();
  aviso.classList.add('visible');
  aviso.showPopover?.();
  aviso.textContent = texto;
  clearTimeout(reloj);
  reloj = setTimeout(() => {
    aviso.hidePopover?.();
    aviso.classList.remove('visible');
  }, 2500);
}

function abrirPedido() {
  $('#nota').value = pedido.nota;
  $('#dedicatoria').value = pedido.dedicatoria;
  $('#pedido').showModal();
  // La página pudo quedarse abierta horas: revisa precios y agotados antes de enviar.
  cargar().catch(() => {});
}

for (const boton of document.querySelectorAll('.abrir-pedido')) boton.addEventListener('click', abrirPedido);
for (const dialogo of document.querySelectorAll('dialog')) {
  dialogo.querySelector('.cerrar').addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', e => { if (e.target === dialogo) dialogo.close(); });
}
$('#detalle').addEventListener('close', () => {
  // Solo '#': también funciona cuando el sitio se abre como archivo.
  if (enRuta()) history.replaceState(null, '', '#');
});
$('#pedido').addEventListener('close', () => { avisos = []; pintarPedido(); });
$('#detalle-agregar').addEventListener('click', agregarDesdeDetalle);
$('#detalle-compartir').addEventListener('click', compartir);
document.addEventListener('click', e => {
  const enlace = e.target.closest?.('a[href^="#producto/"]');
  if (enlace) fotoDeOrigen = (enlace.closest('.tarjeta') ?? enlace).querySelector('img');
});
$('#buscar').addEventListener('input', pintarCatalogo);
for (const campo of ['nota', 'dedicatoria']) {
  $(`#${campo}`).addEventListener('input', e => {
    pedido[campo] = e.target.value;
    guardarPedido();
    pintarPedido();
  });
}
$('#regalo-agregar').addEventListener('click', agregarRegalo);
$('#lealtad-demo').addEventListener('click', () => {
  const lleno = tarjetaLealtad.sellos.length >= datos.negocio.lealtad_sellos;
  ponerSello({ tipo: lleno ? 'c' : 's', id: crypto.randomUUID?.() ?? String(Math.random()) });
});
$('#enviar').addEventListener('click', () => {
  pedido.enviado = true;
  guardarPedido();
  // Después de que el navegador abra el enlace, para no cambiarlo a medio clic.
  setTimeout(pintarPedido);
});
$('#vaciar').addEventListener('click', () => {
  pedido = { ...VACIO };
  guardarPedido();
  pintarPedido();
  $('#pedido').close();
  avisar('Listo. Puedes armar un pedido nuevo');
});

try {
  await cargar();
  addEventListener('hashchange', atenderRuta);
  for (const boton of document.querySelectorAll('.abrir-pedido')) boton.disabled = false;
  $('#buscar').disabled = false;
} catch (error) {
  console.error(error);
  $('#resultado').textContent = 'No pudimos cargar el catálogo. Revisa tu conexión y vuelve a abrir la página.';
}
