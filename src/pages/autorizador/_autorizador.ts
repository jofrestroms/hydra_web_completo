import { desencriptarSeguro, getUsuarioSesion } from '../../Services/crypto';
import {
  aprobarSolicitudProtesis,
  cambiarEstadoReceta,
  getRecetas,
  getSolicitudesProtesisPendientes,
  rechazarSolicitudProtesis,
} from '../../Services/api';
import type { RecetaEmitida, SolicitudProtesisPendiente } from '../../Services/api';
import { requireRol } from '../../Services/auth';
import { WEB_BASE_URL } from '../../Services/config';

let solicitudesProtesisPendientes: SolicitudProtesisPendiente[] = [];
let accionRecetaPendiente: { id: number; estado: 'RECHAZADO' } | null = null;
interface FinanzasPaciente { prevision: string; seguro: string; cobertura: string; }

export function initAutorizador(): void {
  if (!requireRol('AUTORIZADOR')) return;

  document.addEventListener('DOMContentLoaded', () => {
    const usuario = getUsuarioSesion();
    const el = document.getElementById('auth-name-sidebar');
    if (el && usuario) {
      const nombre = `${usuario.nombre || ''} ${usuario.apellidoPaterno || ''}`.trim();
      el.innerText = `Autorizador: ${nombre || usuario.correo || 'Usuario'}`;
    }
    document.getElementById('lista-recetas-pendientes')?.addEventListener('click', manejarAccionReceta);
    document.getElementById('auth-modal-cancelar')?.addEventListener('click', cerrarModalReceta);
    document.getElementById('auth-modal-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      void confirmarModalReceta();
    });
    cargarRecetas();
    renderizarSolicitudesProtesis();
  });

  function escaparHtml(valor: unknown): string {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function estadoRecetaLegible(estado: string): { texto: string; color: string; fondo: string } {
    const mapa: Record<string, { texto: string; color: string; fondo: string }> = {
      PENDIENTE: { texto: 'Pendiente', color: '#b45309', fondo: '#fef3c7' },
      APROBADO: { texto: 'Aprobada', color: '#2563eb', fondo: '#dbeafe' },
      ENTREGADO: { texto: 'Entregada', color: '#15803d', fondo: '#dcfce7' },
      ENTREGADO_INCOMPLETO: { texto: 'Entregada incompleta', color: '#a16207', fondo: '#fef9c3' },
      RECHAZADO: { texto: 'Rechazada', color: '#b91c1c', fondo: '#fee2e2' },
    };
    return mapa[estado] || { texto: estado || 'Sin estado', color: '#475569', fondo: '#f1f5f9' };
  }

  function formatoFechaReceta(valor?: string | null): string {
    if (!valor) return '-';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    return fecha.toLocaleString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function cargarRecetas(): Promise<void> {
    const tbody = document.getElementById('lista-recetas-pendientes');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;">Cargando recetas...</td></tr>';

    try {
      const recetas = await getRecetas();
      renderizarRecetas(Array.isArray(recetas) ? recetas : []);
    } catch (e) {
      console.error('Error al cargar recetas:', e);
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#b91c1c;">No se pudieron cargar las recetas. Verifica la conexión con el servidor.</td></tr>';
    }
  }

  function renderizarRecetas(recetas: RecetaEmitida[]): void {
    const tbody = document.getElementById('lista-recetas-pendientes');
    if (!tbody) return;

    if (!recetas.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;">No hay recetas emitidas actualmente.</td></tr>';
      return;
    }

    tbody.innerHTML = recetas
      .map((r) => {
        const estado = estadoRecetaLegible(r.estado);
        const meds = Array.isArray(r.medicamentos)
          ? r.medicamentos
              .map((m) => `${escaparHtml(m.medicamento)} (${escaparHtml(m.dosis)})`)
              .join('<br>')
          : '';
        const motivo = r.motivo && (r.estado === 'RECHAZADO' || r.estado === 'ENTREGADO_INCOMPLETO')
          ? `<br><span style="font-size: 11px; color: #64748b;">Motivo: ${escaparHtml(r.motivo)}</span>`
          : '';
        const viewer = r.viewerUrl || `${WEB_BASE_URL}/receta/?token=${encodeURIComponent(r.token)}`;
        const decision = r.estado === 'PENDIENTE' ? `
          <button class="btn-action" style="background-color:#10b981;color:white;border:none;padding:6px 12px;font-size:12px;" data-estado-receta="APROBADO" data-id="${Number(r.id)}">
            <i class="fa-solid fa-check"></i> Aprobar
          </button>
          <button class="btn-action outline" style="color:#ef4444;border-color:#ef4444;padding:6px 12px;font-size:12px;" data-estado-receta="RECHAZADO" data-id="${Number(r.id)}">
            <i class="fa-solid fa-xmark"></i> Rechazar
          </button>
        ` : '';
        const acciones = `
          ${decision}
          <button class="btn-action outline" style="color:#2563eb;border-color:#2563eb;padding:6px 12px;font-size:12px;" data-url="${escaparHtml(viewer)}" onclick="window.open(this.dataset.url, '_blank')">
            <i class="fa-solid fa-qrcode"></i> Ver / QR
          </button>
          ${
            r.pdfUrl
              ? `<button class="btn-action outline" style="color:#16a34a;border-color:#16a34a;padding:6px 12px;font-size:12px;" data-url="${escaparHtml(r.pdfUrl)}" onclick="window.open(this.dataset.url, '_blank')"><i class="fa-solid fa-file-pdf"></i> PDF</button>`
              : ''
          }
        `;

        return `<tr>
          <td><strong>${escaparHtml(r.pacienteNombre)}</strong></td>
          <td>${escaparHtml(formatoFechaReceta(r.creadoEn))}</td>
          <td><span style="background:${estado.fondo};color:${estado.color};padding:4px 10px;border-radius:12px;font-size:11px;font-weight:700;">${escaparHtml(estado.texto)}</span>${motivo}</td>
          <td style="font-size:12px;line-height:1.4;">${meds || '-'}</td>
          <td style="display:flex;gap:8px;flex-wrap:wrap;">${acciones}</td>
        </tr>`;
      })
      .join('');
  }

  (window as any).recargarRecetas = cargarRecetas;

  function nombreAutorizador(): string {
    const usuario = getUsuarioSesion();
    const nombre = `${usuario?.nombre || ''} ${usuario?.apellidoPaterno || ''}`.trim();
    return nombre || usuario?.correo || 'Autorizador';
  }

  function mostrarMensajeRecetas(mensaje: string, error = false): void {
    const alerta = document.getElementById('auth-recetas-alerta');
    if (!alerta) return;
    alerta.textContent = mensaje;
    alerta.style.display = 'block';
    alerta.style.color = error ? '#b91c1c' : '#15803d';
  }

  function manejarAccionReceta(event: Event): void {
    const boton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-estado-receta]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    const estado = boton.dataset.estadoReceta as 'APROBADO' | 'RECHAZADO' | undefined;
    if (!id || !estado) return;
    if (estado === 'APROBADO') {
      void aplicarDecisionReceta(id, estado, '');
      return;
    }
    abrirModalReceta(id);
  }

  function abrirModalReceta(id: number): void {
    const modal = document.getElementById('auth-modal-motivo') as HTMLDialogElement | null;
    if (!modal) return;
    accionRecetaPendiente = { id, estado: 'RECHAZADO' };
    const texto = document.getElementById('auth-modal-motivo-texto') as HTMLTextAreaElement | null;
    const error = document.getElementById('auth-modal-error');
    if (texto) texto.value = '';
    if (error) error.hidden = true;
    modal.showModal();
  }

  function cerrarModalReceta(): void {
    const modal = document.getElementById('auth-modal-motivo') as HTMLDialogElement | null;
    modal?.close();
    accionRecetaPendiente = null;
  }

  async function confirmarModalReceta(): Promise<void> {
    const accion = accionRecetaPendiente;
    if (!accion) return;
    const motivo = (document.getElementById('auth-modal-motivo-texto') as HTMLTextAreaElement | null)?.value.trim() ?? '';
    const error = document.getElementById('auth-modal-error');
    if (!motivo) {
      if (error) {
        error.textContent = 'Debe indicar el motivo del rechazo.';
        error.hidden = false;
      }
      return;
    }
    cerrarModalReceta();
    await aplicarDecisionReceta(accion.id, accion.estado, motivo);
  }

  async function aplicarDecisionReceta(id: number, estado: 'APROBADO' | 'RECHAZADO', motivo: string): Promise<void> {
    try {
      const respuesta = await cambiarEstadoReceta(id, estado, motivo, nombreAutorizador());
      const texto = respuesta.mensaje || (estado === 'APROBADO'
        ? 'Receta aprobada. Ya puede ser entregada por Farmacia.'
        : 'Receta rechazada. El QR quedó bloqueado.');
      mostrarMensajeRecetas(texto);
      await cargarRecetas();
    } catch (e) {
      mostrarMensajeRecetas(e instanceof Error ? e.message : 'No se pudo actualizar la receta.', true);
    }
  }

  async function renderizarSolicitudesProtesis(): Promise<void> {
    const tbody = document.getElementById('lista-solicitudes-pendientes') as HTMLTableSectionElement | null;
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;">Cargando órdenes de prótesis...</td></tr>';

    try {
      const data = await getSolicitudesProtesisPendientes();
      solicitudesProtesisPendientes = Array.isArray(data) ? data : [];

      if (solicitudesProtesisPendientes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;">No hay órdenes de prótesis pendientes.</td></tr>';
        return;
      }

      const filas = await Promise.all(solicitudesProtesisPendientes.map(async (s) => {
        const rut = (await desencriptarSeguro(s.pacienteRunP)) ?? s.pacienteRunP;
        return `<tr>
          <td><strong>${escaparHtml(rut)}</strong><br><span style="font-size:11px;color:#64748b;">${escaparHtml(s.pacienteNombre)}</span></td>
          <td><strong style="color:#0f172a;">${escaparHtml(s.modelo)}</strong></td>
          <td style="font-size:12px;color:#475569;max-width:250px;">${escaparHtml(s.justificacion)}</td>
          <td style="color:#16a34a;font-weight:600;">${escaparHtml(s.costo)} CLP</td>
          <td style="display:flex;gap:8px;">
            <button class="btn-action" style="background-color:#10b981;color:white;border:none;padding:6px 12px;font-size:12px;" onclick="window.gestionarProtesis(${Number(s.idSolicitud)},true)">Aprobar</button>
            <button class="btn-action outline" style="color:#ef4444;border-color:#ef4444;padding:6px 12px;font-size:12px;" onclick="window.gestionarProtesis(${Number(s.idSolicitud)},false)">Rechazar</button>
          </td></tr>`;
      }));

      tbody.innerHTML = filas.join('');
    } catch (e) {
      console.error('Error al cargar solicitudes de prótesis:', e);
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#b91c1c;">No se pudieron cargar las órdenes de prótesis. Verifica la conexión con el servidor.</td></tr>';
    }
  }

  (window as any).gestionarProtesis = async function (idSolicitud: number, aprobado: boolean): Promise<void> {
    const solicitud = solicitudesProtesisPendientes.find((s) => Number(s.idSolicitud) === Number(idSolicitud));
    const modelo = solicitud ? solicitud.modelo : 'seleccionada';

    try {
      if (aprobado) {
        await aprobarSolicitudProtesis(idSolicitud);
        alert(`Orden aprobada.\nLa prótesis ${modelo} fue vinculada al paciente y el stock fue actualizado.`);
      } else {
        await rechazarSolicitudProtesis(idSolicitud);
        alert(`Orden rechazada.\nLa solicitud del modelo ${modelo} fue devuelta al médico.`);
      }
      await renderizarSolicitudesProtesis();
    } catch (e) {
      alert('No se pudo gestionar la solicitud: ' + (e instanceof Error ? e.message : 'error desconocido'));
    }
  };

  (window as any).mostrarFinanzasPaciente = function (): void {
    const rut = (document.getElementById('auth-paciente-select') as HTMLSelectElement).value;
    const prevEl = document.getElementById('auth-val-prev-seg') as HTMLElement;
    const cobEl = document.getElementById('auth-val-cob') as HTMLElement;

    if (!rut) { prevEl.innerText = '---'; cobEl.innerHTML = '---'; cobEl.style.color = '#16a34a'; return; }

    const data = localStorage.getItem('finanzas_paciente_' + rut);
    if (data) {
      const d: FinanzasPaciente = JSON.parse(data);
      prevEl.innerText = `${d.prevision} + ${d.seguro}`;
      cobEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> Cobertura asignada: ${d.cobertura}`;
      cobEl.style.color = '#16a34a';
    } else {
      prevEl.innerText = 'Sin expediente financiero';
      cobEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Datos no registrados por el médico';
      cobEl.style.color = '#ef4444';
    }
  };
}
