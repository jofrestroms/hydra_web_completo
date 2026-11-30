import { requireFamiliar, type FamiliarSesion } from '../../Services/auth';
import type { PacienteLegible } from '../../Services/crypto';

function escaparHtml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function initSeleccionarPaciente(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const sesion = requireFamiliar();
    if (!sesion) return;

    poblarCabecera(sesion);
    renderPacientes(sesion, sesion.pacientes);

    document.getElementById('buscar-paciente')?.addEventListener('input', (event) => {
      const texto = (event.target as HTMLInputElement).value.trim().toLowerCase();
      const filtrados = sesion.pacientes.filter((p) => {
        const nombre = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno}`.toLowerCase();
        return nombre.includes(texto) || p.runP.toLowerCase().includes(texto);
      });
      renderPacientes(sesion, filtrados);
    });
  });

  function poblarCabecera(sesion: FamiliarSesion): void {
    const nombre = `${sesion.display.nombre} ${sesion.display.apellidoPaterno}`.trim();
    const nombreEl = document.getElementById('portal-nombre');
    const subEl = document.getElementById('portal-subtitulo');
    const roleEl = document.getElementById('portal-role');
    if (nombreEl) nombreEl.textContent = nombre || 'Familiar';
    if (subEl) subEl.textContent = 'Familiar / tutor';
    if (roleEl) roleEl.textContent = 'Familiar';
  }

  function renderPacientes(sesion: FamiliarSesion, pacientes: PacienteLegible[]): void {
    const contenedor = document.getElementById('lista-pacientes');
    if (!contenedor) return;

    if (!pacientes.length) {
      contenedor.innerHTML = '<div class="portal-empty">No hay pacientes asignados a tu cuenta.</div>';
      return;
    }

    contenedor.innerHTML = pacientes
      .map((p) => {
        const nombre = `${p.nombre} ${p.apellidoPaterno} ${p.apellidoMaterno}`.trim() || 'Paciente';
        const activo = sesion.runPaciente === p.runPEncriptado;
        return `
          <button type="button" class="seleccion-card ${activo ? 'activo' : ''}" data-run="${escaparHtml(p.runPEncriptado)}">
            <div class="seleccion-avatar">${escaparHtml((p.nombre.charAt(0) + p.apellidoPaterno.charAt(0)).toUpperCase() || 'P')}</div>
            <div class="seleccion-info">
              <strong>${escaparHtml(nombre)}</strong>
              <span>RUN ${escaparHtml(p.runP)}</span>
              <small>${p.edad ? `${p.edad} años` : 'Edad no registrada'}${p.genero ? ` · ${p.genero === 'M' ? 'Masculino' : p.genero === 'F' ? 'Femenino' : p.genero}` : ''}</small>
            </div>
            <i class="fa-solid fa-chevron-right"></i>
          </button>`;
      })
      .join('');

    contenedor.querySelectorAll<HTMLButtonElement>('.seleccion-card').forEach((boton) => {
      boton.addEventListener('click', () => {
        const run = boton.dataset.run;
        const paciente = sesion.pacientes.find((p) => p.runPEncriptado === run);
        if (paciente) seleccionar(sesion, paciente);
      });
    });
  }

  function seleccionar(sesion: FamiliarSesion, paciente: PacienteLegible): void {
    const actualizada: FamiliarSesion = {
      ...sesion,
      runPaciente: paciente.runPEncriptado,
      pacienteNombre: `${paciente.nombre} ${paciente.apellidoPaterno}`.trim(),
      pacienteDisplay: paciente,
    };
    localStorage.setItem('hydra_sesion', JSON.stringify(actualizada));
    window.location.href = '/dashboard-familiar/';
  }
}
