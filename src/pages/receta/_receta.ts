import { cambiarEstadoReceta, getRecetaPorToken, type RecetaEmitida } from '../../Services/api';
import { getCurrentRole, getFarmaciaSesion, getSesionPortal, safeNextPath } from '../../Services/auth';

type EstadoAccion = 'ENTREGADO' | 'ENTREGADO_INCOMPLETO' | 'RECHAZADO';

const ESTADOS: Record<string, { label: string; clase: string }> = {
  PENDIENTE: { label: 'Pendiente de entrega', clase: 'pendiente' },
  APROBADO: { label: 'Aprobada', clase: 'pendiente' },
  ENTREGADO: { label: 'Entregada', clase: 'entregado' },
  ENTREGADO_INCOMPLETO: { label: 'Entregada incompleta', clase: 'incompleto' },
  RECHAZADO: { label: 'Rechazada', clase: 'rechazado' },
};

let recetaActual: RecetaEmitida | null = null;
let accionPendiente: EstadoAccion | null = null;

function setTexto(id: string, valor: unknown): void {
  const el = document.getElementById(id);
  if (el) el.textContent = String(valor ?? '—');
}

function formatoFecha(valor?: string | null): string {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleDateString('es-CL', { day: '2-digit', month: 'long', year: 'numeric' });
}

function haySesion(): boolean {
  return !!(getFarmaciaSesion() || getSesionPortal() || getCurrentRole());
}

function esFarmacia(): boolean {
  return !!getFarmaciaSesion();
}

export function initRecetaViewer(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const token = (params.get('token') || '').trim();
    const actual = `${window.location.pathname}${window.location.search}`;
    const next = safeNextPath(actual) ?? '/receta/';

    if (!haySesion()) {
      window.location.href = `/login/?next=${encodeURIComponent(next)}`;
      return;
    }

    if (!token) {
      mostrarError('Falta el código de la receta en el enlace.');
      return;
    }

    document.getElementById('rx-imprimir')?.addEventListener('click', () => window.print());
    configurarAccionesFarmacia();
    void cargar(token);
  });

  async function cargar(token: string): Promise<void> {
    try {
      const receta = await getRecetaPorToken(token);
      if (!receta) {
        mostrarError('La receta no existe.');
        return;
      }
      if (receta.bloqueada || receta.estado === 'RECHAZADO') {
        mostrarBloqueada(receta);
        return;
      }
      renderReceta(receta);
    } catch (error) {
      console.error(error);
      const mensaje = error instanceof Error ? error.message : '';
      mostrarError(
        mensaje.includes('409') || mensaje.toLowerCase().includes('rechaz')
          ? 'Esta receta fue rechazada por farmacia y no puede visualizarse.'
          : 'No se pudo cargar la receta. Verifica el enlace e intenta nuevamente.'
      );
    }
  }

  function mostrarError(mensaje: string): void {
    ocultarTodo();
    setTexto('rx-error-texto', mensaje);
    const seccion = document.getElementById('rx-error');
    if (seccion) seccion.hidden = false;
  }

  function mostrarBloqueada(receta: RecetaEmitida): void {
    ocultarTodo();
    setTexto('rx-bloqueada-motivo', receta.motivo || 'Receta rechazada por farmacia.');
    setTexto('rx-bloqueada-fecha', receta.entregadoEn ? `Actualizada: ${formatoFecha(receta.entregadoEn)}` : '');
    const seccion = document.getElementById('rx-bloqueada');
    if (seccion) seccion.hidden = false;
    document.title = 'Hydra | Receta rechazada';
  }

  function renderReceta(receta: RecetaEmitida): void {
    ocultarTodo();
    recetaActual = receta;
    const estado = ESTADOS[receta.estado] ?? { label: receta.estado, clase: 'pendiente' };

    setTexto('rx-paciente', receta.pacienteNombre || 'Paciente');
    setTexto('rx-cedula', `C?digo de verificaci?n: ${receta.token}`);
    setTexto('rx-medico', receta.medicoNombre || 'Profesional de salud');
    setTexto('rx-fecha', formatoFecha(receta.creadoEn));
    setTexto('rx-token', receta.token);

    const badge = document.getElementById('rx-estado');
    if (badge) {
      badge.textContent = estado.label;
      badge.className = `rx-badge ${estado.clase}`;
    }

    const meds = document.getElementById('rx-medicamentos');
    if (meds) {
      const lista = Array.isArray(receta.medicamentos) ? receta.medicamentos : [];
      meds.innerHTML = '';
      if (!lista.length) {
        meds.innerHTML = '<p class="rx-vacio">Sin medicamentos registrados.</p>';
      } else {
        for (const med of lista) {
          const fila = document.createElement('div');
          fila.className = 'rx-med';
          const nombre = document.createElement('strong');
          nombre.textContent = med.medicamento || 'Medicamento';
          const dosis = document.createElement('span');
          dosis.textContent = med.dosis || '';
          fila.append(nombre, dosis);
          meds.appendChild(fila);
        }
      }
    }

    const indSeccion = document.getElementById('rx-indicaciones-seccion');
    if (indSeccion) indSeccion.hidden = !receta.indicaciones;
    if (receta.indicaciones) setTexto('rx-indicaciones', receta.indicaciones);

    const motivoWrap = document.getElementById('rx-motivo-wrap');
    if (motivoWrap) motivoWrap.hidden = !(receta.estado === 'ENTREGADO_INCOMPLETO' && receta.motivo);
    if (receta.estado === 'ENTREGADO_INCOMPLETO' && receta.motivo) setTexto('rx-motivo', receta.motivo);

    const pdf = document.getElementById('rx-pdf') as HTMLAnchorElement | null;
    if (pdf) {
      if (receta.pdfUrl) {
        pdf.href = receta.pdfUrl;
        pdf.hidden = false;
      } else {
        pdf.hidden = true;
      }
    }

    renderAccionesFarmacia(receta);

    const recetaEl = document.getElementById('rx-receta');
    if (recetaEl) recetaEl.hidden = false;
    document.title = `Hydra | Receta de ${receta.pacienteNombre || 'paciente'}`;

    void generarQr(receta.token);
  }

  function renderAccionesFarmacia(receta: RecetaEmitida): void {
    const bloque = document.getElementById('rx-farmacia-acciones');
    if (!bloque) return;
    if (!esFarmacia()) {
      bloque.hidden = true;
      return;
    }
    bloque.hidden = false;
    const procesada = receta.estado !== 'PENDIENTE' && receta.estado !== 'APROBADO';
    setTexto('rx-farmacia-estado', procesada
      ? `Esta receta ya fue gestionada (${ESTADOS[receta.estado]?.label ?? receta.estado}).`
      : 'Escanea o revisa la receta y marca su estado de entrega.');
    for (const id of ['rx-btn-entregado', 'rx-btn-incompleto', 'rx-btn-rechazado']) {
      const btn = document.getElementById(id) as HTMLButtonElement | null;
      if (btn) btn.disabled = procesada;
    }
    ocultarMsgAccion();
  }

  function configurarAccionesFarmacia(): void {
    document.getElementById('rx-btn-entregado')?.addEventListener('click', () => {
      if (recetaActual) void aplicarEstado(recetaActual, 'ENTREGADO', '');
    });
    document.getElementById('rx-btn-incompleto')?.addEventListener('click', () => abrirModal('ENTREGADO_INCOMPLETO'));
    document.getElementById('rx-btn-rechazado')?.addEventListener('click', () => abrirModal('RECHAZADO'));
    document.getElementById('rx-modal-cancelar')?.addEventListener('click', cerrarModal);
    document.getElementById('rx-modal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      void confirmarModal();
    });
  }

  function abrirModal(estado: EstadoAccion): void {
    accionPendiente = estado;
    const modal = document.getElementById('rx-modal') as HTMLDialogElement | null;
    const titulo = document.getElementById('rx-modal-titulo');
    const desc = document.getElementById('rx-modal-desc');
    const motivo = document.getElementById('rx-modal-motivo') as HTMLTextAreaElement | null;
    const error = document.getElementById('rx-modal-error');
    if (titulo) titulo.textContent = estado === 'RECHAZADO' ? 'Rechazar receta' : 'Entrega incompleta';
    if (desc) desc.textContent = estado === 'RECHAZADO'
      ? 'Indica el motivo del rechazo. El QR quedar? bloqueado para el paciente.'
      : 'Indica qu? falt? o por qu? la entrega fue incompleta.';
    if (motivo) motivo.value = '';
    if (error) error.hidden = true;
    modal?.showModal();
  }

  function cerrarModal(): void {
    (document.getElementById('rx-modal') as HTMLDialogElement | null)?.close();
    accionPendiente = null;
  }

  async function confirmarModal(): Promise<void> {
    if (!recetaActual || !accionPendiente) return;
    const motivo = (document.getElementById('rx-modal-motivo') as HTMLTextAreaElement | null)?.value.trim() ?? '';
    const error = document.getElementById('rx-modal-error');
    if (!motivo) {
      if (error) {
        error.textContent = accionPendiente === 'RECHAZADO'
          ? 'El motivo es obligatorio para rechazar la receta.'
          : 'El motivo es obligatorio para la entrega incompleta.';
        error.hidden = false;
      }
      return;
    }
    const estado = accionPendiente;
    cerrarModal();
    await aplicarEstado(recetaActual, estado, motivo);
  }

  async function aplicarEstado(receta: RecetaEmitida, estado: EstadoAccion, motivo: string): Promise<void> {
    const sesion = getFarmaciaSesion();
    if (!sesion) return;
    const autorizador = `${sesion.nombre} ${sesion.apellidoPaterno}`.trim() || sesion.correo;
    const botones = ['rx-btn-entregado', 'rx-btn-incompleto', 'rx-btn-rechazado']
      .map((id) => document.getElementById(id) as HTMLButtonElement | null)
      .filter(Boolean) as HTMLButtonElement[];
    botones.forEach((b) => { b.disabled = true; });
    ocultarMsgAccion();
    try {
      await cambiarEstadoReceta(receta.id, estado, motivo, autorizador);
      mostrarMsgAccion(
        estado === 'ENTREGADO' ? 'Receta marcada como entregada.' :
        estado === 'ENTREGADO_INCOMPLETO' ? 'Receta marcada como entregada incompleta.' :
        'Receta rechazada. El QR fue bloqueado.',
        estado === 'RECHAZADO' ? 'warning' : 'success'
      );
      await cargar(receta.token);
    } catch (error) {
      console.error(error);
      mostrarMsgAccion(error instanceof Error ? error.message : 'No se pudo actualizar la receta.', 'error');
      botones.forEach((b) => { b.disabled = false; });
    }
  }

  function mostrarMsgAccion(mensaje: string, tipo: 'success' | 'error' | 'warning'): void {
    const el = document.getElementById('rx-accion-msg');
    if (!el) return;
    el.className = `rx-accion-msg ${tipo}`;
    el.textContent = mensaje;
    el.hidden = false;
  }

  function ocultarMsgAccion(): void {
    const el = document.getElementById('rx-accion-msg');
    if (el) el.hidden = true;
  }

  async function generarQr(token: string): Promise<void> {
    const canvas = document.getElementById('rx-qr') as HTMLCanvasElement | null;
    if (!canvas) return;
    try {
      const QRCode = await import('qrcode');
      await QRCode.toCanvas(canvas, `${window.location.origin}/receta/?token=${encodeURIComponent(token)}`, {
        width: 180,
        margin: 1,
        color: { dark: '#2d3436', light: '#ffffff' },
      });
    } catch {
      const contexto = canvas.getContext('2d');
      if (contexto) {
        contexto.clearRect(0, 0, canvas.width, canvas.height);
        contexto.fillStyle = '#f5f6fb';
        contexto.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  function ocultarTodo(): void {
    for (const id of ['rx-loading', 'rx-error', 'rx-bloqueada', 'rx-receta']) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    }
  }
}
