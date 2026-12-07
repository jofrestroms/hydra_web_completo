import { requireRol } from '../../Services/auth';
import {
  getAdminPagos,
  getAdminSuscripciones,
  sincronizarPlanesPaypal,
} from '../../Services/pagos';

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'success' = 'error'): void {
  const alerta = el('admp-alerta');
  alerta.textContent = mensaje;
  alerta.className = `admp-alerta ${tipo}`;
  alerta.hidden = false;
}

function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function valorSelect(id: string): string {
  return (el(id) as HTMLSelectElement).value;
}

async function cargarPagos(): Promise<void> {
  const lista = el('pagos-lista');
  try {
    const pagos = await getAdminPagos(valorSelect('filtro-gateway-pagos') || undefined, valorSelect('filtro-tipo-pagos') || undefined);
    if (!pagos.length) {
      lista.innerHTML = '<p class="admp-meta">Sin pagos para este filtro.</p>';
      return;
    }
    lista.innerHTML = pagos
      .map((pago) => {
        const monto = pago.moneda === 'USD'
          ? `$${Number(pago.monto).toFixed(2)} USD`
          : `$${Number(pago.monto).toLocaleString('es-CL')} CLP`;
        return `
          <div class="admp-row">
            <div>
              <strong>${escaparHtml(monto)}</strong>
              <small>${escaparHtml(pago.fecha)} · ${escaparHtml(pago.gateway)} · ${escaparHtml(pago.tipo)}</small>
              ${pago.referencia ? `<small>${escaparHtml(pago.referencia)}</small>` : ''}
            </div>
            <span>${escaparHtml(pago.estado ?? '—')}</span>
          </div>`;
      })
      .join('');
  } catch (error) {
    lista.innerHTML = '<p class="admp-meta">No se pudieron cargar los pagos.</p>';
    mostrarAlerta(error instanceof Error ? error.message : 'No se pudieron cargar los pagos.');
  }
}

async function cargarSuscripciones(): Promise<void> {
  const lista = el('suscripciones-lista');
  try {
    const suscripciones = await getAdminSuscripciones(
      valorSelect('filtro-gateway-sus') || undefined,
      valorSelect('filtro-estado-sus') || undefined,
    );
    if (!suscripciones.length) {
      lista.innerHTML = '<p class="admp-meta">Sin suscripciones para este filtro.</p>';
      return;
    }
    lista.innerHTML = suscripciones
      .map((suscripcion) => `
        <div class="admp-row">
          <div>
            <strong>${escaparHtml(suscripcion.planNombre ?? suscripcion.planCodigo ?? 'Plan')}</strong>
            <small>${escaparHtml(suscripcion.ciclo)} · ${escaparHtml(suscripcion.gateway)} · ${escaparHtml(suscripcion.moneda)}</small>
            <small>Próximo cobro: ${escaparHtml(suscripcion.proximoCobro ?? '—')}</small>
          </div>
          <span>${escaparHtml(suscripcion.estado)}</span>
        </div>`)
      .join('');
  } catch (error) {
    lista.innerHTML = '<p class="admp-meta">No se pudieron cargar las suscripciones.</p>';
    mostrarAlerta(error instanceof Error ? error.message : 'No se pudieron cargar las suscripciones.');
  }
}

async function sincronizarPaypal(): Promise<void> {
  if (!window.confirm('¿Sincronizar los planes de PayPal del servidor? Se crearán los productos/planes que falten.')) {
    return;
  }
  try {
    const respuesta = await sincronizarPlanesPaypal();
    const cantidad = respuesta.planes?.length ?? 0;
    mostrarAlerta(`Planes PayPal sincronizados (${cantidad} planes).`, 'success');
    await Promise.all([cargarPagos(), cargarSuscripciones()]);
  } catch (error) {
    mostrarAlerta(error instanceof Error ? error.message : 'No se pudieron sincronizar los planes.');
  }
}

export function initAdminPagos(): void {
  if (!requireRol('ADMIN', 'AUTORIZADOR', 'MEDICO')) return;

  el('btn-cargar-pagos').addEventListener('click', () => {
    void cargarPagos();
  });
  el('btn-cargar-suscripciones').addEventListener('click', () => {
    void cargarSuscripciones();
  });
  el('btn-sync-paypal').addEventListener('click', () => {
    void sincronizarPaypal();
  });

  void cargarPagos();
  void cargarSuscripciones();
}
