// Página para el teléfono del puesto. La clave privada se crea aquí y nunca sale de este teléfono.
import qrcode from './qr.js';
import { VIGENCIA, crearLlaves, firmar } from './lealtad.js';

const $ = s => document.querySelector(s);
const CLAVE = 'shalom-puesto';
const sitio = new URL('.', location.href).href;

let llaves = JSON.parse(localStorage.getItem(CLAVE));
if (!llaves) {
  llaves = await crearLlaves();
  localStorage.setItem(CLAVE, JSON.stringify(llaves));
}

const { negocio } = await (await fetch('datos.json', { cache: 'no-cache' })).json();
$('#clave').value = llaves.publica;
const autorizado = negocio.claves_sello.includes(llaves.publica);
$('#autorizar').hidden = autorizado;
for (const boton of document.querySelectorAll('[data-tipo=s], [data-tipo=c]')) boton.disabled = !autorizado;
$('#reglas').textContent =
  `Un sello por compra de $${negocio.lealtad_minimo} o más. Con ${negocio.lealtad_sellos} sellos, ${negocio.lealtad_descuento}% en la siguiente.`;

const TEXTOS = {
  s: 'Que apunte con la cámara de su teléfono. Vale para una clienta.',
  c: 'Revisa que su tarjeta esté llena. Al escanear, se vacía y aplicas el descuento.',
  sitio: 'Abre el catálogo en su teléfono.',
};

let reloj;
for (const boton of document.querySelectorAll('[data-tipo]')) {
  boton.addEventListener('click', async () => {
    const { tipo } = boton.dataset;
    const qr = qrcode(0, 'M');
    qr.addData(tipo === 'sitio' ? sitio : `${sitio}#sello/${await firmar(llaves.privada, tipo)}`);
    qr.make();
    $('#codigo img').src = qr.createDataURL(8, 32);
    $('#codigo').hidden = false;
    $('#instruccion').textContent = TEXTOS[tipo];
    $('#codigo').scrollIntoView({ block: 'center' });
    clearTimeout(reloj);
    if (tipo !== 'sitio') {
      reloj = setTimeout(() => {
        $('#codigo img').removeAttribute('src');
        $('#instruccion').textContent = 'El código venció. Genera otro.';
      }, VIGENCIA);
    }
  });
}

$('#copiar').addEventListener('click', async () => {
  $('#clave').select();
  await navigator.clipboard.writeText(llaves.publica);
  $('#copiar').textContent = 'Clave copiada';
});
