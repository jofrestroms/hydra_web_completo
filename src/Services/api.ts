import { API_URL, GEO_URL, SECURITY_URL } from './config';

export interface Paciente {
  runP?: string | null;
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  correo?: string | null;
  password?: string | null;
  genero?: string;
  edad?: number | null;
  altura?: number | null;
  peso?: number | null;
  telefono?: string | null;
  runPEncriptado?: string;
}

export interface Empleado {
  run?: string | null;
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  correo?: string | null;
  password?: string | null;
  rolIdRol?: number;
  sucursalIdSucursal?: number;
}

export interface EmpleadoFarmacia {
  runEf?: string | null;
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  correo?: string | null;
  password?: string | null;
  farmaciasIdFarmacias?: number | null;
}

export interface Farmacia {
  idFarmacias: number;
  nombre: string;
  direccion?: string | null;
}

export interface Familiar {
  run?: string | null;
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  correo?: string | null;
  password?: string | null;
  telefono?: string | null;
}

export interface DocumentoInfo {
  nombre: string;
  url: string;
  fechaCreacion?: string;
}

export interface MedicamentoReceta {
  medicamento: string;
  dosis: string;
}

export interface RecetaEmitida {
  id: number;
  token: string;
  pacienteNombre: string;
  medicoNombre?: string | null;
  medicamentos: MedicamentoReceta[];
  indicaciones?: string | null;
  estado: 'PENDIENTE' | 'APROBADO' | 'ENTREGADO' | 'ENTREGADO_INCOMPLETO' | 'RECHAZADO';
  motivo?: string | null;
  creadoEn?: string;
  entregadoEn?: string | null;
  entregadoPor?: string | null;
  emailEnviado?: boolean;
  viewerUrl: string;
  pdfUrl?: string | null;
  bloqueada?: boolean;
  mensaje?: string;
}

export interface EmitirRecetaPayload {
  run: string;
  pacienteNombre: string;
  email?: string | null;
  medicoNombre?: string | null;
  medicamentos: MedicamentoReceta[];
  indicaciones?: string | null;
}

export interface EmitirRecetaResponse {
  id: number;
  token: string;
  estado: string;
  viewerUrl: string;
  pdfUrl?: string | null;
  qrPngBase64: string;
  emailEnviado: boolean;
  mensaje: string;
}

export interface CatalogoProtesis {
  idItem: number;
  nombre: string;
  descripcion?: string | null;
  stock: number;
  stockMinimo?: number | null;
  tipoId?: number | null;
  tipoNombre?: string | null;
  clinicaId?: number | null;
  clinicaNombre?: string | null;
  imagenKey?: string | null;
  imagenUrl?: string | null;
  costo: string;
}

export interface CatalogoProtesisPayload {
  nombre: string;
  descripcion?: string | null;
  stock: number;
  stockMinimo: number;
  tipoId: number;
  clinicaId?: number | null;
  imagen?: File | null;
}

export interface CatalogoOpcion {
  id: number;
  nombre: string;
}

export interface SolicitudProtesisPendiente {
  idSolicitud: number;
  pacienteRunP: string;
  pacienteNombre: string;
  modelo: string;
  justificacion: string;
  stockProtesisIdItem?: number | null;
  costo: string;
}

export interface ProtesisVinculada {
  idSolicitud: number;
  idProtesis: number;
  pacienteRunP: string;
  pacienteNombre: string;
  modelo: string;
  costo: string;
}

export interface CrearSolicitudProtesisPayload {
  pacienteRunP: string;
  empleadoRun: string;
  stockProtesisIdItem: number;
  justificacion: string;
}

function authHeaders(): Record<string, string> {
  const token = sessionStorage.getItem('hydra_token') ?? localStorage.getItem('hydra_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options?.headers as Record<string, string> | undefined),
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

async function requestFormData<T>(url: string, body: FormData, method: 'POST' | 'PUT'): Promise<T> {
  const res = await fetch(url, {
    method,
    body,
    headers: authHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function requestText(url: string, options?: RequestInit): Promise<string> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...authHeaders(),
      ...(options?.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// ── Pacientes ───────────────────────────────────────────────────────────

export function getPacientes(): Promise<Paciente[]> {
  return request<Paciente[]>(`${API_URL}/pacientes`);
}

export function getPaciente(runCifrado: string): Promise<Paciente> {
  return request<Paciente>(`${API_URL}/pacientes/${encodeURIComponent(runCifrado)}`);
}

export function postPaciente(data: Partial<Paciente>): Promise<Paciente> {
  return request<Paciente>(`${API_URL}/pacientes`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updatePaciente(runCifrado: string, data: Partial<Paciente>): Promise<Paciente> {
  return request<Paciente>(`${API_URL}/pacientes/${encodeURIComponent(runCifrado)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function deletePaciente(runCifrado: string): Promise<void> {
  return request<void>(`${API_URL}/pacientes/${encodeURIComponent(runCifrado)}`, {
    method: 'DELETE',
  });
}

// ── Familiares ──────────────────────────────────────────────────────────

export function getFamiliares(): Promise<Familiar[]> {
  return request<Familiar[]>(`${API_URL}/familiares`);
}

export function getFamiliar(runCifrado: string): Promise<Familiar> {
  return request<Familiar>(`${API_URL}/familiares/${encodeURIComponent(runCifrado)}`);
}

export function getPacientesDeFamiliar(runCifrado: string): Promise<Paciente[]> {
  return request<Paciente[]>(`${API_URL}/familiares/${encodeURIComponent(runCifrado)}/pacientes`);
}

export function updateFamiliar(runCifrado: string, data: Partial<Familiar>): Promise<Familiar> {
  return request<Familiar>(`${API_URL}/familiares/${encodeURIComponent(runCifrado)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

// ── Empleados ───────────────────────────────────────────────────────────

export function getEmpleados(): Promise<Empleado[]> {
  return request<Empleado[]>(`${API_URL}/empleados`);
}

export function postEmpleado(data: Partial<Empleado>): Promise<Empleado> {
  return request<Empleado>(`${API_URL}/empleados`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateEmpleado(runCifrado: string, data: Partial<Empleado>): Promise<Empleado> {
  return request<Empleado>(`${API_URL}/empleados/${encodeURIComponent(runCifrado)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function deleteEmpleado(runCifrado: string): Promise<void> {
  return request<void>(`${API_URL}/empleados/${encodeURIComponent(runCifrado)}`, {
    method: 'DELETE',
  });
}

export function getEmpleadosFarmacia(): Promise<EmpleadoFarmacia[]> {
  return request<EmpleadoFarmacia[]>(`${API_URL}/empleados-farmacia`);
}

export function postEmpleadoFarmacia(data: Partial<EmpleadoFarmacia>): Promise<EmpleadoFarmacia> {
  return request<EmpleadoFarmacia>(`${API_URL}/empleados-farmacia`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateEmpleadoFarmacia(runCifrado: string, data: Partial<EmpleadoFarmacia>): Promise<EmpleadoFarmacia> {
  return request<EmpleadoFarmacia>(`${API_URL}/empleados-farmacia/${encodeURIComponent(runCifrado)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function deleteEmpleadoFarmacia(runCifrado: string): Promise<void> {
  return request<void>(`${API_URL}/empleados-farmacia/${encodeURIComponent(runCifrado)}`, {
    method: 'DELETE',
  });
}

export function getFarmacias(): Promise<Farmacia[]> {
  return request<Farmacia[]>(`${API_URL}/farmacias`);
}

// ── Documentos y foto (microservicio de seguridad) ──────────────────────

export async function getDocumentos(runPlano: string): Promise<DocumentoInfo[]> {
  const resp = await request<any>(`${SECURITY_URL}/pacientes/${encodeURIComponent(runPlano)}/documentos`);
  if (Array.isArray(resp) && resp.length > 0 && resp[0]?.documentos) return resp[0].documentos;
  if (resp?.documentos) return resp.documentos;
  return Array.isArray(resp) ? resp : [];
}

export async function subirDocumento(runPlano: string, archivo: File): Promise<any> {
  const formData = new FormData();
  formData.append('archivo', archivo, archivo.name);
  const res = await fetch(`${SECURITY_URL}/pacientes/${encodeURIComponent(runPlano)}/documentos`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function getFotoPerfil(runPlano: string): Promise<string | null> {
  try {
    const data = await request<{ url?: string }>(`${SECURITY_URL}/pacientes/${encodeURIComponent(runPlano)}/perfil`);
    return data?.url ?? null;
  } catch {
    return null;
  }
}

export async function subirFotoPerfilBase64(runPlano: string, nombreArchivo: string, contenido: string): Promise<any> {
  return request<any>(`${SECURITY_URL}/pacientes/${encodeURIComponent(runPlano)}/perfil/base64`, {
    method: 'POST',
    body: JSON.stringify({ nombreArchivo, contenido }),
  });
}

// ── Mensajería ──────────────────────────────────────────────────────────

export function getConversacion(runA: string, runB: string): Promise<any[]> {
  const params = new URLSearchParams({ runA, runB });
  return request<any[]>(`${API_URL}/mensajes/conversacion?${params.toString()}`);
}

export function enviarMensaje(data: any): Promise<any> {
  return request<any>(`${API_URL}/mensajes`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function marcarLeido(id: number): Promise<any> {
  return request<any>(`${API_URL}/mensajes/${id}/leer`, { method: 'PATCH' });
}

export function getNoLeidos(destinoRun: string, rolDestino: string): Promise<any[]> {
  const params = new URLSearchParams({ destinoRun, rolDestino });
  return request<any[]>(`${API_URL}/mensajes/no-leidos?${params.toString()}`);
}

export async function subirAdjuntoMensaje(runA: string, runB: string, archivo: File): Promise<{ url: string; nombre: string }> {
  const formData = new FormData();
  formData.append('archivo', archivo);
  formData.append('runA', runA);
  formData.append('runB', runB);
  const res = await fetch(`${SECURITY_URL}/mensajes/adjuntos`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(`Error subiendo el adjunto (HTTP ${res.status})`);
  return res.json();
}

export async function eliminarAdjunto(url: string): Promise<any> {
  const res = await fetch(`${SECURITY_URL}/mensajes/adjuntos?url=${encodeURIComponent(url)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Error eliminando el adjunto (HTTP ${res.status})`);
  return res.json();
}

// ── Recetas ─────────────────────────────────────────────────────────────

export function emitirReceta(data: EmitirRecetaPayload): Promise<EmitirRecetaResponse> {
  return request<EmitirRecetaResponse>(`${API_URL}/recetas-emitidas/emitir`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function getRecetas(run?: string, estado?: string): Promise<RecetaEmitida[]> {
  const params = new URLSearchParams();
  if (run) params.set('run', run);
  if (estado) params.set('estado', estado);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<RecetaEmitida[]>(`${API_URL}/recetas-emitidas${suffix}`);
}

export function getRecetaPorToken(token: string): Promise<RecetaEmitida> {
  return request<RecetaEmitida>(`${API_URL}/recetas-emitidas/token/${encodeURIComponent(token)}`);
}

export function cambiarEstadoReceta(
  id: number,
  estado: 'APROBADO' | 'ENTREGADO' | 'ENTREGADO_INCOMPLETO' | 'RECHAZADO',
  motivo: string,
  autorizador: string
): Promise<RecetaEmitida> {
  return request<RecetaEmitida>(`${API_URL}/recetas-emitidas/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estado, motivo, autorizador }),
  });
}

// ── Geolocalización ─────────────────────────────────────────────────────

// Prótesis

export function getCatalogoProtesis(): Promise<CatalogoProtesis[]> {
  return request<CatalogoProtesis[]>(`${API_URL}/protesis-gestion/catalogo`);
}

export function getTiposProtesis(): Promise<CatalogoOpcion[]> {
  return request<CatalogoOpcion[]>(`${API_URL}/protesis-gestion/catalogo/tipos`);
}

export function getClinicasProtesis(): Promise<CatalogoOpcion[]> {
  return request<CatalogoOpcion[]>(`${API_URL}/protesis-gestion/catalogo/clinicas`);
}

function catalogoFormData(data: CatalogoProtesisPayload): FormData {
  const form = new FormData();
  form.append('nombre', data.nombre);
  form.append('descripcion', data.descripcion ?? '');
  form.append('stock', String(data.stock));
  form.append('stockMinimo', String(data.stockMinimo));
  form.append('tipoId', String(data.tipoId));
  if (data.clinicaId != null) form.append('clinicaId', String(data.clinicaId));
  if (data.imagen) form.append('imagen', data.imagen);
  return form;
}

export function crearCatalogoProtesis(data: CatalogoProtesisPayload): Promise<CatalogoProtesis> {
  return requestFormData<CatalogoProtesis>(`${API_URL}/protesis-gestion/catalogo`, catalogoFormData(data), 'POST');
}

export function actualizarCatalogoProtesis(idItem: number, data: CatalogoProtesisPayload): Promise<CatalogoProtesis> {
  return requestFormData<CatalogoProtesis>(`${API_URL}/protesis-gestion/catalogo/${idItem}`, catalogoFormData(data), 'PUT');
}

export function eliminarCatalogoProtesis(idItem: number): Promise<void> {
  return request<void>(`${API_URL}/protesis-gestion/catalogo/${idItem}`, { method: 'DELETE' });
}

export function getSolicitudesProtesisPendientes(): Promise<SolicitudProtesisPendiente[]> {
  return request<SolicitudProtesisPendiente[]>(`${API_URL}/protesis-gestion/pendientes`);
}

export function getProtesisPaciente(runCifrado: string): Promise<ProtesisVinculada[]> {
  return request<ProtesisVinculada[]>(`${API_URL}/protesis-gestion/paciente/${encodeURIComponent(runCifrado)}`);
}

export function crearSolicitudProtesis(data: CrearSolicitudProtesisPayload): Promise<SolicitudProtesisPendiente> {
  return request<SolicitudProtesisPendiente>(`${API_URL}/protesis-gestion/solicitudes`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function aprobarSolicitudProtesis(id: number): Promise<ProtesisVinculada> {
  return request<ProtesisVinculada>(`${API_URL}/protesis-gestion/solicitudes/${id}/aprobar`, {
    method: 'POST',
  });
}

export function rechazarSolicitudProtesis(id: number): Promise<void> {
  return request<void>(`${API_URL}/protesis-gestion/solicitudes/${id}/rechazar`, {
    method: 'POST',
  });
}

export function getGeoActual(runCifrado: string): Promise<any> {
  return request<any>(`${GEO_URL}/geolocalizacion/${encodeURIComponent(runCifrado)}`);
}

export function getGeoHistorial(runCifrado: string, limite = 200): Promise<any[]> {
  return request<any[]>(`${GEO_URL}/geolocalizacion/${encodeURIComponent(runCifrado)}/historial?limite=${limite}`);
}

// ── Criptografía ────────────────────────────────────────────────────────

export function encriptar(texto: string): Promise<string> {
  return requestText(`${SECURITY_URL}/user/cripto/encrypt?texto=${encodeURIComponent(texto)}`);
}

export function desencriptar(codigo: string): Promise<string> {
  return requestText(`${SECURITY_URL}/user/cripto/decrypt?codigo=${encodeURIComponent(codigo)}`);
}
