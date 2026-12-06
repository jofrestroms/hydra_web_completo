import { AUTH_URL } from './config';
import {
  getEmpleados,
  getEmpleadosFarmacia,
  getFamiliares,
  getPacientes,
  getPacientesDeFamiliar,
  type Empleado,
  type EmpleadoFarmacia,
  type Familiar,
  type Paciente,
} from './api';
import {
  desencriptarSeguro,
  normalizarRut,
  obtenerFamiliarLegible,
  obtenerPacienteLegible,
  type FamiliarLegible,
  type PacienteLegible,
  type UsuarioStorage,
} from './crypto';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  role: string;
  run?: string;
  sucursal?: number;
}

export interface PacienteSesion {
  tipo: 'paciente';
  dbId: string;
  display: PacienteLegible;
}

export interface FamiliarSesion {
  tipo: 'familiar';
  runFamiliar: string;
  display: FamiliarLegible;
  pacientes: PacienteLegible[];
  runPaciente?: string;
  pacienteNombre?: string;
  pacienteDisplay?: PacienteLegible;
}

export type PortalSesion = PacienteSesion | FamiliarSesion;

export interface FarmaciaSesion {
  tipo: 'farmacia';
  runEf: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  farmaciasIdFarmacias: number | null;
}

export function getAccessToken(): string | null {
  return localStorage.getItem('hydra_token');
}

export function getRefreshToken(): string | null {
  return localStorage.getItem('hydra_refresh');
}

export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem('hydra_token', accessToken);
  localStorage.setItem('hydra_refresh', refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem('hydra_token');
  localStorage.removeItem('hydra_refresh');
  localStorage.removeItem('hydraUser');
  localStorage.removeItem('hydra_sesion');
  localStorage.removeItem('hydra_farmacia');
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function getCurrentRole(): string | null {
  try {
    const raw = localStorage.getItem('hydraUser');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

export function codigoRol(rolIdRol?: number | null): string {
  switch (rolIdRol) {
    case 1:
      return 'ADMIN';
    case 2:
      return 'MEDICO';
    case 3:
      return 'AUTORIZADOR';
    case 4:
      return 'CUIDADOR';
    default:
      return 'MEDICO';
  }
}

function rutaPorRol(role: string | null): string {
  switch (role) {
    case 'ADMIN':
      return '/admin/';
    case 'AUTORIZADOR':
      return '/autorizador/';
    case 'CUIDADOR':
      return '/cuidador/';
    default:
      return '/home/';
  }
}

export async function login(
  email: string,
  password: string,
  rol: string = 'MEDICO',
  runP: string = ''
): Promise<AuthTokens> {
  const res = await fetch(`${AUTH_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, rol, runP }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login fallo');
  }

  const data: AuthTokens = await res.json();
  setTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function loginStaff(
  email: string,
  password: string
): Promise<{ role: string; user: UsuarioStorage }> {
  clearTokens();
  const emailNormalizado = email.trim().toLowerCase();

  let tokens: AuthTokens | null = null;
  try {
    tokens = await login(email.trim(), password);
  } catch {
    tokens = null;
  }

  let empleados: Empleado[] = [];
  try {
    empleados = await getEmpleados();
  } catch {
    empleados = [];
  }

  let encontrado: Empleado | undefined;
  for (const emp of empleados) {
    const correo = (await desencriptarSeguro(emp.correo)) ?? emp.correo ?? '';
    if (correo.trim().toLowerCase() === emailNormalizado) {
      encontrado = emp;
      break;
    }
  }

  if (!tokens) {
    if (!encontrado) throw new Error('Correo o contraseña incorrectos.');
    const guardada = (await desencriptarSeguro(encontrado.password)) ?? encontrado.password ?? '';
    if (guardada !== password) throw new Error('Correo o contraseña incorrectos.');
  }

  const role = tokens?.role ?? codigoRol(encontrado?.rolIdRol);
  const user: UsuarioStorage = {
    run: (await desencriptarSeguro(encontrado?.run)) ?? encontrado?.run ?? '',
    runEncriptado: encontrado?.run ?? '',
    nombre: encontrado?.nombre ?? '',
    apellidoPaterno: encontrado?.apellidoPaterno ?? '',
    apellidoMaterno: encontrado?.apellidoMaterno ?? '',
    correo: email.trim(),
    rolIdRol: encontrado?.rolIdRol,
    sucursalIdSucursal: encontrado?.sucursalIdSucursal,
    role,
  };

  localStorage.setItem('hydraUser', JSON.stringify(user));
  if (!tokens) {
    localStorage.removeItem('hydra_token');
    localStorage.removeItem('hydra_refresh');
  }
  return { role, user };
}

async function loginPacienteJwt(run: string, password: string): Promise<AuthTokens> {
  const res = await fetch(`${AUTH_URL}/login-paciente`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ run, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login paciente fallo');
  }
  const data: AuthTokens = await res.json();
  setTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function loginPaciente(run: string, password: string): Promise<PacienteSesion> {
  clearTokens();
  const runInput = run.trim();
  const runNormalizado = normalizarRut(runInput);

  let jwt: AuthTokens | null = null;
  try {
    jwt = await loginPacienteJwt(runInput, password);
  } catch {
    jwt = null;
  }

  let pacientes: Paciente[] = [];
  try {
    pacientes = await getPacientes();
  } catch {
    pacientes = [];
  }

  let paciente: Paciente | undefined;
  if (jwt?.run) {
    paciente = pacientes.find((p) => p.runP === jwt!.run);
  }
  if (!paciente) {
    for (const p of pacientes) {
      const runPlano = (await desencriptarSeguro(p.runP)) ?? p.runP ?? '';
      if (normalizarRut(runPlano) === runNormalizado) {
        paciente = p;
        break;
      }
    }
  }

  if (!paciente) {
    clearTokens();
    throw new Error('RUN o contraseña incorrectos.');
  }

  if (!jwt) {
    const guardada = (await desencriptarSeguro(paciente.password)) ?? paciente.password ?? '';
    if (guardada !== password) {
      clearTokens();
      throw new Error('RUN o contraseña incorrectos.');
    }
  }

  const display = await obtenerPacienteLegible(paciente);
  const sesion: PacienteSesion = { tipo: 'paciente', dbId: paciente.runP ?? '', display };
  localStorage.setItem('hydra_sesion', JSON.stringify(sesion));
  if (!jwt) {
    localStorage.removeItem('hydra_token');
    localStorage.removeItem('hydra_refresh');
  }
  return sesion;
}

async function loginFamiliarJwt(run: string, password: string): Promise<AuthTokens> {
  const res = await fetch(`${AUTH_URL}/login-familiar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ run, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login familiar fallo');
  }
  const data: AuthTokens = await res.json();
  setTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function loginFamiliar(run: string, password: string): Promise<FamiliarSesion> {
  clearTokens();
  const runInput = run.trim();
  const runNormalizado = normalizarRut(runInput);

  let jwt: AuthTokens | null = null;
  try {
    jwt = await loginFamiliarJwt(runInput, password);
  } catch {
    jwt = null;
  }

  let familiares: Familiar[] = [];
  try {
    familiares = await getFamiliares();
  } catch {
    familiares = [];
  }

  let familiar: Familiar | undefined;
  if (jwt?.run) {
    familiar = familiares.find((f) => f.run === jwt!.run);
  }
  if (!familiar) {
    for (const f of familiares) {
      const runPlano = (await desencriptarSeguro(f.run)) ?? f.run ?? '';
      if (normalizarRut(runPlano) === runNormalizado) {
        familiar = f;
        break;
      }
    }
  }

  if (!familiar) {
    clearTokens();
    throw new Error('RUN o contraseña incorrectos.');
  }

  if (!jwt) {
    const guardada = (await desencriptarSeguro(familiar.password)) ?? familiar.password ?? '';
    if (guardada !== password) {
      clearTokens();
      throw new Error('RUN o contraseña incorrectos.');
    }
  }

  let pacientes: Paciente[] = [];
  try {
    pacientes = await getPacientesDeFamiliar(familiar.run ?? '');
  } catch {
    pacientes = [];
  }
  if (!pacientes.length) {
    clearTokens();
    throw new Error('El familiar no tiene pacientes asignados.');
  }

  const pacientesLegibles = await Promise.all(pacientes.map((p) => obtenerPacienteLegible(p)));
  const display = await obtenerFamiliarLegible(familiar);
  const sesion: FamiliarSesion = {
    tipo: 'familiar',
    runFamiliar: familiar.run ?? '',
    display,
    pacientes: pacientesLegibles,
  };
  localStorage.setItem('hydra_sesion', JSON.stringify(sesion));
  if (!jwt) {
    localStorage.removeItem('hydra_token');
    localStorage.removeItem('hydra_refresh');
  }
  return sesion;
}

export async function loginFarmacia(email: string, password: string): Promise<FarmaciaSesion> {
  clearTokens();
  const correoNormalizado = email.trim().toLowerCase();
  const empleados = await getEmpleadosFarmacia();

  let encontrado: EmpleadoFarmacia | undefined;
  for (const emp of empleados) {
    const correo = (await desencriptarSeguro(emp.correo)) ?? emp.correo ?? '';
    if (correo.trim().toLowerCase() === correoNormalizado) {
      encontrado = emp;
      break;
    }
  }
  if (!encontrado) throw new Error('Correo o contraseña incorrectos.');

  const guardada = (await desencriptarSeguro(encontrado.password)) ?? encontrado.password ?? '';
  if (guardada !== password) throw new Error('Correo o contraseña incorrectos.');

  const sesion: FarmaciaSesion = {
    tipo: 'farmacia',
    runEf: (await desencriptarSeguro(encontrado.runEf)) ?? encontrado.runEf ?? '',
    nombre: encontrado.nombre ?? '',
    apellidoPaterno: encontrado.apellidoPaterno ?? '',
    apellidoMaterno: encontrado.apellidoMaterno ?? '',
    correo: email.trim(),
    farmaciasIdFarmacias: encontrado.farmaciasIdFarmacias ?? null,
  };
  localStorage.setItem('hydra_farmacia', JSON.stringify(sesion));
  localStorage.setItem(
    'hydraUser',
    JSON.stringify({
      nombre: sesion.nombre,
      apellidoPaterno: sesion.apellidoPaterno,
      apellidoMaterno: sesion.apellidoMaterno,
      correo: sesion.correo,
      role: 'FARMACIA',
    })
  );
  return sesion;
}

export function getSesionPortal(): PortalSesion | null {
  try {
    const raw = localStorage.getItem('hydra_sesion');
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.tipo === 'paciente' && data.dbId) return data as PacienteSesion;
    if (data?.tipo === 'familiar' && data.runFamiliar) return data as FamiliarSesion;
    return null;
  } catch {
    return null;
  }
}

export function getFarmaciaSesion(): FarmaciaSesion | null {
  try {
    const raw = localStorage.getItem('hydra_farmacia');
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.tipo === 'farmacia' ? (data as FarmaciaSesion) : null;
  } catch {
    return null;
  }
}

export function actualizarSesionPortal(parcial: Partial<PortalSesion>): PortalSesion | null {
  const actual = getSesionPortal();
  if (!actual) return null;
  const actualizada = { ...actual, ...parcial } as PortalSesion;
  localStorage.setItem('hydra_sesion', JSON.stringify(actualizada));
  return actualizada;
}

export function rutaInicial(): string {
  if (getFarmaciaSesion()) return '/farmacia/';
  const sesion = getSesionPortal();
  if (sesion?.tipo === 'paciente') return '/perfil/';
  if (sesion?.tipo === 'familiar') {
    return sesion.runPaciente ? '/dashboard-familiar/' : '/seleccionar-paciente/';
  }
  const role = getCurrentRole();
  return role ? rutaPorRol(role) : '/login/';
}

export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  const valor = next.trim();
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.includes('\\')) return null;
  try {
    const url = new URL(valor, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function rutaPostLogin(next?: string | null): string {
  return safeNextPath(next) ?? rutaInicial();
}

export function requireRol(...roles: string[]): string | null {
  const role = getCurrentRole();
  if (!role) {
    window.location.href = '/login/';
    return null;
  }
  if (!roles.includes(role)) {
    window.location.href = rutaInicial();
    return null;
  }
  return role;
}

export function requirePaciente(): PacienteSesion | null {
  const sesion = getSesionPortal();
  if (!sesion || sesion.tipo !== 'paciente') {
    window.location.href = '/login/';
    return null;
  }
  return sesion;
}

export function requireFamiliar(): FamiliarSesion | null {
  const sesion = getSesionPortal();
  if (!sesion || sesion.tipo !== 'familiar') {
    window.location.href = '/login/';
    return null;
  }
  return sesion;
}

export function requireFarmacia(): FarmaciaSesion | null {
  const sesion = getFarmaciaSesion();
  if (!sesion) {
    window.location.href = '/login/';
    return null;
  }
  return sesion;
}

export function logout(): void {
  clearTokens();
  window.location.href = '/login/';
}

export async function refresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${AUTH_URL}/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      clearTokens();
      return false;
    }

    const data = await res.json();
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}
