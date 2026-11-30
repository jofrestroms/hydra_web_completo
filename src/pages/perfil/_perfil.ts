import { requirePaciente } from '../../Services/auth';
import {
  getDocumentos,
  getFotoPerfil,
  getRecetas,
  subirDocumento,
  subirFotoPerfilBase64,
  type DocumentoInfo,
  type RecetaEmitida,
} from '../../Services/api';
import { WEB_BASE_URL } from '../../Services/config';
import type { PacienteLegible } from '../../Services/crypto';

const ESTADOS: Record<string, { label: string; clase: string }> = {
  PENDIENTE: { label: 'Pendiente', clase: 'badge-pendiente' },
  APROBADO: { label: 'Aprobada', clase: 'badge-pendiente' },
  ENTREGADO: { label: 'Entregada', clase: 'badge-entregado' },
  ENTREGADO_INCOMPLETO: { label: 'Entregada incompleta', clase: 'badge-incompleto' },
  RECHAZADO: { label: 'Rechazada', clase: 'badge-rechazado' },
};

function escaparHtml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatoFecha(valor?: string | null): string {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function setTexto(id: string, valor: unknown): void {
  const el = document.getElementById(id);
  if (el) el.textContent = String(valor ?? '—');
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'success' | 'warning'): void {
  const alerta = document.getElementById('perfil-alerta');
  if (!alerta) return;
  alerta.className = `portal-alert ${tipo}`;
  alerta.textContent = mensaje;
  alerta.hidden = false;
}

function ocultarAlerta(): void {
  const alerta = document.getElementById('perfil-alerta');
  if (alerta) alerta.hidden = true;
}

export function initPerfil(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const sesion = requirePaciente();
    if (!sesion) return;
    const display = sesion.display;

    poblarPerfil(display);
    void cargarDocumentos(display.runP);
    void cargarRecetas(display);
    void cargarFoto(display.runP);

    document.getElementById('btn-cambiar-foto')?.addEventListener('click', () => {
      (document.getElementById('input-foto') as HTMLInputElement | null)?.click();
    });

    document.getElementById('input-foto')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const archivo = input.files?.[0];
      if (archivo) void cambiarFoto(display.runP, archivo);
      input.value = '';
    });

    document.getElementById('btn-subir-documento')?.addEventListener('click', () => {
      (document.getElementById('input-documento') as HTMLInputElement | null)?.click();
    });

    document.getElementById('input-documento')?.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const archivo = input.files?.[0];
      if (archivo) void subirNuevoDocumento(display.runP, archivo);
      input.value = '';
    });

    document.getElementById('btn-recargar-recetas')?.addEventListener('click', () => {
      void cargarRecetas(display);
    });
  });

  function poblarPerfil(display: PacienteLegible): void {
    const nombreCompleto = `${display.nombre} ${display.apellidoPaterno} ${display.apellidoMaterno}`.trim() || 'Paciente';
    const iniciales = `${display.nombre.charAt(0)}${display.apellidoPaterno.charAt(0)}`.toUpperCase() || '--';

    setTexto('portal-nombre', nombreCompleto);
    setTexto('portal-subtitulo', `RUN ${display.runP}`);
    setTexto('portal-role', 'Paciente');
    setTexto('perfil-nombre', nombreCompleto);
    setTexto('perfil-run', `RUN: ${display.runP}`);
    setTexto('perfil-correo', display.correo || '—');
    setTexto('perfil-telefono', display.telefono || '—');
    setTexto('perfil-iniciales', iniciales);
    setTexto('dato-nombre', nombreCompleto);
    setTexto('dato-run', display.runP);
    setTexto('dato-edad', display.edad ? `${display.edad} años` : '—');
    setTexto('dato-genero', display.genero === 'M' ? 'Masculino' : display.genero === 'F' ? 'Femenino' : '—');
    setTexto('dato-altura', display.altura ? `${display.altura} cm` : '—');
    setTexto('dato-peso', display.peso ? `${display.peso} kg` : '—');
  }

  async function cargarFoto(runPlano: string): Promise<void> {
    const url = await getFotoPerfil(runPlano);
    if (!url) return;
    const img = document.getElementById('perfil-foto') as HTMLImageElement | null;
    const iniciales = document.getElementById('perfil-iniciales');
    if (img) {
      img.src = url;
      img.hidden = false;
      img.onerror = () => {
        img.hidden = true;
        if (iniciales) iniciales.hidden = false;
      };
    }
    if (iniciales) iniciales.hidden = true;
  }

  async function cargarDocumentos(runPlano: string): Promise<void> {
    const contenedor = document.getElementById('lista-documentos');
    if (!contenedor) return;
    contenedor.innerHTML = '<div class="portal-empty">Cargando documentos...</div>';

    try {
      const documentos = await getDocumentos(runPlano);
      if (!documentos.length) {
        contenedor.innerHTML = '<div class="portal-empty">Aún no tienes documentos cargados.</div>';
        return;
      }
      contenedor.innerHTML = documentos
        .map(
          (doc: DocumentoInfo) => `
            <div class="portal-list-item">
              <div>
                <strong>${escaparHtml(doc.nombre)}</strong>
                <small>${escaparHtml(formatoFecha(doc.fechaCreacion))}</small>
              </div>
              <a class="portal-btn small outline" href="${escaparHtml(doc.url)}" target="_blank" rel="noopener">
                <i class="fa-solid fa-download"></i> Abrir
              </a>
            </div>`
        )
        .join('');
    } catch (error) {
      console.error(error);
      contenedor.innerHTML = '<div class="portal-empty">No se pudieron cargar los documentos.</div>';
    }
  }

  async function cargarRecetas(display: PacienteLegible): Promise<void> {
    const contenedor = document.getElementById('lista-recetas');
    if (!contenedor) return;
    contenedor.innerHTML = '<div class="portal-empty">Cargando recetas...</div>';

    try {
      const recetas = await getRecetas(display.runP);
      if (!recetas.length) {
        contenedor.innerHTML = '<div class="portal-empty">Aún no tienes recetas emitidas.</div>';
        return;
      }
      contenedor.innerHTML = recetas.map((receta) => renderReceta(receta)).join('');
    } catch (error) {
      console.error(error);
      contenedor.innerHTML = '<div class="portal-empty">No se pudieron cargar las recetas.</div>';
    }
  }

  function renderReceta(receta: RecetaEmitida): string {
    const estado = ESTADOS[receta.estado] ?? { label: receta.estado, clase: 'badge-pendiente' };
    const viewer = receta.viewerUrl || `${WEB_BASE_URL}/receta/?token=${encodeURIComponent(receta.token)}`;
    const medicamentos = Array.isArray(receta.medicamentos) ? receta.medicamentos : [];
    const detalleMeds = medicamentos
      .slice(0, 3)
      .map((m) => `<span>${escaparHtml(m.medicamento)} · ${escaparHtml(m.dosis)}</span>`)
      .join('');
    const restantes = medicamentos.length > 3 ? `<small>+${medicamentos.length - 3} medicamentos</small>` : '';
    const motivo =
      receta.estado === 'ENTREGADO_INCOMPLETO' || receta.estado === 'RECHAZADO'
        ? `<div class="receta-motivo"><i class="fa-solid fa-circle-exclamation"></i> ${escaparHtml(receta.motivo || 'Sin motivo registrado')}</div>`
        : '';
    const pdf =
      receta.pdfUrl && receta.estado !== 'RECHAZADO'
        ? `<a class="portal-btn small outline" href="${escaparHtml(receta.pdfUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i> PDF</a>`
        : '';

    return `
      <article class="receta-item">
        <div class="receta-top">
          <div>
            <strong>Receta ${escaparHtml(receta.token.slice(0, 8))}</strong>
            <small>${escaparHtml(formatoFecha(receta.creadoEn))}${receta.medicoNombre ? ` · ${escaparHtml(receta.medicoNombre)}` : ''}</small>
          </div>
          <span class="badge ${estado.clase}">${escaparHtml(estado.label)}</span>
        </div>
        <div class="receta-meds">
          ${detalleMeds || '<span>Sin medicamentos registrados</span>'}
          ${restantes}
        </div>
        ${receta.indicaciones ? `<p class="receta-indicaciones">${escaparHtml(receta.indicaciones)}</p>` : ''}
        ${motivo}
        <div class="receta-acciones">
          <a class="portal-btn small ghost" href="${escaparHtml(viewer)}" target="_blank" rel="noopener">
            <i class="fa-solid fa-qrcode"></i> Ver receta
          </a>
          ${pdf}
        </div>
      </article>`;
  }

  async function subirNuevoDocumento(runPlano: string, archivo: File): Promise<void> {
    ocultarAlerta();
    const boton = document.getElementById('btn-subir-documento') as HTMLButtonElement | null;
    if (boton) boton.disabled = true;
    try {
      await subirDocumento(runPlano, archivo);
      mostrarAlerta('Documento subido correctamente.', 'success');
      await cargarDocumentos(runPlano);
    } catch (error) {
      mostrarAlerta(error instanceof Error ? error.message : 'No se pudo subir el documento.', 'error');
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  async function cambiarFoto(runPlano: string, archivo: File): Promise<void> {
    ocultarAlerta();
    const boton = document.getElementById('btn-cambiar-foto') as HTMLButtonElement | null;
    if (boton) boton.disabled = true;

    try {
      const dataUrl = await leerComoDataUrl(archivo);
      const img = document.getElementById('perfil-foto') as HTMLImageElement | null;
      const iniciales = document.getElementById('perfil-iniciales');
      if (img) {
        img.src = dataUrl;
        img.hidden = false;
      }
      if (iniciales) iniciales.hidden = true;

      const nombreArchivo = `perfil_${Date.now()}.${extension(archivo.name)}`;
      const respuesta = await subirFotoPerfilBase64(runPlano, nombreArchivo, dataUrl);
      if (respuesta?.url && img) img.src = respuesta.url;
      mostrarAlerta('Foto de perfil actualizada.', 'success');
    } catch (error) {
      mostrarAlerta(error instanceof Error ? error.message : 'No se pudo actualizar la foto.', 'error');
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  function extension(nombre: string): string {
    const partes = nombre.split('.');
    return partes.length > 1 ? partes.pop()!.toLowerCase() : 'jpg';
  }

  function leerComoDataUrl(archivo: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      lector.readAsDataURL(archivo);
    });
  }
}
