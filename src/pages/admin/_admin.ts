import { desencriptarDato, encriptarDato } from '../../Services/crypto';
import {
  getPacientes,
  getEmpleados,
  postPaciente,
  postEmpleado,
  updatePaciente,
  updateEmpleado,
  deletePaciente,
  deleteEmpleado,
} from '../../Services/api';
import { requireRol } from '../../Services/auth';

export function initAdmin(): void {
  if (!requireRol('ADMIN')) return;

  let listaEmpleadosOriginal: any[] = [];
  let listaPacientesOriginal: any[] = [];
  let pacienteEditando: any = null;
  let empleadoEditando: any = null;

  function setValor(id: string, valor: unknown): void {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (el) el.value = valor == null ? '' : String(valor);
  }

  function limpiarValorDesencriptado(valor: unknown): string {
    const texto = String(valor ?? '').trim();
    if (!texto || texto === 'Sin registro' || texto.startsWith('Error')) return '';
    return texto;
  }

  function mensajeError(error: unknown): string {
    return error instanceof Error ? error.message : 'Error inesperado';
  }

  document.addEventListener('DOMContentLoaded', () => {
    cargarPacientesAdmin();
  });

  async function cargarPacientesAdmin(): Promise<void> {
    try {
      const tbody = document.getElementById('cuerpo-tabla-pacientes') as HTMLTableSectionElement;
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--primary);">Consultando BD y Desencriptando datos <i class="fa-solid fa-spinner fa-spin"></i></td></tr>';

      const cifrados = await getPacientes();
      const promesas = cifrados.map(async (p) => {
        const [rut, tel] = await Promise.all([desencriptarDato(p.runP), desencriptarDato(p.telefono)]);
        return { ...p, runP_Legible: rut, telefono_Legible: tel };
      });

      listaPacientesOriginal = await Promise.all(promesas);
      renderPacientes(listaPacientesOriginal);
    } catch (e) {
      console.error(e);
    }
  }

  function renderPacientes(lista: any[]): void {
    const tbody = document.getElementById('cuerpo-tabla-pacientes') as HTMLTableSectionElement;
    tbody.innerHTML = '';
    if (lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--text-muted);">No se encontraron pacientes que coincidan con la búsqueda.</td></tr>';
      return;
    }
    lista.forEach((p) => {
      const apP = p.apellidoPaterno || '';
      const apM = p.apellidoMaterno || '';
      const runCodificado = encodeURIComponent(p.runP || '');
      tbody.insertAdjacentHTML(
        'beforeend',
        `<tr><td>${p.runP_Legible}</td><td>${p.nombre}</td><td>${apP} ${apM}</td><td>${p.telefono_Legible}</td><td style="white-space: nowrap;"><button class="btn-action outline" onclick="window.abrirModalEditarPaciente('${runCodificado}')"><i class="fa-solid fa-pen"></i> Editar</button> <button class="btn-action danger" onclick="window.eliminarPaciente('${runCodificado}')"><i class="fa-solid fa-trash"></i></button></td></tr>`
      );
    });
  }

  async function cargarEmpleadosAdmin(): Promise<void> {
    try {
      const tbody = document.getElementById('cuerpo-tabla-empleados') as HTMLTableSectionElement;
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--primary);">Buscando Empleados... <i class="fa-solid fa-spinner fa-spin"></i></td></tr>';

      const cifrados = await getEmpleados();
      const sinAdmins = cifrados.filter((emp: any) => emp.rolIdRol !== 1);

      const promesas = sinAdmins.map(async (emp: any) => {
        const rutReal = await desencriptarDato(emp.run);
        return { ...emp, rutLegible: rutReal };
      });

      listaEmpleadosOriginal = await Promise.all(promesas);
      renderEmpleados(listaEmpleadosOriginal);
    } catch {
      const tbody = document.getElementById('cuerpo-tabla-empleados') as HTMLTableSectionElement;
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--danger);">No se pudo conectar a la API de Empleados.</td></tr>';
    }
  }

  function renderEmpleados(lista: any[]): void {
    const tbody = document.getElementById('cuerpo-tabla-empleados') as HTMLTableSectionElement;
    tbody.innerHTML = '';
    if (lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--text-muted);">No hay empleados registrados.</td></tr>';
      return;
    }
    lista.forEach((emp) => {
      const apP = emp.apellidoPaterno || '';
      const apM = emp.apellidoMaterno || '';
      let rol = 'Sin Rol';
      let badgeClass = '';
      if (emp.rolIdRol === 2) { rol = 'Médico'; badgeClass = 'bg-success'; }
      else if (emp.rolIdRol === 3) { rol = 'Autorizador'; badgeClass = 'bg-primary'; }
      else if (emp.rolIdRol === 4) { rol = 'Cuidador'; badgeClass = 'bg-secondary'; }
      const runCodificado = encodeURIComponent(emp.run || '');
      tbody.insertAdjacentHTML('beforeend', `<tr><td>${emp.rutLegible}</td><td>${emp.nombre || 'N/A'}</td><td>${apP} ${apM}</td><td><span class="badge ${badgeClass}">${rol}</span></td><td style="white-space: nowrap;"><button class="btn-action outline" onclick="window.abrirModalEditarEmpleado('${runCodificado}')"><i class="fa-solid fa-pen"></i> Editar</button> <button class="btn-action danger" onclick="window.eliminarEmpleado('${runCodificado}')"><i class="fa-solid fa-trash"></i></button></td></tr>`);
    });
  }

  (window as any).cambiarDirectorio = function (tipo: 'pacientes' | 'empleados'): void {
    const btnP = document.getElementById('btn-tab-pacientes') as HTMLButtonElement;
    const btnE = document.getElementById('btn-tab-empleados') as HTMLButtonElement;
    const cP = document.getElementById('contenedor-pacientes') as HTMLElement;
    const cE = document.getElementById('contenedor-empleados') as HTMLElement;
    const fP = document.getElementById('filtros-pacientes') as HTMLElement;
    const fE = document.getElementById('filtros-empleados') as HTMLElement;

    if (tipo === 'pacientes') {
      btnP.classList.remove('outline');
      btnE.classList.add('outline');
      cP.style.display = 'block';
      cE.style.display = 'none';
      if (fP) fP.style.display = 'flex';
      if (fE) fE.style.display = 'none';
      cargarPacientesAdmin();
    } else {
      btnE.classList.remove('outline');
      btnP.classList.add('outline');
      cE.style.display = 'block';
      cP.style.display = 'none';
      if (fE) fE.style.display = 'flex';
      if (fP) fP.style.display = 'none';
      cargarEmpleadosAdmin();
    }
  };

  (window as any).abrirModalAgregar = function (tipo: 'paciente' | 'empleado'): void {
    const modal = document.getElementById(tipo === 'paciente' ? 'modal-agregar-paciente' : 'modal-agregar-empleado') as HTMLElement;
    if (modal) modal.style.display = 'flex';
  };

  (window as any).cerrarModalAgregar = function (tipo: 'paciente' | 'empleado'): void {
    const modal = document.getElementById(tipo === 'paciente' ? 'modal-agregar-paciente' : 'modal-agregar-empleado') as HTMLElement;
    if (modal) { modal.style.display = 'none'; const form = modal.querySelector('form'); if (form) form.reset(); }
  };

  (window as any).filtrarPacientesAdmin = function (): void {
    const rutBuscado = (document.getElementById('filtro-rut-pac') as HTMLInputElement).value.toLowerCase().trim();
    renderPacientes(listaPacientesOriginal.filter((pac: any) => pac.runP_Legible.toLowerCase().includes(rutBuscado)));
  };

  (window as any).guardarNuevoPaciente = async function (): Promise<void> {
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const rutInput = getVal('nuevo-pac-rut');
    const telInput = getVal('nuevo-pac-tel');
    const nombreInput = getVal('nuevo-pac-nombre');
    const apPaternoInput = getVal('nuevo-pac-apPaterno');
    const apMaternoInput = getVal('nuevo-pac-apMaterno');
    const correoInput = getVal('nuevo-pac-correo');
    const passInput = getVal('nuevo-pac-password');
    const generoInput = (document.getElementById('nuevo-pac-genero') as HTMLSelectElement).value;
    const edadInput = (document.getElementById('nuevo-pac-edad') as HTMLInputElement).value;
    const alturaInput = (document.getElementById('nuevo-pac-altura') as HTMLInputElement).value;
    const pesoInput = (document.getElementById('nuevo-pac-peso') as HTMLInputElement).value;

    if (!rutInput || !telInput || !nombreInput || !apPaternoInput) {
      alert('Por favor, llena los campos principales (RUT, Teléfono, Nombre y Apellido).');
      return;
    }

    try {
      const [rutE, telE, corE, passE] = await Promise.all([
        encriptarDato(rutInput), encriptarDato(telInput),
        correoInput ? encriptarDato(correoInput) : Promise.resolve(null),
        passInput ? encriptarDato(passInput) : Promise.resolve(null),
      ]);

      await postPaciente({
        runP: rutE, nombre: nombreInput, apellidoPaterno: apPaternoInput, apellidoMaterno: apMaternoInput,
        correo: corE, password: passE, genero: generoInput,
        edad: edadInput ? parseInt(edadInput) : null, altura: alturaInput ? parseInt(alturaInput) : null,
        peso: pesoInput ? parseInt(pesoInput) : null, telefono: telE,
      });

      alert('¡Paciente guardado exitosamente!');
      (window as any).cerrarModalAgregar('paciente');
      cargarPacientesAdmin();
    } catch {
      alert('⚠️ ALERTA DE SEGURIDAD: No se pudo conectar con el motor de encriptación (Puerto 8081).');
    }
  };

  (window as any).aplicarFiltros = function (): void {
    const rutBuscado = (document.getElementById('filtro-rut-emp') as HTMLInputElement).value.toLowerCase().trim();
    const rolBuscado = (document.getElementById('filtro-rol-emp') as HTMLSelectElement).value.toLowerCase();
    const filtrados = listaEmpleadosOriginal.filter((emp: any) => {
      const coincideRut = emp.rutLegible.toLowerCase().includes(rutBuscado);
      let rolTexto = '';
      if (emp.rolIdRol === 2) rolTexto = 'medico';
      if (emp.rolIdRol === 3) rolTexto = 'autorizador';
      if (emp.rolIdRol === 4) rolTexto = 'cuidador';
      return coincideRut && (rolBuscado === '' || rolTexto === rolBuscado);
    });
    renderEmpleados(filtrados);
  };

  (window as any).guardarNuevoEmpleado = async function (): Promise<void> {
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const rutInput = getVal('nuevo-emp-rut');
    const nombreInput = getVal('nuevo-emp-nombre');
    const apPaternoInput = getVal('nuevo-emp-apPaterno');
    const apMaternoInput = getVal('nuevo-emp-apMaterno');
    const correoInput = getVal('nuevo-emp-correo');
    const passwordInput = getVal('nuevo-emp-password');
    const rolInput = (document.getElementById('nuevo-emp-rol') as HTMLSelectElement).value;
    const sucursalInput = (document.getElementById('nuevo-emp-sucursal') as HTMLSelectElement).value;

    if (!rutInput || !nombreInput || !apPaternoInput || !correoInput || !passwordInput) {
      alert('Por favor, llena todos los campos obligatorios del empleado.');
      return;
    }

    try {
      const [rutE, corE, passE] = await Promise.all([
        encriptarDato(rutInput), encriptarDato(correoInput), encriptarDato(passwordInput),
      ]);

      await postEmpleado({
        run: rutE, nombre: nombreInput, apellidoPaterno: apPaternoInput, apellidoMaterno: apMaternoInput,
        correo: corE, password: passE, rolIdRol: parseInt(rolInput), sucursalIdSucursal: parseInt(sucursalInput),
      });

      alert('¡Empleado guardado exitosamente!');
      (window as any).cerrarModalAgregar('empleado');
      cargarEmpleadosAdmin();
    } catch {
      alert('⚠️ ALERTA DE SEGURIDAD: No se pudo conectar con el motor de encriptación. Guardado bloqueado.');
    }
  };

  (window as any).abrirModalEditarPaciente = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const paciente = listaPacientesOriginal.find((p: any) => p.runP === run);
    if (!paciente) {
      alert('No se encontró el paciente seleccionado.');
      return;
    }

    const correoLegible = limpiarValorDesencriptado(await desencriptarDato(paciente.correo));
    pacienteEditando = { ...paciente, correoLegible };

    setValor('edit-pac-rut', paciente.runP_Legible);
    setValor('edit-pac-tel', limpiarValorDesencriptado(paciente.telefono_Legible));
    setValor('edit-pac-nombre', paciente.nombre);
    setValor('edit-pac-apPaterno', paciente.apellidoPaterno);
    setValor('edit-pac-apMaterno', paciente.apellidoMaterno);
    setValor('edit-pac-genero', ['M', 'F', 'O'].includes(paciente.genero) ? paciente.genero : 'M');
    setValor('edit-pac-correo', correoLegible);
    setValor('edit-pac-password', '');
    setValor('edit-pac-edad', paciente.edad);
    setValor('edit-pac-altura', paciente.altura);
    setValor('edit-pac-peso', paciente.peso);

    const modal = document.getElementById('modal-editar-paciente') as HTMLElement | null;
    if (modal) modal.style.display = 'flex';
  };

  (window as any).cerrarModalEditarPaciente = function (): void {
    const modal = document.getElementById('modal-editar-paciente') as HTMLElement | null;
    if (modal) {
      modal.style.display = 'none';
      const form = modal.querySelector('form') as HTMLFormElement | null;
      if (form) form.reset();
    }
    pacienteEditando = null;
  };

  (window as any).guardarEdicionPaciente = async function (): Promise<void> {
    if (!pacienteEditando) return;

    const paciente = pacienteEditando;
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const telInput = getVal('edit-pac-tel');
    const nombreInput = getVal('edit-pac-nombre');
    const apPaternoInput = getVal('edit-pac-apPaterno');
    const apMaternoInput = getVal('edit-pac-apMaterno');
    const correoInput = getVal('edit-pac-correo');
    const passInput = getVal('edit-pac-password');
    const generoInput = (document.getElementById('edit-pac-genero') as HTMLSelectElement).value;
    const edadInput = (document.getElementById('edit-pac-edad') as HTMLInputElement).value;
    const alturaInput = (document.getElementById('edit-pac-altura') as HTMLInputElement).value;
    const pesoInput = (document.getElementById('edit-pac-peso') as HTMLInputElement).value;
    const boton = document.getElementById('btn-guardar-edicion-paciente') as HTMLButtonElement | null;

    if (!telInput || !nombreInput || !apPaternoInput) {
      alert('Por favor, completa Teléfono, Nombre y Apellido Paterno.');
      return;
    }

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    }

    try {
      const telefonoEncriptado = await encriptarDato(telInput);
      const correoEncriptado = correoInput ? await encriptarDato(correoInput) : (paciente.correo || null);
      const passwordEncriptado = passInput ? await encriptarDato(passInput) : (paciente.password || null);

      await updatePaciente(paciente.runP, {
        runP: paciente.runP,
        nombre: nombreInput,
        apellidoPaterno: apPaternoInput,
        apellidoMaterno: apMaternoInput,
        correo: correoEncriptado,
        password: passwordEncriptado,
        genero: generoInput,
        edad: edadInput ? parseInt(edadInput) : null,
        altura: alturaInput ? parseInt(alturaInput) : null,
        peso: pesoInput ? parseInt(pesoInput) : null,
        telefono: telefonoEncriptado,
      });

      alert('Paciente actualizado correctamente.');
      (window as any).cerrarModalEditarPaciente();
      cargarPacientesAdmin();
    } catch (error) {
      alert(`No se pudo actualizar el paciente. ${mensajeError(error)}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Cambios';
      }
    }
  };

  (window as any).eliminarPaciente = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const paciente = listaPacientesOriginal.find((p: any) => p.runP === run);
    if (!paciente) {
      alert('No se encontró el paciente seleccionado.');
      return;
    }

    const nombreCompleto = `${paciente.nombre || ''} ${paciente.apellidoPaterno || ''} ${paciente.apellidoMaterno || ''}`.trim();
    if (!confirm(`¿Eliminar definitivamente al paciente ${nombreCompleto || paciente.runP_Legible}?\nEsta acción no se puede deshacer.`)) return;

    try {
      await deletePaciente(run);
      alert('Paciente eliminado correctamente.');
      cargarPacientesAdmin();
    } catch (error) {
      alert(`No se pudo eliminar el paciente. ${mensajeError(error)}`);
    }
  };

  (window as any).abrirModalEditarEmpleado = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const empleado = listaEmpleadosOriginal.find((e: any) => e.run === run);
    if (!empleado) {
      alert('No se encontró el empleado seleccionado.');
      return;
    }

    const correoLegible = limpiarValorDesencriptado(await desencriptarDato(empleado.correo));
    empleadoEditando = { ...empleado, correoLegible };

    setValor('edit-emp-rut', empleado.rutLegible);
    setValor('edit-emp-nombre', empleado.nombre);
    setValor('edit-emp-apPaterno', empleado.apellidoPaterno);
    setValor('edit-emp-apMaterno', empleado.apellidoMaterno);
    setValor('edit-emp-correo', correoLegible);
    setValor('edit-emp-password', '');
    setValor('edit-emp-rol', [2, 3, 4].includes(empleado.rolIdRol) ? empleado.rolIdRol : 2);
    setValor('edit-emp-sucursal', empleado.sucursalIdSucursal || 1);

    const modal = document.getElementById('modal-editar-empleado') as HTMLElement | null;
    if (modal) modal.style.display = 'flex';
  };

  (window as any).cerrarModalEditarEmpleado = function (): void {
    const modal = document.getElementById('modal-editar-empleado') as HTMLElement | null;
    if (modal) {
      modal.style.display = 'none';
      const form = modal.querySelector('form') as HTMLFormElement | null;
      if (form) form.reset();
    }
    empleadoEditando = null;
  };

  (window as any).guardarEdicionEmpleado = async function (): Promise<void> {
    if (!empleadoEditando) return;

    const empleado = empleadoEditando;
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const nombreInput = getVal('edit-emp-nombre');
    const apPaternoInput = getVal('edit-emp-apPaterno');
    const apMaternoInput = getVal('edit-emp-apMaterno');
    const correoInput = getVal('edit-emp-correo');
    const passwordInput = getVal('edit-emp-password');
    const rolInput = (document.getElementById('edit-emp-rol') as HTMLSelectElement).value;
    const sucursalInput = (document.getElementById('edit-emp-sucursal') as HTMLInputElement).value;
    const boton = document.getElementById('btn-guardar-edicion-empleado') as HTMLButtonElement | null;

    if (!nombreInput || !apPaternoInput) {
      alert('Por favor, completa Nombre y Apellido Paterno.');
      return;
    }

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    }

    try {
      const correoEncriptado = correoInput ? await encriptarDato(correoInput) : (empleado.correo || null);
      const passwordEncriptado = passwordInput ? await encriptarDato(passwordInput) : (empleado.password || null);

      await updateEmpleado(empleado.run, {
        run: empleado.run,
        nombre: nombreInput,
        apellidoPaterno: apPaternoInput,
        apellidoMaterno: apMaternoInput,
        correo: correoEncriptado,
        password: passwordEncriptado,
        rolIdRol: parseInt(rolInput),
        sucursalIdSucursal: parseInt(sucursalInput),
      });

      alert('Empleado actualizado correctamente.');
      (window as any).cerrarModalEditarEmpleado();
      cargarEmpleadosAdmin();
    } catch (error) {
      alert(`No se pudo actualizar el empleado. ${mensajeError(error)}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Cambios';
      }
    }
  };

  (window as any).eliminarEmpleado = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const empleado = listaEmpleadosOriginal.find((e: any) => e.run === run);
    if (!empleado) {
      alert('No se encontró el empleado seleccionado.');
      return;
    }

    const nombreCompleto = `${empleado.nombre || ''} ${empleado.apellidoPaterno || ''} ${empleado.apellidoMaterno || ''}`.trim();
    if (!confirm(`¿Eliminar definitivamente al empleado ${nombreCompleto || empleado.rutLegible}?\nEsta acción no se puede deshacer.`)) return;

    try {
      await deleteEmpleado(run);
      alert('Empleado eliminado correctamente.');
      cargarEmpleadosAdmin();
    } catch (error) {
      alert(`No se pudo eliminar el empleado. ${mensajeError(error)}`);
    }
  };
}
