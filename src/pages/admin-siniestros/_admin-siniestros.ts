import { requireRol } from '../../Services/auth';
import {
  actualizarSiniestroAdmin,
  getAdminSiniestros,
  type SiniestroActual,
} from '../../Services/pagos';

function el(id: string): HTMLElement {
  const nodo = document.getElementById(id);
  if (!nodo) throw new Error(`Falta #${id}`);
  return nodo;
}

function mostrarAlerta(mensaje: string, tipo: 'error' | 'success' = 'error'): void {
  const alerta = el('sin-alerta');
  alerta.textContent = mensaje;
  alerta.className = `sin-alerta ${tipo}`;
  alerta.hidden = false;
}

function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function deducibleTexto(item: SiniestroActual): string {
  if (item.deducibleClp != null) return `$${item.deducibleClp.toLocaleString('es-CL')} CLP`;
  if (item.deducibleUsd != null) return `$${Number(item.deducibleUsd).toFixed(2)} USD`;
  return '—';
}

function renderizar(lista: SiniestroActual[]): void {
  const contenedor = el('siniestros-lista');
  if (!lista.length) {
    contenedor.innerHTML = '<p class="sin-cargando">No hay siniestros por revisar.</p>';
    return;
  }

  contenedor.innerHTML = lista
    .map((item) => {
      const fotos = item.imagenesUrls
        .map((url) => `<a href="${escaparHtml(url)}" target="_blank" rel="noopener"><img src="${escaparHtml(url)}" alt="Foto del siniestro" /></a>`)
        .join('');
      const acciones = item.estado === 'INGRESADO'
        ? `<div class="sin-actions">
             <button type="button" class="sin-btn aprobar" data-id="${item.idSiniestro}" data-estado="APROBADO">Aprobar</button>
             <button type="button" class="sin-btn rechazar" data-id="${item.idSiniestro}" data-estado="RECHAZADO">Rechazar</button>
           </div>`
        : '';
      return `
        <article class="sin-card">
          <h2>${escaparHtml(item.tipo)} · ${escaparHtml(item.estado)}</h2>
          <p class="sin-meta">${escaparHtml(item.creadoEn ?? '')} · Suscripción #${item.suscripcionId} · Deducible ${escaparHtml(deducibleTexto(item))}</p>
          <p>${escaparHtml(item.descripcion)}</p>
          ${item.observaciones ? `<p><strong>Observaciones:</strong> ${escaparHtml(item.observaciones)}</p>` : ''}
          <div class="sin-thumbs">${fotos}</div>
          ${acciones}
        </article>`;
    })
    .join('');
}

async function cargar(): Promise<void> {
  try {
    renderizar(await getAdminSiniestros());
  } catch (error) {
    mostrarAlerta(error instanceof Error ? error.message : 'No se pudieron cargar los siniestros.');
  }
}

export function initAdminSiniestros(): void {
  if (!requireRol('ADMIN', 'AUTORIZADOR', 'MEDICO')) return;

  el('siniestros-lista').addEventListener('click', (evento) => {
    const boton = (evento.target as HTMLElement).closest<HTMLButtonElement>('button[data-estado]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    const estado = boton.dataset.estado ?? '';
    const observaciones = window.prompt('Observaciones (opcional):');
    if (observaciones === null) return;
    actualizarSiniestroAdmin(id, estado, observaciones || undefined)
      .then(async () => {
        mostrarAlerta(`Siniestro ${estado.toLowerCase()}.`, 'success');
        await cargar();
      })
      .catch((error: unknown) => {
        mostrarAlerta(error instanceof Error ? error.message : 'No se pudo actualizar el siniestro.');
      });
  });

  void cargar();
}
