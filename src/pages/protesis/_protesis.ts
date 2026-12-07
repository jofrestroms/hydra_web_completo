import {
  crearSolicitudProtesis,
  getCatalogoProtesis,
  getEmpleados,
  getPacientes,
  type CatalogoProtesis,
  type Empleado,
} from '../../Services/api';
import { desencriptarSeguro, getUsuarioSesion, normalizarRut } from '../../Services/crypto';
import { iniciarGuardiaSesion } from '../../Services/auth';

interface PacienteProtesis {
  rut: string;
  runP: string;
}

let catalogoProtesis: CatalogoProtesis[] = [];
let pacientesProtesis: PacienteProtesis[] = [];
let itemSolicitud: CatalogoProtesis | null = null;
let enviandoProtesis = false;

export function initProtesis(): void {
  document.addEventListener('DOMContentLoaded', async () => {
    iniciarGuardiaSesion();
    const usuario = getUsuarioSesion();
    const el = document.getElementById('doc-name-sidebar');
    if (el && usuario) el.innerText = `Dr. ${usuario.nombre} ${usuario.apellidoPaterno}`;
    else if (!usuario) window.location.href = '/login/';

    await Promise.all([cargarCatalogo(), cargarPacientes()]);
    autocompletarPacienteActivo();
  });

  function validarRutChileno(rutCompleto: string): boolean {
    let valor = rutCompleto.replace(/\./g, '').replace(/-/g, '');
    if (valor.length < 8) return false;
    const cuerpo = valor.slice(0, -1);
    const dv = valor.slice(-1).toUpperCase();
    if (!cuerpo.match(/^[0-9]+$/)) return false;
    let suma = 0, mult = 2;
    for (let i = 1; i <= cuerpo.length; i++) {
      suma += mult * Number(valor.charAt(cuerpo.length - i));
      mult = mult < 7 ? mult + 1 : 2;
    }
    let dvE: number | string = 11 - (suma % 11);
    dvE = dvE === 11 ? 0 : dvE === 10 ? 'K' : dvE;
    return dvE.toString() === dv;
  }

  async function cargarCatalogo(): Promise<void> {
    try {
      const data = await getCatalogoProtesis();
      catalogoProtesis = Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('No se pudo cargar el catálogo de prótesis:', e);
      catalogoProtesis = [];
    }
    renderCatalogo();
  }

  function escapeHtml(valor: unknown): string {
    return String(valor ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function renderCatalogo(): void {
    const grid = document.getElementById('grid-protesis');
    if (!grid) return;
    grid.innerHTML = '';
    if (catalogoProtesis.length === 0) {
      grid.innerHTML = '<div style="color:var(--text-muted);font-size:13px;">No hay prótesis disponibles.</div>';
      return;
    }
    catalogoProtesis.forEach((item) => {
      const idItem = Number(item.idItem);
      const imagen = item.imagenUrl
        ? `<img src="${escapeHtml(item.imagenUrl)}" alt="${escapeHtml(item.nombre)}">`
        : '<i class="fa-solid fa-bolt"></i>';
      const descripcion = item.descripcion || `Prótesis disponible para solicitud. Costo estimado: ${item.costo}.`;
      grid.insertAdjacentHTML('beforeend', `
        <div class="card-protesis">
          <div class="img-protesis">${imagen}</div>
          <span class="tag-protesis">${escapeHtml(item.tipoNombre || 'Prótesis biónica')}</span>
          <h3>${escapeHtml(item.nombre)}</h3>
          <p>${escapeHtml(descripcion)}</p>
          <button class="btn-solicitar" onclick="window.abrirModalSolicitud(${idItem})">Solicitar</button>
        </div>
      `);
    });
  }

  async function cargarPacientes(): Promise<void> {
    try {
      const data = await getPacientes();
      const pacientes = Array.isArray(data) ? data : [];
      pacientesProtesis = await Promise.all(pacientes.map(async (p) => ({
        rut: String((await desencriptarSeguro(p.runP)) ?? '').trim(),
        runP: String(p.runP ?? ''),
      })));
    } catch (e) {
      console.error('No se pudo cargar la lista de pacientes:', e);
      pacientesProtesis = [];
    }
  }

  function autocompletarPacienteActivo(): void {
    const guardado = localStorage.getItem('pacienteActivo');
    if (!guardado) return;
    const paciente = JSON.parse(guardado);
    const inputRut = document.getElementById('solicitud-rut') as HTMLInputElement | null;
    if (!inputRut || !paciente.rut) return;
    inputRut.value = paciente.rut;
    inputRut.style.backgroundColor = '#f1f5f9';
    inputRut.readOnly = true;
  }

  async function resolverPaciente(rut: string): Promise<string | null> {
    const normalizado = normalizarRut(rut);
    const guardado = localStorage.getItem('pacienteActivo');
    if (guardado) {
      const paciente = JSON.parse(guardado);
      if (paciente.rutEnc && normalizarRut(paciente.rut) === normalizado) {
        return String(paciente.rutEnc);
      }
    }

    let encontrado = pacientesProtesis.find((p) => normalizarRut(p.rut) === normalizado);
    if (encontrado) return encontrado.runP;

    await cargarPacientes();
    encontrado = pacientesProtesis.find((p) => normalizarRut(p.rut) === normalizado);
    return encontrado ? encontrado.runP : null;
  }

  async function resolverEmpleadoRun(usuario: ReturnType<typeof getUsuarioSesion>): Promise<string> {
    if (usuario?.runEncriptado) return usuario.runEncriptado;

    const runGuardado = String(usuario?.run ?? '').trim();
    if (runGuardado.length >= 40) return runGuardado;

    let empleados: Empleado[] = [];
    try {
      empleados = await getEmpleados();
    } catch {
      empleados = [];
    }

    for (const emp of empleados) {
      const runPlano = (await desencriptarSeguro(emp.run)) ?? '';
      if (runGuardado && normalizarRut(runPlano) === normalizarRut(runGuardado)) {
        return String(emp.run ?? '');
      }
    }

    const correoGuardado = String(usuario?.correo ?? '').trim().toLowerCase();
    if (correoGuardado) {
      for (const emp of empleados) {
        const correo = (await desencriptarSeguro(emp.correo)) ?? '';
        if (correo.trim().toLowerCase() === correoGuardado) {
          return String(emp.run ?? '');
        }
      }
    }

    return runGuardado;
  }

  (window as any).abrirModalSolicitud = function (idItem: number): void {
    const item = catalogoProtesis.find((p) => Number(p.idItem) === Number(idItem)) ?? null;
    itemSolicitud = item;
    setText('nombre-modelo-solicitud', item?.nombre ?? '—');
    showHide('modal-solicitud', true);
    const err = document.getElementById('error-rut-solicitud');
    if (err) (err as HTMLElement).style.display = 'none';
  };

  (window as any).cerrarModalSolicitud = function (): void {
    showHide('modal-solicitud', false);
    const form = document.getElementById('form-solicitud') as HTMLFormElement;
    if (form) form.reset();
  };

  (window as any).enviarSolicitud = async function (): Promise<void> {
    if (enviandoProtesis) return;

    const errEl = document.getElementById('error-rut-solicitud') as HTMLElement | null;
    if (errEl) errEl.style.display = 'none';

    const rut = (document.getElementById('solicitud-rut') as HTMLInputElement).value.trim();
    const obs = (document.getElementById('solicitud-obs') as HTMLTextAreaElement).value.trim();
    const modelo = (document.getElementById('nombre-modelo-solicitud') as HTMLElement).innerText;

    if (!rut || !obs) {
      alert('Complete todos los campos.');
      return;
    }
    if (!validarRutChileno(rut)) {
      if (errEl) errEl.style.display = 'block';
      return;
    }

    const item = itemSolicitud;
    if (!item) {
      alert('El modelo seleccionado no está disponible en el catálogo. Recargue la página e intente nuevamente.');
      return;
    }

    const usuario = getUsuarioSesion();
    if (!usuario) {
      alert('No se pudo identificar al médico que realiza la solicitud.');
      return;
    }

    enviandoProtesis = true;
    try {
      const [pacienteRun, empleadoRun] = await Promise.all([
        resolverPaciente(rut),
        resolverEmpleadoRun(usuario),
      ]);

      if (!pacienteRun) {
        alert('No se encontró un paciente registrado con ese RUN.');
        return;
      }
      if (!empleadoRun) {
        alert('No se pudo identificar al médico en el sistema.');
        return;
      }

      await crearSolicitudProtesis({
        pacienteRunP: pacienteRun,
        empleadoRun,
        stockProtesisIdItem: item.idItem,
        justificacion: obs,
      });

      alert(`Orden enviada.\n${modelo} quedó Pendiente en el panel del Autorizador.`);
      (window as any).cerrarModalSolicitud();
    } catch (e) {
      alert('No se pudo enviar la solicitud: ' + (e instanceof Error ? e.message : 'error desconocido'));
    } finally {
      enviandoProtesis = false;
    }
  };

  function setText(id: string, t: string): void { const e = document.getElementById(id); if (e) e.innerText = t; }
  function showHide(id: string, s: boolean): void { const e = document.getElementById(id); if (e) e.style.display = s ? 'flex' : 'none'; }
}
