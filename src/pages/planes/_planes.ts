import { getAccessToken, getSesionPortal } from '../../Services/auth';
import {
  getPagosConfig,
  getPlanes,
  guardarPagoPendiente,
  iniciarInscripcionWebpay,
  iniciarSuscripcionPaypal,
  pacienteRunParaPago,
  type PagosConfig,
  type Plan,
  type PlanCobertura,
} from '../../Services/pagos';

type Moneda = 'USD' | 'CLP';
type Ciclo = 'MENSUAL' | 'ANUAL';

let moneda: Moneda = 'USD';
let ciclo: Ciclo = 'MENSUAL';
let planes: Plan[] = [];
let config: PagosConfig | null = null;

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'warning' = 'error'): void {
  const alerta = el('planes-alerta');
  alerta.textContent = mensaje;
  alerta.className = `planes-alerta ${tipo}`;
  alerta.hidden = false;
}

function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function precio(plan: Plan): number {
  return moneda === 'USD'
    ? Number(ciclo === 'MENSUAL' ? plan.precioUsdMensual : plan.precioUsdAnual)
    : Number(ciclo === 'MENSUAL' ? plan.precioClpMensual : plan.precioClpAnual);
}

function formatoPrecio(plan: Plan): string {
  const valor = precio(plan);
  return moneda === 'USD'
    ? `$${valor.toFixed(2)} USD`
    : `$${Math.round(valor).toLocaleString('es-CL')} CLP`;
}

function detalleCobertura(cobertura: PlanCobertura): string {
  const deducible = moneda === 'USD' ? cobertura.deducibleUsd : cobertura.deducibleClp;
  const limite = moneda === 'USD' ? cobertura.limiteUsd : cobertura.limiteClp;
  const partes: string[] = [];
  if (deducible != null) {
    partes.push(moneda === 'USD' ? `deducible $${Number(deducible).toFixed(2)}` : `deducible $${Number(deducible).toLocaleString('es-CL')}`);
  }
  if (limite != null) {
    partes.push(moneda === 'USD' ? `límite $${Number(limite).toFixed(2)}` : `límite $${Number(limite).toLocaleString('es-CL')}`);
  }
  return partes.length ? ` (${partes.join(' · ')})` : '';
}

function asegurarSesion(): boolean {
  const sesion = getSesionPortal();
  if (!sesion) {
    window.location.href = `/login/?next=${encodeURIComponent('/planes/')}`;
    return false;
  }
  if (sesion.tipo === 'familiar' && !sesion.runPaciente) {
    window.location.href = '/seleccionar-paciente/';
    return false;
  }
  return true;
}

async function contratarPaypal(plan: Plan): Promise<void> {
  if (!asegurarSesion()) return;
  guardarPagoPendiente({ idPlan: plan.idPlan, ciclo, gateway: 'PAYPAL' });
  const respuesta = await iniciarSuscripcionPaypal(plan.idPlan, ciclo, pacienteRunParaPago());
  guardarPagoPendiente({
    idPlan: plan.idPlan,
    ciclo,
    gateway: 'PAYPAL',
    idSuscripcion: respuesta.idSuscripcion,
  });
  window.location.href = respuesta.approvalUrl;
}

async function contratarWebpay(plan: Plan): Promise<void> {
  const input = document.getElementById('correo-webpay') as HTMLInputElement | null;
  const email = input?.value.trim() ?? '';
  if (!email.includes('@')) {
    mostrarAlerta('Ingresa un correo válido para inscribir tu tarjeta en Webpay.');
    input?.focus();
    return;
  }
  if (!asegurarSesion()) return;
  guardarPagoPendiente({ idPlan: plan.idPlan, ciclo, gateway: 'WEBPAY' });
  const respuesta = await iniciarInscripcionWebpay(plan.idPlan, ciclo, email, pacienteRunParaPago());
  guardarPagoPendiente({
    idPlan: plan.idPlan,
    ciclo,
    gateway: 'WEBPAY',
    idSuscripcion: respuesta.idSuscripcion,
  });

  const form = document.createElement('form');
  form.method = 'post';
  form.action = respuesta.urlWebpay;
  const tokenInput = document.createElement('input');
  tokenInput.type = 'hidden';
  tokenInput.name = 'TBK_TOKEN';
  tokenInput.value = respuesta.token;
  form.appendChild(tokenInput);
  document.body.appendChild(form);
  form.submit();
}

function renderizar(): void {
  const grid = el('planes-grid');
  if (!planes.length) {
    grid.innerHTML = '<p class="planes-cargando">No hay planes disponibles.</p>';
    el('planes-comparador').innerHTML = '<p class="planes-cargando">Sin datos para comparar.</p>';
    return;
  }

  const paypalHabilitado = Boolean(config?.paypalEnabled) && moneda === 'USD';
  const webpayHabilitado = Boolean(config?.webpayEnabled) && moneda === 'CLP';

  grid.innerHTML = planes
    .map((plan) => {
      const coberturas = (plan.coberturas ?? [])
        .map((cobertura) => `<li><strong>${escaparHtml(cobertura.tipo)}</strong>${escaparHtml(detalleCobertura(cobertura))}</li>`)
        .join('');
      return `
        <article class="plan-card">
          <h2>${escaparHtml(plan.nombre)}</h2>
          <p class="plan-desc">${escaparHtml(plan.descripcion ?? '')}</p>
          <div class="plan-precio">${formatoPrecio(plan)}</div>
          <ul class="plan-cobertura-list">${coberturas || '<li>Sin coberturas asociadas</li>'}</ul>
          <div class="plan-actions">
            <button type="button" class="btn-paypal" data-gateway="PAYPAL" data-plan-id="${plan.idPlan}" ${paypalHabilitado ? '' : 'disabled'}>Pagar con PayPal</button>
            <button type="button" class="btn-webpay" data-gateway="WEBPAY" data-plan-id="${plan.idPlan}" ${webpayHabilitado ? '' : 'disabled'}>Inscribir tarjeta con Webpay</button>
          </div>
        </article>`;
    })
    .join('');

  const tipos = ['MANTENCION', 'RUPTURA', 'PERDIDA'];
  const encabezado = planes.map((plan) => `<th>${escaparHtml(plan.nombre)}</th>`).join('');
  const filas = tipos
    .map((tipo) => {
      const celdas = planes
        .map((plan) => {
          const cobertura = (plan.coberturas ?? []).find((item) => item.tipo === tipo);
          return `<td>${cobertura ? `Sí${escaparHtml(detalleCobertura(cobertura))}` : '—'}</td>`;
        })
        .join('');
      return `<tr><th>${escaparHtml(tipo)}</th>${celdas}</tr>`;
    })
    .join('');
  el('planes-comparador').innerHTML = `<table><thead><tr><th>Cobertura</th>${encabezado}</tr></thead><tbody>${filas}</tbody></table>`;
}

function fijarControles(): void {
  el('btn-moneda-usd').classList.toggle('active', moneda === 'USD');
  el('btn-moneda-clp').classList.toggle('active', moneda === 'CLP');
  el('btn-ciclo-mensual').classList.toggle('active', ciclo === 'MENSUAL');
  el('btn-ciclo-anual').classList.toggle('active', ciclo === 'ANUAL');
}

export async function initPlanes(): Promise<void> {
  const linkSesion = document.getElementById('link-sesion-planes');
  if (linkSesion && (getSesionPortal() || getAccessToken())) {
    linkSesion.textContent = 'Cerrar sesión';
    linkSesion.setAttribute('href', '/login/?cerrar=1');
  }

  el('btn-moneda-usd').addEventListener('click', () => {
    moneda = 'USD';
    fijarControles();
    renderizar();
  });
  el('btn-moneda-clp').addEventListener('click', () => {
    moneda = 'CLP';
    fijarControles();
    renderizar();
  });
  el('btn-ciclo-mensual').addEventListener('click', () => {
    ciclo = 'MENSUAL';
    fijarControles();
    renderizar();
  });
  el('btn-ciclo-anual').addEventListener('click', () => {
    ciclo = 'ANUAL';
    fijarControles();
    renderizar();
  });

  el('planes-grid').addEventListener('click', (evento) => {
    const boton = (evento.target as HTMLElement).closest<HTMLButtonElement>('button[data-gateway]');
    if (!boton || boton.disabled) return;
    const plan = planes.find((item) => item.idPlan === Number(boton.dataset.planId));
    if (!plan) return;
    const accion = boton.dataset.gateway === 'PAYPAL' ? contratarPaypal(plan) : contratarWebpay(plan);
    accion.catch((error: unknown) => {
      mostrarAlerta(error instanceof Error ? error.message : 'No se pudo iniciar el pago.');
    });
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('pago') === 'cancelado') {
    mostrarAlerta('El pago fue cancelado. Puedes intentarlo nuevamente cuando quieras.', 'warning');
  }

  try {
    [planes, config] = await Promise.all([getPlanes(), getPagosConfig()]);
    fijarControles();
    renderizar();
  } catch (error) {
    mostrarAlerta(error instanceof Error ? error.message : 'No se pudieron cargar los planes.');
  }
}
