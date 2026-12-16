import { falla, Falla, json } from './util.js';
import * as sesion from './sesion.js';
import * as archivos from './archivos.js';
import * as cli from './cliente.js';
import * as eq from './equipo.js';

// quien: 'nadie' (abierto), 'alguien' (cualquiera con sesión), 'cliente' o 'equipo'. ":" es un identificador.
const RUTAS = [
  ['POST', 'entrar/codigo', 'nadie', sesion.entrarConCodigo],
  ['POST', 'entrar/equipo', 'nadie', sesion.entrarEquipo],
  ['GET', 'instalacion', 'nadie', sesion.instalacion],
  ['POST', 'instalacion', 'nadie', sesion.instalacion],
  ['POST', 'invitacion', 'nadie', sesion.aceptarInvitacion],
  ['POST', 'salir', 'nadie', sesion.salir],
  ['GET', 'yo', 'nadie', ({ yo }) => json(yo ? { tipo: yo.tipo, id: yo.id } : { tipo: null })],

  ['GET', 'archivo/:/:', 'alguien', archivos.archivoDePieza],
  ['GET', 'foto/:', 'alguien', archivos.fotoDeCliente],
  ['GET', 'recibido/:/:', 'alguien', archivos.archivoRecibido],
  ['POST', 'avisos/vistos', 'alguien', eq.avisosVistos],

  ['GET', 'cliente/inicio', 'cliente', cli.inicio],
  ['POST', 'cliente/piezas/:/vista', 'cliente', cli.vista],
  ['POST', 'cliente/piezas/:/aprobar', 'cliente', cli.aprobar],
  ['POST', 'cliente/piezas/:/cambio', 'cliente', cli.cambio],
  ['POST', 'cliente/pagar', 'cliente', cli.quierePagar],
  ['PUT', 'cliente/envio', 'cliente', cli.enviar],
  ['POST', 'cliente/envio', 'cliente', cli.envioListo],
  ['POST', 'cliente/preferencias', 'cliente', cli.preferencias],
  ['PUT', 'cliente/foto', 'cliente', cli.foto],

  ['GET', 'equipo/inicio', 'equipo', eq.inicio],
  ['POST', 'equipo/clientes', 'equipo', eq.crearCliente],
  ['GET', 'equipo/clientes/:', 'equipo', eq.verCliente],
  ['PATCH', 'equipo/clientes/:', 'equipo', eq.editarCliente],
  ['GET', 'equipo/clientes/:/historial', 'equipo', eq.historial],
  ['PUT', 'equipo/clientes/:/foto', 'equipo', eq.fotoCliente],
  ['POST', 'equipo/clientes/:/gente', 'equipo', eq.crearPersona],
  ['PATCH', 'equipo/gente/:', 'equipo', eq.editarPersona],
  ['POST', 'equipo/gente/:/codigo', 'equipo', eq.nuevoCodigo],
  ['POST', 'equipo/gente/:/acceso', 'equipo', eq.accesoPersona],
  ['POST', 'equipo/clientes/:/acceso', 'equipo', eq.acceso],
  ['POST', 'equipo/clientes/:/deuda', 'equipo', eq.cobrar],
  ['POST', 'equipo/clientes/:/pedido', 'equipo', eq.pedir],
  ['POST', 'equipo/deudas/:/pagada', 'equipo', eq.pagada],
  ['POST', 'equipo/pedidos/:/hecho', 'equipo', eq.cerrarPedido],
  ['POST', 'equipo/piezas', 'equipo', eq.crearPieza],
  ['GET', 'equipo/piezas/:', 'equipo', eq.verPieza],
  ['PATCH', 'equipo/piezas/:', 'equipo', eq.editarPieza],
  ['PUT', 'equipo/piezas/:/archivo', 'equipo', archivos.subirAPieza],
  ['POST', 'equipo/piezas/:/version', 'equipo', eq.nuevaVersion],
  ['POST', 'equipo/piezas/:/publicar', 'equipo', eq.publicar],
  ['POST', 'equipo/piezas/:/papelera', 'equipo', eq.papelera],
  ['POST', 'equipo/recibidos/:/papelera', 'equipo', eq.papelera],
  ['GET', 'equipo/carpetas', 'equipo', eq.carpetas],
  ['POST', 'equipo/carpetas', 'equipo', eq.crearCarpeta],
  ['GET', 'equipo/carpetas/:', 'equipo', eq.carpeta],
  ['PATCH', 'equipo/carpetas/:', 'equipo', eq.editarCarpeta],
  ['POST', 'equipo/personas', 'equipo', eq.invitar],
  ['DELETE', 'equipo/personas/:', 'equipo', eq.quitarPersona],
  ['POST', 'equipo/ajustes', 'equipo', eq.ajustes],
].map(([metodo, ruta, quien, hacer]) => ({ metodo, quien, hacer, forma: new RegExp(`^/api/${ruta.replace(/:/g, '[a-z0-9]{1,40}')}$`) }));

export default {
  async fetch(pedido, env) {
    const url = new URL(pedido.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(pedido);
    try {
      const metodo = pedido.method === 'HEAD' ? 'GET' : pedido.method;
      const ruta = RUTAS.find((r) => r.metodo === metodo && r.forma.test(url.pathname));
      if (!ruta) falla(404, 'No existe');
      // Los cambios solo se aceptan desde la propia app, nunca desde otra página.
      if (metodo !== 'GET' && pedido.headers.get('origin') !== url.origin) falla(403, 'Pedido no permitido');
      const yo = await sesion.quienEs(env, pedido);
      if (ruta.quien !== 'nadie') {
        if (!yo) falla(401, 'Entra de nuevo');
        if (ruta.quien !== 'alguien' && ruta.quien !== yo.tipo) falla(403, 'No tienes permiso');
      }
      return await ruta.hacer({ env, pedido, url, yo, partes: url.pathname.slice(1).split('/') });
    } catch (e) {
      if (e instanceof Falla) return json({ error: e.message }, e.estado);
      console.error(e);
      return json({ error: 'Algo falló de nuestro lado. Intenta otra vez.' }, 500);
    }
  },
};
