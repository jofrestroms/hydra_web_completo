import { API_URL } from './config';
import { getAccessToken, getSesionPortal } from './auth';

export interface PlanCobertura {
  tipo: string;
  descripcion?: string;
  eventosPorAnio?: number;
  deducibleUsd?: number;
  deducibleClp?: number;
  limiteUsd?: number;
  limiteClp?: number;
}

export interface Plan {
  idPlan: number;
  codigo: string;
  nombre: string;
  descripcion?: string;
  precioUsdMensual: number;
  precioUsdAnual: number;
  precioClpMensual: number;
  precioClpAnual: number;
  coberturas?: PlanCobertura[];
}

export interface PagosConfig {
  paypalClientId: string;
  paypalCurrency: string;
  paypalEnv: string;
  paypalEnabled: boolean;
  webpayEnabled: boolean;
  monedas: string[];
}

export interface SuscripcionActual {
  idSuscripcion: number;
  planCodigo: string | null;
  planNombre: string | null;
  ciclo: string;
  gateway: string;
  moneda: string;
  estado: string;
  tarjetaTipo: string | null;
  tarjetaUltimos4: string | null;
  paypalSubscriptionId: string | null;
  fechaInicio: string | null;
  proximoCobro: string | null;
  fechaCancelacion: string | null;
}

export interface PagoHistorial {
  idPago: number;
  monto: number;
  moneda: string;
  fecha: string;
  gateway: string;
  tipo: string;
  estado: string | null;
  referencia: string | null;
  paypalOrderId: string | null;
  paypalCaptureId: string | null;
}

export interface IniciarSuscripcionPaypalResponse {
  idSuscripcion: number;
  paypalSubscriptionId: string;
  approvalUrl: string;
}

export interface CrearOrdenResponse {
  orderId: string;
  approvalUrl: string;
  moneda: string;
  monto: number;
}

export interface IniciarInscripcionWebpayResponse {
  idSuscripcion: number;
  token: string;
  urlWebpay: string;
}

export interface WebpayCobroResponse {
  idSuscripcion: number;
  estado: string;
  inscripcionEstado: string;
  tarjetaTipo: string | null;
  tarjetaUltimos4: string | null;
  proximoCobro: string | null;
  idPago: number | null;
  responseCode: number | null;
  mensaje: string;
}

export interface PagoPendiente {
  idPlan: number;
  ciclo: string;
  gateway: 'PAYPAL' | 'WEBPAY';
  idSuscripcion?: number;
}

const CLAVE_PENDIENTE = 'hydra_pago_pendiente';

function authHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function requestFormData<T>(path: string, body: FormData): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: authHeaders(),
    body,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function conPaciente(path: string, pacienteRunP?: string): string {
  return pacienteRunP ? `${path}?pacienteRunP=${encodeURIComponent(pacienteRunP)}` : path;
}

export function pacienteRunParaPago(): string | undefined {
  const sesion = getSesionPortal();
  return sesion?.tipo === 'familiar' ? sesion.runPaciente : undefined;
}

export function guardarPagoPendiente(datos: PagoPendiente): void {
  localStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(datos));
}

export function leerPagoPendiente(): PagoPendiente | null {
  try {
    const raw = localStorage.getItem(CLAVE_PENDIENTE);
    return raw ? (JSON.parse(raw) as PagoPendiente) : null;
  } catch {
    return null;
  }
}

export function limpiarPagoPendiente(): void {
  localStorage.removeItem(CLAVE_PENDIENTE);
}

export function getPlanes(): Promise<Plan[]> {
  return request<Plan[]>('/planes');
}

export function getPagosConfig(): Promise<PagosConfig> {
  return request<PagosConfig>('/pagos/config');
}

export function getMiSuscripcion(pacienteRunP?: string): Promise<SuscripcionActual> {
  return request<SuscripcionActual>(conPaciente('/suscripciones/mia', pacienteRunP));
}

export function getMisPagos(pacienteRunP?: string): Promise<PagoHistorial[]> {
  return request<PagoHistorial[]>(conPaciente('/pagos/mios', pacienteRunP));
}

export function iniciarSuscripcionPaypal(
  idPlan: number,
  ciclo: string,
  pacienteRunP?: string,
): Promise<IniciarSuscripcionPaypalResponse> {
  return request<IniciarSuscripcionPaypalResponse>('/suscripciones/paypal/iniciar', {
    method: 'POST',
    body: JSON.stringify({ idPlan, ciclo, pacienteRunP }),
  });
}

export function sincronizarSuscripcion(id: number): Promise<SuscripcionActual> {
  return request<SuscripcionActual>(`/suscripciones/${id}/sincronizar`, { method: 'POST' });
}

export function cancelarSuscripcion(id: number): Promise<SuscripcionActual> {
  return request<SuscripcionActual>(`/suscripciones/${id}/cancelar`, { method: 'POST' });
}

export function crearOrdenPaypal(
  idPlan: number,
  ciclo: string,
  pacienteRunP?: string,
): Promise<CrearOrdenResponse> {
  return request<CrearOrdenResponse>('/pagos/orden', {
    method: 'POST',
    body: JSON.stringify({ idPlan, ciclo, pacienteRunP }),
  });
}

export function capturarOrdenPaypal(orderId: string, pacienteRunP?: string): Promise<PagoHistorial> {
  const query = pacienteRunP ? `?pacienteRunP=${encodeURIComponent(pacienteRunP)}` : '';
  return request<PagoHistorial>(`/pagos/orden/${encodeURIComponent(orderId)}/capturar${query}`, {
    method: 'POST',
  });
}

export function iniciarInscripcionWebpay(
  idPlan: number,
  ciclo: string,
  email: string,
  pacienteRunP?: string,
): Promise<IniciarInscripcionWebpayResponse> {
  return request<IniciarInscripcionWebpayResponse>('/suscripciones/webpay/iniciar', {
    method: 'POST',
    body: JSON.stringify({ idPlan, ciclo, pacienteRunP, email }),
  });
}

export function finalizarInscripcionWebpay(
  idSuscripcion: number,
  token: string,
  pacienteRunP?: string,
): Promise<WebpayCobroResponse> {
  return request<WebpayCobroResponse>('/suscripciones/webpay/finalizar', {
    method: 'POST',
    body: JSON.stringify({ idSuscripcion, token, pacienteRunP }),
  });
}

export function cobrarWebpayAhora(id: number): Promise<WebpayCobroResponse> {
  return request<WebpayCobroResponse>(`/suscripciones/webpay/${id}/cobrar`, { method: 'POST' });
}

export interface SiniestroActual {
  idSiniestro: number;
  suscripcionId: number;
  pacienteRunP: string;
  tipo: string;
  descripcion: string;
  estado: string;
  imagenes: string[];
  imagenesUrls: string[];
  montoEstimadoClp: number | null;
  montoEstimadoUsd: number | null;
  deducibleClp: number | null;
  deducibleUsd: number | null;
  observaciones: string | null;
  resueltoPor: string | null;
  creadoEn: string | null;
  resueltoEn: string | null;
}

export function crearSiniestro(formData: FormData): Promise<SiniestroActual> {
  return requestFormData<SiniestroActual>('/siniestros', formData);
}

export function getMisSiniestros(pacienteRunP?: string): Promise<SiniestroActual[]> {
  return request<SiniestroActual[]>(conPaciente('/siniestros/mios', pacienteRunP));
}

export function getAdminSiniestros(): Promise<SiniestroActual[]> {
  return request<SiniestroActual[]>('/admin/siniestros');
}

export function actualizarSiniestroAdmin(
  id: number,
  estado: string,
  observaciones?: string,
): Promise<SiniestroActual> {
  return request<SiniestroActual>(`/admin/siniestros/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ estado, observaciones }),
  });
}

export function getAdminPagos(
  gateway?: string,
  tipo?: string,
  estadoPagoIdEstado?: number,
): Promise<PagoHistorial[]> {
  const params = new URLSearchParams();
  if (gateway) params.set('gateway', gateway);
  if (tipo) params.set('tipo', tipo);
  if (estadoPagoIdEstado != null) params.set('estadoPagoIdEstado', String(estadoPagoIdEstado));
  const query = params.toString();
  return request<PagoHistorial[]>(`/admin/pagos${query ? `?${query}` : ''}`);
}

export function getAdminSuscripciones(
  gateway?: string,
  estado?: string,
): Promise<SuscripcionActual[]> {
  const params = new URLSearchParams();
  if (gateway) params.set('gateway', gateway);
  if (estado) params.set('estado', estado);
  const query = params.toString();
  return request<SuscripcionActual[]>(`/admin/suscripciones${query ? `?${query}` : ''}`);
}

export function sincronizarPlanesPaypal(): Promise<{ planes?: unknown[] }> {
  return request<{ planes?: unknown[] }>('/admin/paypal/sincronizar-planes', { method: 'POST' });
}
