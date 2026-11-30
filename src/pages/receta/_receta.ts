import { getRecetaPorToken, type RecetaEmitida } from '../../Services/api';

const ESTADOS: Record<string, { label: string; clase: string }> = {
  PENDIENTE: { label: 'Pendiente de entrega', clase: 'pendiente' },
  APROBADO: { label: 'Aprobada', clase: 'pendiente' },
  ENTREGADO: { label: 'Entregada', clase: 'entregado' },
  ENTREGADO_INCOMPLETO: { label: 'Entregada incompleta', clase: 'incompleto' },
  RECHAZADO: { label: 'Rechazada', clase: 'rechazado' },
};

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

export function initRecetaViewer(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const token = new URLSearchParams(window.location.search).get('token') || '';
    if (!token) {
      mostrarError('Falta el código de la receta en el enlace.');
      return;
    }

    document.getElementById('rx-imprimir')?.addEventListener('click', () => window.print());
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
    const estado = ESTADOS[receta.estado] ?? { label: receta.estado, clase: 'pendiente' };

    setTexto('rx-paciente', receta.pacienteNombre || 'Paciente');
    setTexto('rx-cedula', `Código de verificación: ${receta.token}`);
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

    if (receta.indicaciones) {
      setTexto('rx-indicaciones', receta.indicaciones);
      const seccion = document.getElementById('rx-indicaciones-seccion');
      if (seccion) seccion.hidden = false;
    }

    if (receta.estado === 'ENTREGADO_INCOMPLETO' && receta.motivo) {
      setTexto('rx-motivo', receta.motivo);
      const wrap = document.getElementById('rx-motivo-wrap');
      if (wrap) wrap.hidden = false;
    }

    const pdf = document.getElementById('rx-pdf') as HTMLAnchorElement | null;
    if (pdf) {
      if (receta.pdfUrl) {
        pdf.href = receta.pdfUrl;
        pdf.hidden = false;
      } else {
        pdf.hidden = true;
      }
    }

    const recetaEl = document.getElementById('rx-receta');
    if (recetaEl) recetaEl.hidden = false;
    document.title = `Hydra | Receta de ${receta.pacienteNombre || 'paciente'}`;

    void generarQr(receta.token);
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
