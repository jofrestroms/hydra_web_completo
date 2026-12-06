import { requireFarmacia, type FarmaciaSesion } from '../../Services/auth';
import { cambiarEstadoReceta, getRecetas, type RecetaEmitida } from '../../Services/api';
import { WEB_BASE_URL } from '../../Services/config';

type Filtro = 'TODAS' | 'PENDIENTE' | 'APROBADO' | 'ENTREGADO' | 'ENTREGADO_INCOMPLETO' | 'RECHAZADO';
type EstadoAccion = 'ENTREGADO' | 'ENTREGADO_INCOMPLETO' | 'RECHAZADO';

const ESTADOS: Record<string, { label: string; clase: string }> = {
  PENDIENTE: { label: 'Pendiente', clase: 'badge-pendiente' },
  APROBADO: { label: 'Aprobada', clase: 'badge-pendiente' },
  ENTREGADO: { label: 'Entregada', clase: 'badge-entregado' },
  ENTREGADO_INCOMPLETO: { label: 'Entregada incompleta', clase: 'badge-incompleto' },
  RECHAZADO: { label: 'Rechazada', clase: 'badge-rechazado' },
};

let recetas: RecetaEmitida[] = [];
let filtro: Filtro = 'TODAS';
let sesion: FarmaciaSesion | null = null;
let accionPendiente: { id: number; estado: EstadoAccion } | null = null;
let scanStream: MediaStream | null = null;
let scanFrame: number | null = null;
let scanActivo = false;
let ultimoTokenEscaneado = '';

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
  return fecha.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'success' | 'warning'): void {
  const alerta = document.getElementById('farmacia-alerta');
  if (!alerta) return;
  alerta.className = `portal-alert ${tipo}`;
  alerta.textContent = mensaje;
  alerta.hidden = false;
}

function ocultarAlerta(): void {
  const alerta = document.getElementById('farmacia-alerta');
  if (alerta) alerta.hidden = true;
}

function extraerTokenReceta(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  try {
    const url = new URL(texto, window.location.origin);
    const token = url.searchParams.get('token');
    if (token && token.trim()) return token.trim();
  } catch {
    // no es URL
  }
  const match = texto.match(/[?&]token=([^&#\s]+)/i);
  if (match?.[1]) {
    try { return decodeURIComponent(match[1]).trim(); } catch { return match[1].trim(); }
  }
  if (/^[A-Za-z0-9._-]{8,}$/.test(texto)) return texto;
  return null;
}

export function initFarmacia(): void {
  document.addEventListener('DOMContentLoaded', () => {
    sesion = requireFarmacia();
    if (!sesion) return;

    const nombre = `${sesion.nombre} ${sesion.apellidoPaterno}`.trim();
    const nombreEl = document.getElementById('portal-nombre');
    const subEl = document.getElementById('portal-subtitulo');
    if (nombreEl) nombreEl.textContent = nombre || 'Farmacia';
    if (subEl) subEl.textContent = sesion.correo;
    const roleEl = document.getElementById('portal-role');
    if (roleEl) roleEl.textContent = 'Farmacia';

    document.getElementById('farm-tabs')?.addEventListener('click', (event) => {
      const boton = (event.target as HTMLElement).closest<HTMLButtonElement>('.farm-tab');
      if (!boton) return;
      filtro = (boton.dataset.filtro as Filtro) || 'TODAS';
      document.querySelectorAll('.farm-tab').forEach((el) => el.classList.remove('active'));
      boton.classList.add('active');
      renderLista();
    });

    document.getElementById('btn-actualizar-farmacia')?.addEventListener('click', () => void cargarRecetas());
    document.getElementById('btn-iniciar-scan')?.addEventListener('click', () => void iniciarEscaneo());
    document.getElementById('btn-detener-scan')?.addEventListener('click', detenerEscaneo);
    document.getElementById('btn-buscar-receta')?.addEventListener('click', abrirRecetaManual);
    document.getElementById('qr-manual-input')?.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key === 'Enter' && (event.ctrlKey || (event as KeyboardEvent).metaKey)) {
        event.preventDefault();
        abrirRecetaManual();
      }
    });
    document.getElementById('modal-cancelar')?.addEventListener('click', cerrarModal);
    document.getElementById('form-motivo')?.addEventListener('submit', (event) => {
      event.preventDefault();
      void confirmarModal();
    });
    document.getElementById('farmacia-lista')?.addEventListener('click', manejarAccionLista);

    window.addEventListener('beforeunload', detenerEscaneo);
    void cargarRecetas();
  });

  async function cargarRecetas(): Promise<void> {
    const contenedor = document.getElementById('farmacia-lista');
    if (contenedor) contenedor.innerHTML = '<div class="portal-empty">Cargando recetas...</div>';
    ocultarAlerta();
    try {
      recetas = await getRecetas();
      actualizarEstadisticas();
      renderLista();
    } catch (error) {
      console.error(error);
      if (contenedor) contenedor.innerHTML = '<div class="portal-empty">No se pudieron cargar las recetas.</div>';
      mostrarAlerta('No se pudieron cargar las recetas. Verifica la conexión con el servidor.', 'error');
    }
  }

  function actualizarEstadisticas(): void {
    const contar = (estado: string) => recetas.filter((r) => r.estado === estado).length;
    setTexto('stat-pendientes', contar('PENDIENTE') + contar('APROBADO'));
    setTexto('stat-entregadas', contar('ENTREGADO'));
    setTexto('stat-incompletas', contar('ENTREGADO_INCOMPLETO'));
    setTexto('stat-rechazadas', contar('RECHAZADO'));
  }

  function renderLista(): void {
    const contenedor = document.getElementById('farmacia-lista');
    if (!contenedor) return;

    const visibles = filtro === 'TODAS'
      ? recetas
      : filtro === 'PENDIENTE'
        ? recetas.filter((r) => r.estado === 'PENDIENTE' || r.estado === 'APROBADO')
        : recetas.filter((r) => r.estado === filtro);
    if (!visibles.length) {
      contenedor.innerHTML = `<div class="portal-empty">No hay recetas ${filtro === 'TODAS' ? '' : 'con este estado'}.</div>`;
      return;
    }

    contenedor.innerHTML = visibles.map((receta) => renderReceta(receta)).join('');
  }

  function renderReceta(receta: RecetaEmitida): string {
    const estado = ESTADOS[receta.estado] ?? { label: receta.estado, clase: 'badge-pendiente' };
    const viewer = receta.viewerUrl || `${WEB_BASE_URL}/receta/?token=${encodeURIComponent(receta.token)}`;
    const meds = Array.isArray(receta.medicamentos) ? receta.medicamentos : [];
    const medsHtml = meds
      .map((m) => `<li><span>${escaparHtml(m.medicamento)}</span><small>${escaparHtml(m.dosis)}</small></li>`)
      .join('');
    const motivo =
      receta.motivo && (receta.estado === 'ENTREGADO_INCOMPLETO' || receta.estado === 'RECHAZADO')
        ? `<div class="farm-motivo"><i class="fa-solid fa-circle-exclamation"></i> ${escaparHtml(receta.motivo)}</div>`
        : '';
    const procesada =
      receta.estado !== 'PENDIENTE'
        ? `<div class="farm-procesada">${receta.entregadoPor ? `Gestionada por ${escaparHtml(receta.entregadoPor)}` : 'Receta gestionada'}${receta.entregadoEn ? ` · ${escaparHtml(formatoFecha(receta.entregadoEn))}` : ''}</div>`
        : '';
    const acciones =
      receta.estado === 'PENDIENTE' || receta.estado === 'APROBADO'
        ? `<div class="farm-acciones">
             <button type="button" class="farm-btn entregado" data-id="${receta.id}" data-estado="ENTREGADO">
               <i class="fa-solid fa-check"></i> Entregado
             </button>
             <button type="button" class="farm-btn incompleto" data-id="${receta.id}" data-estado="ENTREGADO_INCOMPLETO">
               <i class="fa-solid fa-triangle-exclamation"></i> Entregado incompleto
             </button>
             <button type="button" class="farm-btn rechazado" data-id="${receta.id}" data-estado="RECHAZADO">
               <i class="fa-solid fa-xmark"></i> Rechazar
             </button>
           </div>`
        : '';

    return `
      <article class="farm-receta">
        <header class="farm-receta-top">
          <div>
            <strong>${escaparHtml(receta.pacienteNombre)}</strong>
            <small>Receta ${escaparHtml(receta.token.slice(0, 10))} · ${escaparHtml(formatoFecha(receta.creadoEn))}</small>
          </div>
          <span class="badge ${estado.clase}">${escaparHtml(estado.label)}</span>
        </header>
        <div class="farm-receta-meta">
          <span><i class="fa-solid fa-user-doctor"></i> ${escaparHtml(receta.medicoNombre || 'Médico no informado')}</span>
          <a href="${escaparHtml(viewer)}" target="_blank" rel="noopener"><i class="fa-solid fa-qrcode"></i> Ver receta / QR</a>
          ${receta.pdfUrl ? `<a href="${escaparHtml(receta.pdfUrl)}" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i> PDF</a>` : ''}
        </div>
        <ul class="farm-meds">${medsHtml || '<li><span>Sin medicamentos registrados</span></li>'}</ul>
        ${motivo}
        ${procesada}
        ${acciones}
      </article>`;
  }

  function manejarAccionLista(event: Event): void {
    const boton = (event.target as HTMLElement).closest<HTMLButtonElement>('.farm-btn');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    const estado = boton.dataset.estado as EstadoAccion | undefined;
    if (!id || !estado) return;

    if (estado === 'ENTREGADO') {
      void aplicarEstado(id, estado, '');
      return;
    }
    abrirModal(id, estado);
  }

  function abrirModal(id: number, estado: EstadoAccion): void {
    const modal = document.getElementById('modal-motivo') as HTMLDialogElement | null;
    if (!modal) return;
    accionPendiente = { id, estado };

    const titulo = document.getElementById('modal-titulo');
    const descripcion = document.getElementById('modal-descripcion');
    const texto = document.getElementById('modal-motivo-texto') as HTMLTextAreaElement | null;
    const error = document.getElementById('modal-error');
    if (titulo) titulo.textContent = estado === 'RECHAZADO' ? 'Rechazar receta' : 'Entrega incompleta';
    if (descripcion) {
      descripcion.textContent =
        estado === 'RECHAZADO'
          ? 'Indica el motivo del rechazo. El QR quedará bloqueado y el paciente no podrá ver los medicamentos.'
          : 'Indica qué faltó o por qué la entrega fue incompleta. El motivo quedará visible para el paciente.';
    }
    if (texto) texto.value = '';
    if (error) error.hidden = true;
    modal.showModal();
  }

  function cerrarModal(): void {
    const modal = document.getElementById('modal-motivo') as HTMLDialogElement | null;
    modal?.close();
    accionPendiente = null;
  }

  async function confirmarModal(): Promise<void> {
    if (!accionPendiente) return;
    const texto = (document.getElementById('modal-motivo-texto') as HTMLTextAreaElement | null)?.value.trim() ?? '';
    const error = document.getElementById('modal-error');

    if ((accionPendiente.estado === 'ENTREGADO_INCOMPLETO' || accionPendiente.estado === 'RECHAZADO') && !texto) {
      if (error) {
        error.textContent = accionPendiente.estado === 'RECHAZADO'
          ? 'El motivo es obligatorio para rechazar la receta.'
          : 'El motivo es obligatorio para la entrega incompleta.';
        error.hidden = false;
      }
      return;
    }

    const { id, estado } = accionPendiente;
    cerrarModal();
    await aplicarEstado(id, estado, texto);
  }

  async function aplicarEstado(id: number, estado: EstadoAccion, motivo: string): Promise<void> {
    if (!sesion) return;
    const autorizador = `${sesion.nombre} ${sesion.apellidoPaterno}`.trim() || sesion.correo;
    ocultarAlerta();
    try {
      await cambiarEstadoReceta(id, estado, motivo, autorizador);
      const mensaje =
        estado === 'ENTREGADO'
          ? 'Receta marcada como entregada.'
          : estado === 'ENTREGADO_INCOMPLETO'
            ? 'Receta marcada como entregada incompleta.'
            : 'Receta rechazada. El QR fue bloqueado.';
      mostrarAlerta(mensaje, estado === 'RECHAZADO' ? 'warning' : 'success');
      await cargarRecetas();
    } catch (error) {
      console.error(error);
      mostrarAlerta(error instanceof Error ? error.message : 'No se pudo actualizar la receta.', 'error');
    }
  }

  function setTexto(id: string, valor: unknown): void {
    const el = document.getElementById(id);
    if (el) el.textContent = String(valor ?? '');
  }

  function setScanEstado(mensaje: string): void {
    setTexto('qr-scan-estado', mensaje);
  }

  function abrirRecetaManual(): void {
    const input = document.getElementById('qr-manual-input') as HTMLTextAreaElement | null;
    const token = extraerTokenReceta(input?.value ?? '');
    if (!token) {
      mostrarAlerta('Ingresa un token válido o un enlace de receta con token.', 'error');
      return;
    }
    navegarAReceta(token);
  }

  function navegarAReceta(token: string): void {
    detenerEscaneo();
    window.location.href = `/receta/?token=${encodeURIComponent(token)}`;
  }

  async function iniciarEscaneo(): Promise<void> {
    ocultarAlerta();
    const video = document.getElementById('qr-video') as HTMLVideoElement | null;
    const placeholder = document.getElementById('qr-video-placeholder') as HTMLElement | null;
    const btnIniciar = document.getElementById('btn-iniciar-scan') as HTMLButtonElement | null;
    const btnDetener = document.getElementById('btn-detener-scan') as HTMLButtonElement | null;
    if (!video) return;

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (!BarcodeDetectorCtor) {
      setScanEstado('Este navegador no soporta escaneo de cámara aquí. Usa la búsqueda manual.');
      mostrarAlerta('Escaneo por cámara no disponible en este navegador. Pega el enlace/token manualmente.', 'warning');
      return;
    }

    try {
      detenerEscaneo();
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      video.srcObject = scanStream;
      await video.play();
      scanActivo = true;
      ultimoTokenEscaneado = '';
      if (placeholder) placeholder.hidden = true;
      if (btnIniciar) btnIniciar.hidden = true;
      if (btnDetener) btnDetener.hidden = false;
      setScanEstado('Cámara activa. Apunta al QR de la receta.');
      void leerFrames(video, BarcodeDetectorCtor);
    } catch (error) {
      console.error(error);
      detenerEscaneo();
      setScanEstado('No se pudo iniciar la cámara. Revisa permisos o usa búsqueda manual.');
      mostrarAlerta('No se pudo acceder a la cámara. Puedes pegar el token o enlace manualmente.', 'error');
    }
  }

  async function leerFrames(video: HTMLVideoElement, BarcodeDetectorCtor: any): Promise<void> {
    let detector: any;
    try {
      detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
    } catch {
      try {
        detector = new BarcodeDetectorCtor();
      } catch {
        setScanEstado('No se pudo iniciar el detector QR. Usa búsqueda manual.');
        detenerEscaneo();
        return;
      }
    }

    const tick = async () => {
      if (!scanActivo) return;
      try {
        if (video.readyState >= 2) {
          const codes = await detector.detect(video);
          const raw = codes?.[0]?.rawValue ? String(codes[0].rawValue) : '';
          const token = extraerTokenReceta(raw);
          if (token && token !== ultimoTokenEscaneado) {
            ultimoTokenEscaneado = token;
            setScanEstado('QR detectado. Abriendo receta...');
            navegarAReceta(token);
            return;
          }
        }
      } catch {
        // ignorar frames inválidos
      }
      scanFrame = window.requestAnimationFrame(() => { void tick(); });
    };
    scanFrame = window.requestAnimationFrame(() => { void tick(); });
  }

  function detenerEscaneo(): void {
    scanActivo = false;
    if (scanFrame !== null) {
      window.cancelAnimationFrame(scanFrame);
      scanFrame = null;
    }
    const video = document.getElementById('qr-video') as HTMLVideoElement | null;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    if (scanStream) {
      scanStream.getTracks().forEach((t) => t.stop());
      scanStream = null;
    }
    const placeholder = document.getElementById('qr-video-placeholder') as HTMLElement | null;
    const btnIniciar = document.getElementById('btn-iniciar-scan') as HTMLButtonElement | null;
    const btnDetener = document.getElementById('btn-detener-scan') as HTMLButtonElement | null;
    if (placeholder) placeholder.hidden = false;
    if (btnIniciar) btnIniciar.hidden = false;
    if (btnDetener) btnDetener.hidden = true;
  }
}
