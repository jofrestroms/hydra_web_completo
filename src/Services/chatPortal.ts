import { requireFamiliar, requirePaciente, type FamiliarSesion, type PacienteSesion } from './auth';
import {
  eliminarAdjunto,
  enviarMensaje,
  getConversacion,
  getEmpleados,
  marcarLeido,
  subirAdjuntoMensaje,
} from './api';
import { desencriptarSeguro } from './crypto';

type ModoChat = 'paciente' | 'familiar';

interface Contacto {
  run: string;
  nombre: string;
  rolIdRol: number;
  rolDestino: 'medico' | 'cuidador';
  rolLabel: string;
}

interface Contexto {
  modo: ModoChat;
  runPaciente: string;
  nombrePaciente: string;
  rolOrigen: 'paciente' | 'familiar';
  nombreMostrar: string;
  subtituloMostrar: string;
}

let contactoActual: Contacto | null = null;
let contexto: Contexto | null = null;
let adjunto: File | null = null;
let adjuntoPreview = '';
let polling: ReturnType<typeof setInterval> | null = null;
let enviando = false;

function escaparHtml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function setTexto(id: string, valor: unknown): void {
  const el = document.getElementById(id);
  if (el) el.textContent = String(valor ?? '');
}

export function initChatPortal(modo: ModoChat): void {
  document.addEventListener('DOMContentLoaded', () => {
    const ctx = construirContexto(modo);
    if (!ctx) return;
    contexto = ctx;

    setTexto('portal-nombre', ctx.nombreMostrar);
    setTexto('portal-subtitulo', ctx.subtituloMostrar);
    setTexto('portal-role', modo === 'paciente' ? 'Paciente' : 'Familiar');
    setTexto('chat-paciente-nombre', ctx.nombrePaciente);

    document.getElementById('btn-adjunto')?.addEventListener('click', () => {
      (document.getElementById('input-adjunto') as HTMLInputElement | null)?.click();
    });

    document.getElementById('input-adjunto')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const archivo = input.files?.[0];
      if (archivo) {
        adjunto = archivo;
        adjuntoPreview = URL.createObjectURL(archivo);
        mostrarPreview();
      }
      input.value = '';
    });

    document.getElementById('btn-quitar-adjunto')?.addEventListener('click', limpiarAdjunto);

    document.getElementById('chat-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      void enviar();
    });

    void cargarContactos(ctx);
    window.addEventListener('beforeunload', detenerPolling);
  });
}

function construirContexto(modo: ModoChat): Contexto | null {
  if (modo === 'paciente') {
    const sesion: PacienteSesion | null = requirePaciente();
    if (!sesion) return null;
    return {
      modo,
      runPaciente: sesion.display.runP,
      nombrePaciente: `${sesion.display.nombre} ${sesion.display.apellidoPaterno}`.trim(),
      rolOrigen: 'paciente',
      nombreMostrar: `${sesion.display.nombre} ${sesion.display.apellidoPaterno} ${sesion.display.apellidoMaterno}`.trim(),
      subtituloMostrar: `RUN ${sesion.display.runP}`,
    };
  }

  const sesion: FamiliarSesion | null = requireFamiliar();
  if (!sesion) return null;
  if (!sesion.runPaciente) {
    window.location.href = '/seleccionar-paciente/';
    return null;
  }
  const paciente = sesion.pacienteDisplay ?? sesion.pacientes.find((p) => p.runPEncriptado === sesion.runPaciente);
  const nombrePaciente = sesion.pacienteNombre || (paciente ? `${paciente.nombre} ${paciente.apellidoPaterno}`.trim() : 'Paciente');
  return {
    modo,
    runPaciente: paciente?.runP ?? '',
    nombrePaciente,
    rolOrigen: 'familiar',
    nombreMostrar: `${sesion.display.nombre} ${sesion.display.apellidoPaterno}`.trim(),
    subtituloMostrar: 'Familiar / tutor',
  };
}

async function cargarContactos(ctx: Contexto): Promise<void> {
  const contenedor = document.getElementById('chat-contactos');
  if (!contenedor) return;
  contenedor.innerHTML = '<div class="portal-empty">Cargando contactos...</div>';

  try {
    const empleados = await getEmpleados();
    const contactos: Contacto[] = [];
    for (const emp of empleados) {
      if (emp.rolIdRol !== 2 && emp.rolIdRol !== 4) continue;
      const run = (await desencriptarSeguro(emp.run)) ?? emp.run ?? '';
      if (!run) continue;
      contactos.push({
        run,
        nombre: `${emp.nombre ?? ''} ${emp.apellidoPaterno ?? ''}`.trim() || 'Profesional de salud',
        rolIdRol: emp.rolIdRol,
        rolDestino: emp.rolIdRol === 2 ? 'medico' : 'cuidador',
        rolLabel: emp.rolIdRol === 2 ? 'Médico' : 'Cuidador',
      });
    }

    if (!contactos.length) {
      contenedor.innerHTML = '<div class="portal-empty">No hay médicos ni cuidadores disponibles.</div>';
      return;
    }

    contenedor.innerHTML = contactos
      .map(
        (c) => `
        <button type="button" class="chat-contacto" data-run="${escaparHtml(c.run)}">
          <span class="chat-contacto-avatar">${escaparHtml(c.nombre.charAt(0).toUpperCase())}</span>
          <span class="chat-contacto-info">
            <strong>${escaparHtml(c.nombre)}</strong>
            <small>${escaparHtml(c.rolLabel)}</small>
          </span>
          <i class="fa-solid fa-chevron-right"></i>
        </button>`
      )
      .join('');

    contenedor.querySelectorAll<HTMLButtonElement>('.chat-contacto').forEach((boton) => {
      boton.addEventListener('click', () => {
        const run = boton.dataset.run;
        const contacto = contactos.find((c) => c.run === run);
        if (contacto) abrirChat(ctx, contacto);
      });
    });
  } catch (error) {
    console.error(error);
    contenedor.innerHTML = '<div class="portal-empty">No se pudieron cargar los contactos.</div>';
  }
}

function abrirChat(ctx: Contexto, contacto: Contacto): void {
  contactoActual = contacto;
  limpiarAdjunto();

  document.querySelectorAll('.chat-contacto').forEach((el) => el.classList.remove('active'));
  document.querySelector(`.chat-contacto[data-run="${CSS.escape(contacto.run)}"]`)?.classList.add('active');

  const vacio = document.getElementById('chat-vacio');
  const conversacion = document.getElementById('chat-conversacion');
  if (vacio) vacio.hidden = true;
  if (conversacion) conversacion.hidden = false;

  setTexto('chat-contacto-nombre', contacto.nombre);
  setTexto('chat-contacto-rol', contacto.rolLabel);
  void cargarConversacion(ctx);
  detenerPolling();
  polling = setInterval(() => void cargarConversacion(ctx), ctx.modo === 'paciente' ? 5000 : 8000);
}

async function cargarConversacion(ctx: Contexto): Promise<void> {
  if (!contactoActual) return;
  try {
    const historial =
      ctx.modo === 'paciente'
        ? await getConversacion(ctx.runPaciente, contactoActual.run)
        : await getConversacion(contactoActual.run, ctx.runPaciente);
    renderMensajes(ctx, Array.isArray(historial) ? historial : []);
    await marcarLeidos(ctx, Array.isArray(historial) ? historial : []);
  } catch (error) {
    console.error(error);
  }
}

function renderMensajes(ctx: Contexto, mensajes: any[]): void {
  const contenedor = document.getElementById('chat-mensajes');
  if (!contenedor) return;

  if (!mensajes.length) {
    contenedor.innerHTML = '<div class="portal-empty">No hay mensajes todavía. Envía el primero para iniciar.</div>';
    return;
  }

  contenedor.innerHTML = mensajes
    .map((m) => {
      const propio = m.rolOrigen === ctx.rolOrigen;
      const fecha = m.creadoEn ? new Date(m.creadoEn).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const adjuntoHtml = m.adjuntoUrl
        ? `<a href="${escaparHtml(m.adjuntoUrl)}" target="_blank" rel="noopener"><img src="${escaparHtml(m.adjuntoUrl)}" class="chat-adjunto" alt="Adjunto" /></a>`
        : '';
      return `
        <div class="chat-burbuja ${propio ? 'propia' : 'ajena'}">
          <div class="chat-burbuja-contenido">
            ${adjuntoHtml}
            ${m.contenido ? `<span>${escaparHtml(m.contenido)}</span>` : ''}
          </div>
          <div class="chat-burbuja-hora">${escaparHtml(fecha)}${m.leido ? ' · Leído' : ''}</div>
        </div>`;
    })
    .join('');
  contenedor.scrollTop = contenedor.scrollHeight;
}

async function marcarLeidos(ctx: Contexto, mensajes: any[]): Promise<void> {
  for (const m of mensajes) {
    if (!m.leido && m.rolOrigen !== ctx.rolOrigen && m.id) {
      try {
        await marcarLeido(m.id);
      } catch {
        /* sin bloquear el chat */
      }
    }
  }
}

async function enviar(): Promise<void> {
  if (!contexto || !contactoActual || enviando) return;
  const input = document.getElementById('chat-texto') as HTMLInputElement | null;
  const texto = input?.value.trim() ?? '';
  if (!texto && !adjunto) return;

  enviando = true;
  const boton = document.getElementById('btn-enviar') as HTMLButtonElement | null;
  if (boton) boton.disabled = true;

  let urlAdjunto: string | null = null;
  try {
    if (adjunto) {
      const info = await subirAdjuntoMensaje(contexto.runPaciente, contactoActual.run, adjunto);
      urlAdjunto = info.url;
    }

    await enviarMensaje({
      remitenteRun: contexto.runPaciente,
      rolOrigen: contexto.rolOrigen,
      destinatarioRun: contactoActual.run,
      rolDestino: contactoActual.rolDestino,
      contenido: texto || null,
      adjuntoUrl: urlAdjunto,
      adjuntoNombre: adjunto ? adjunto.name : null,
    });

    if (input) input.value = '';
    limpiarAdjunto();
    await cargarConversacion(contexto);
  } catch (error) {
    console.error(error);
    if (urlAdjunto) {
      try {
        await eliminarAdjunto(urlAdjunto);
      } catch {
        /* ignorar */
      }
    }
    alert('No se pudo enviar el mensaje. Intenta de nuevo.');
  } finally {
    enviando = false;
    if (boton) boton.disabled = false;
  }
}

function mostrarPreview(): void {
  const preview = document.getElementById('chat-preview');
  const img = document.getElementById('chat-preview-img') as HTMLImageElement | null;
  if (img) img.src = adjuntoPreview;
  if (preview) preview.hidden = false;
}

function limpiarAdjunto(): void {
  if (adjuntoPreview) URL.revokeObjectURL(adjuntoPreview);
  adjunto = null;
  adjuntoPreview = '';
  const preview = document.getElementById('chat-preview');
  if (preview) preview.hidden = true;
}

function detenerPolling(): void {
  if (polling) {
    clearInterval(polling);
    polling = null;
  }
}
