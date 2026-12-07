import { SECURITY_URL } from './config';
import type { Familiar, Paciente } from './api';

const CRIPTO_URL = `${SECURITY_URL}/user/cripto`;

function authHeader(): Record<string, string> {
  const token = sessionStorage.getItem('hydra_token') ?? localStorage.getItem('hydra_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function desencriptarDato(hash: string | null | undefined): Promise<string | null> {
  if (!hash || hash === 'null' || hash.length < 15) return hash || 'Sin registro';
  try {
    const url = `${CRIPTO_URL}/decrypt?codigo=${encodeURIComponent(hash)}`;
    const res = await fetch(url, { headers: authHeader() });
    if (!res.ok) return 'Error descifrado';
    const texto = await res.text();
    return texto.replace(/"/g, '').trim();
  } catch {
    return 'Error API';
  }
}

export async function desencriptarSeguro(hash: string | null | undefined): Promise<string | null> {
  if (!hash || hash === 'null' || hash.length < 15) return hash || null;
  try {
    const url = `${CRIPTO_URL}/decrypt?codigo=${encodeURIComponent(hash)}`;
    const res = await fetch(url, { headers: authHeader() });
    if (!res.ok) return null;
    const texto = (await res.text()).replace(/"/g, '').trim();
    if (!texto || texto.startsWith('Error') || texto === 'Sin registro') return null;
    return texto;
  } catch {
    return null;
  }
}

export async function encriptarDato(textoLimpio: string): Promise<string | null> {
  if (!textoLimpio) return null;
  try {
    const url = `${CRIPTO_URL}/encrypt?texto=${encodeURIComponent(textoLimpio)}`;
    const res = await fetch(url, { method: 'GET', headers: authHeader() });
    if (!res.ok) throw new Error(`Error encriptación: ${res.status}`);
    return await res.text();
  } catch (e) {
    console.error('Fallo de seguridad al encriptar:', e);
    throw new Error('Motor de encriptación apagado o fallando.');
  }
}

export interface UsuarioStorage {
  run?: string;
  runEncriptado?: string;
  nombre?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  correo?: string | null;
  password?: string | null;
  rolIdRol?: number;
  sucursalIdSucursal?: number;
  role?: string;
}

export function getUsuarioSesion(): UsuarioStorage | null {
  const data = sessionStorage.getItem('hydraUser') ?? localStorage.getItem('hydraUser');
  return data ? JSON.parse(data) : null;
}

export function getNombreMedico(): string {
  const user = getUsuarioSesion();
  if (user) {
    return `Dr. ${user.nombre ?? ''} ${user.apellidoPaterno ?? ''}`.trim();
  }
  return 'Cargando Médico...';
}

export interface PacienteLegible {
  runP: string;
  runPEncriptado: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  telefono: string;
  genero: string;
  edad: number | null;
  altura: number | null;
  peso: number | null;
}

export interface FamiliarLegible {
  run: string;
  runEncriptado: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  telefono: string;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

export async function obtenerPacienteLegible(p: Paciente): Promise<PacienteLegible> {
  const runEncriptado = texto(p.runP);
  const run = (await desencriptarSeguro(runEncriptado)) ?? runEncriptado;
  const correo = (await desencriptarSeguro(p.correo)) ?? texto(p.correo);
  const telefono = (await desencriptarSeguro(p.telefono)) ?? texto(p.telefono);
  return {
    runP: run,
    runPEncriptado: runEncriptado,
    nombre: texto(p.nombre),
    apellidoPaterno: texto(p.apellidoPaterno),
    apellidoMaterno: texto(p.apellidoMaterno),
    correo,
    telefono,
    genero: texto(p.genero),
    edad: p.edad ?? null,
    altura: p.altura ?? null,
    peso: p.peso ?? null,
  };
}

export async function obtenerFamiliarLegible(f: Familiar): Promise<FamiliarLegible> {
  const runEncriptado = texto(f.run);
  const run = (await desencriptarSeguro(runEncriptado)) ?? runEncriptado;
  const correo = (await desencriptarSeguro(f.correo)) ?? texto(f.correo);
  const telefono = (await desencriptarSeguro(f.telefono)) ?? texto(f.telefono);
  return {
    run,
    runEncriptado,
    nombre: texto(f.nombre),
    apellidoPaterno: texto(f.apellidoPaterno),
    apellidoMaterno: texto(f.apellidoMaterno),
    correo,
    telefono,
  };
}

export function normalizarRut(run: string | null | undefined): string {
  return (run ?? '').replace(/[.\s-]/g, '').toUpperCase();
}

export function formatearRut(run: string | null | undefined): string {
  const limpio = normalizarRut(run);
  if (limpio.length < 2) return run ?? '';
  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${limpio.slice(-1)}`;
}

export async function sha256Hex(texto: string): Promise<string> {
  const data = new TextEncoder().encode(texto);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashRun(run: string): Promise<string> {
  const limpio = run.replace(/\./g, '').replace(/ /g, '').toLowerCase();
  return sha256Hex(limpio);
}
