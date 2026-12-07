import {
  capturarOrdenPaypal,
  limpiarPagoPendiente,
  pacienteRunParaPago,
  sincronizarSuscripcion,
} from '../../../Services/pagos';

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrar(titulo: string, mensaje: string): void {
  el('resultado-titulo').textContent = titulo;
  el('resultado-mensaje').textContent = mensaje;
}

export async function initResultadoPago(): Promise<void> {
  const params = new URLSearchParams(window.location.search);

  if (params.get('pago') === 'cancelado') {
    mostrar('Pago cancelado', 'No se realizó ningún cargo. Puedes intentarlo nuevamente desde Planes.');
    return;
  }

  const tipo = params.get('tipo');
  const idParam = params.get('id');
  const token = params.get('token');
  const run = pacienteRunParaPago();

  try {
    if (tipo === 'suscripcion' && idParam) {
      const suscripcion = await sincronizarSuscripcion(Number(idParam));
      limpiarPagoPendiente();
      mostrar(
        `Suscripción ${suscripcion.estado}`,
        `Plan ${suscripcion.planNombre ?? suscripcion.planCodigo ?? ''} (${suscripcion.ciclo}). `
          + `Próximo cobro: ${suscripcion.proximoCobro ?? '—'}.`,
      );
      return;
    }

    if (token) {
      const pago = await capturarOrdenPaypal(token, run);
      limpiarPagoPendiente();
      const monto = pago.moneda === 'USD'
        ? `$${Number(pago.monto).toFixed(2)} USD`
        : `$${Number(pago.monto).toLocaleString('es-CL')} CLP`;
      mostrar('Pago aprobado', `Monto ${monto} · Estado ${pago.estado ?? '—'}.`);
      return;
    }

    mostrar('Sin datos del pago', 'No encontramos el resultado del pago. Revisa tu historial en Mi plan.');
  } catch (error) {
    mostrar(
      'No pudimos confirmar el pago',
      error instanceof Error ? error.message : 'Intenta revisar Mi plan en unos minutos.',
    );
  }
}
