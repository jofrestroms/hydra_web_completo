import {
  finalizarInscripcionWebpay,
  leerPagoPendiente,
  limpiarPagoPendiente,
  pacienteRunParaPago,
} from '../../../../Services/pagos';

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrar(titulo: string, mensaje: string): void {
  el('inscripcion-titulo').textContent = titulo;
  el('inscripcion-mensaje').textContent = mensaje;
}

export async function initInscripcionWebpay(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('TBK_TOKEN') ?? params.get('token');
  const pendiente = leerPagoPendiente();
  const idParam = params.get('id');
  const idSuscripcion = idParam ? Number(idParam) : pendiente?.idSuscripcion;

  if (!token || !idSuscripcion) {
    mostrar('Falta el token de Webpay', 'No encontramos los datos de la inscripción. Vuelve a Planes e inténtalo nuevamente.');
    return;
  }

  try {
    const respuesta = await finalizarInscripcionWebpay(idSuscripcion, token, pacienteRunParaPago());
    limpiarPagoPendiente();
    const proximo = respuesta.proximoCobro ? ` Próximo cobro: ${respuesta.proximoCobro}.` : '';
    mostrar(`Inscripción ${respuesta.inscripcionEstado}`, `${respuesta.mensaje}${proximo}`);
  } catch (error) {
    mostrar(
      'No se pudo confirmar la inscripción',
      error instanceof Error ? error.message : 'Revisa Mi plan o inténtalo nuevamente desde Planes.',
    );
  }
}
