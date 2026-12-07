import { getSesionPortal } from '../../Services/auth';
import {
  cancelarSuscripcion,
  cobrarWebpayAhora,
  getMiSuscripcion,
  getMisPagos,
  pacienteRunParaPago,
  type PagoHistorial,
  type SuscripcionActual,
} from '../../Services/pagos';

let actual: SuscripcionActual | null = null;

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'warning' | 'success' = 'error'): void {
  const alerta = el('miplan-alerta');
  alerta.textContent = mensaje;
  alerta.className = `portal-alert ${tipo === 'error' ? '' : tipo}`.trim();
  alerta.hidden = false;
}

function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatoMonto(pago: PagoHistorial): string {
  return pago.moneda === 'USD'
    ? `$${Number(pago.monto).toFixed(2)} USD`
    : `$${Number(pago.monto).toLocaleString('es-CL')} CLP`;
}

function mostrarSuscripcion(): void {
  el('sin-plan-card').hidden = true;
  el('plan-card').hidden = false;
  if (!actual) return;

  el('plan-nombre').textContent = actual.planNombre ?? actual.planCodigo ?? '—';
  el('plan-ciclo').textContent = actual.ciclo;
  el('plan-gateway').textContent = `${actual.gateway} · ${actual.moneda}`;
  el('plan-tarjeta').textContent = actual.tarjetaTipo
    ? `${actual.tarjetaTipo} ****${actual.tarjetaUltimos4 ?? ''}`
    : '—';
  el('plan-inicio').textContent = actual.fechaInicio ?? '—';
  el('plan-proximo').textContent = actual.proximoCobro ?? '—';

  const badge = el('plan-estado-badge');
  badge.textContent = actual.estado;
  badge.className = `badge ${actual.estado === 'ACTIVA' ? 'badge-activo' : 'badge-pendiente'}`;

  const reintentar = el('btn-reintentar-webpay') as HTMLButtonElement;
  reintentar.hidden = !(actual.gateway === 'WEBPAY'
    && (actual.estado === 'PENDIENTE' || actual.estado === 'SUSPENDIDA'));
  (el('btn-cancelar-plan') as HTMLButtonElement).hidden = actual.estado === 'CANCELADA';
}

async function cargarPagos(): Promise<void> {
  const run = pacienteRunParaPago();
  const lista = el('pagos-lista');
  try {
    const pagos = await getMisPagos(run);
    if (!pagos.length) {
      lista.innerHTML = '<div class="portal-empty">Aún no hay pagos.</div>';
      return;
    }
    lista.innerHTML = pagos
      .map((pago) => `
        <div class="miplan-pago">
          <div>
            <strong>${escaparHtml(formatoMonto(pago))}</strong>
            <small>${escaparHtml(pago.fecha)} · ${escaparHtml(pago.tipo)} · ${escaparHtml(pago.gateway)}</small>
          </div>
          <span class="badge badge-pendiente">${escaparHtml(pago.estado ?? '—')}</span>
        </div>`)
      .join('');
  } catch {
    lista.innerHTML = '<div class="portal-empty">No se pudo cargar el historial.</div>';
  }
}

async function cargar(): Promise<void> {
  const run = pacienteRunParaPago();
  try {
    actual = await getMiSuscripcion(run);
    mostrarSuscripcion();
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : '';
    if (mensaje.includes('No tienes un plan')) {
      actual = null;
      el('sin-plan-card').hidden = false;
      el('plan-card').hidden = true;
    } else {
      mostrarAlerta(mensaje || 'No se pudo cargar tu suscripción.');
    }
  }
  await cargarPagos();
}

export function initMiPlan(): void {
  const sesion = getSesionPortal();
  if (!sesion) {
    window.location.href = `/login/?next=${encodeURIComponent('/mi-plan/')}`;
    return;
  }
  if (sesion.tipo === 'familiar' && !sesion.runPaciente) {
    window.location.href = '/seleccionar-paciente/';
    return;
  }

  const rol = document.getElementById('portal-role');
  if (rol) rol.textContent = sesion.tipo === 'familiar' ? 'Familiar' : 'Paciente';
  if (sesion.tipo === 'familiar') {
    document.querySelectorAll<HTMLAnchorElement>('a[href="/chat-paciente/"]')
      .forEach((link) => { link.href = '/chat-familiar/'; });
  }

  el('btn-recargar-pagos').addEventListener('click', () => {
    void cargar();
  });

  el('btn-cancelar-plan').addEventListener('click', () => {
    if (!actual) return;
    if (!window.confirm('¿Seguro que quieres cancelar tu plan? Se detendrán los próximos cobros.')) return;
    cancelarSuscripcion(actual.idSuscripcion)
      .then(async () => {
        mostrarAlerta('Tu plan fue cancelado.', 'success');
        await cargar();
      })
      .catch((error: unknown) => {
        mostrarAlerta(error instanceof Error ? error.message : 'No se pudo cancelar el plan.');
      });
  });

  el('btn-reintentar-webpay').addEventListener('click', () => {
    if (!actual) return;
    cobrarWebpayAhora(actual.idSuscripcion)
      .then(async (respuesta) => {
        mostrarAlerta(respuesta.mensaje, respuesta.estado === 'ACTIVA' ? 'success' : 'warning');
        await cargar();
      })
      .catch((error: unknown) => {
        mostrarAlerta(error instanceof Error ? error.message : 'No se pudo reintentar el cobro.');
      });
  });

  void cargar();
}
