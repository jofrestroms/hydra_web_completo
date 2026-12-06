import { desencriptarDato, encriptarDato } from '../../Services/crypto';
import {
  getPacientes,
  getEmpleados,
  getEmpleadosFarmacia,
  getFarmacias,
  postPaciente,
  postEmpleado,
  postEmpleadoFarmacia,
  updatePaciente,
  updateEmpleado,
  updateEmpleadoFarmacia,
  deletePaciente,
  deleteEmpleado,
  deleteEmpleadoFarmacia,
  getCatalogoProtesis,
  getTiposProtesis,
  getClinicasProtesis,
  crearCatalogoProtesis,
  actualizarCatalogoProtesis,
  eliminarCatalogoProtesis,
  type CatalogoOpcion,
  type CatalogoProtesis,
  type CatalogoProtesisPayload,
  type EmpleadoFarmacia,
  type Farmacia,
} from '../../Services/api';
import { requireRol } from '../../Services/auth';

export function initAdmin(): void {
  if (!requireRol('ADMIN')) return;

  let listaEmpleadosOriginal: any[] = [];
  let listaEmpleadosFarmaciaOriginal: any[] = [];
  let listaPacientesOriginal: any[] = [];
  let listaProtesisOriginal: CatalogoProtesis[] = [];
  let opcionesTipos: CatalogoOpcion[] = [];
  let opcionesClinicas: CatalogoOpcion[] = [];
  let farmaciasCache: Farmacia[] = [];
  let pacienteEditando: any = null;
  let empleadoEditando: any = null;
  let empleadoFarmaciaEditando: EmpleadoFarmacia | null = null;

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

  function escapeHtml(valor: unknown): string {
    return String(valor ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  document.addEventListener('DOMContentLoaded', () => {
    cargarPacientesAdmin();
    const inputImagen = document.getElementById('protesis-imagen') as HTMLInputElement | null;
    inputImagen?.addEventListener('change', () => {
      const archivo = inputImagen.files?.[0];
      if (!archivo) return;
      const preview = document.getElementById('protesis-imagen-preview');
      if (preview) preview.innerHTML = `<img src="${URL.createObjectURL(archivo)}" alt="Vista previa" style="max-width:100%;max-height:160px;object-fit:contain;border-radius:8px;">`;
    });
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

  async function obtenerFarmacias(): Promise<Farmacia[]> {
    if (farmaciasCache.length > 0) return farmaciasCache;
    try {
      farmaciasCache = await getFarmacias();
    } catch {
      farmaciasCache = [];
    }
    return farmaciasCache;
  }

  async function llenarSelectFarmacias(id: string, valor?: number | null): Promise<void> {
    const select = document.getElementById(id) as HTMLSelectElement | null;
    if (!select) return;

    const farmacias = await obtenerFarmacias();
    select.innerHTML = '';

    if (farmacias.length === 0) {
      const opcion = document.createElement('option');
      opcion.value = '';
      opcion.textContent = 'Sin farmacias registradas';
      select.appendChild(opcion);
      return;
    }

    farmacias.forEach((farmacia) => {
      const opcion = document.createElement('option');
      opcion.value = String(farmacia.idFarmacias);
      opcion.textContent = farmacia.nombre || `Farmacia ${farmacia.idFarmacias}`;
      select.appendChild(opcion);
    });

    if (valor != null) select.value = String(valor);
  }

  async function cargarEmpleadosFarmaciaAdmin(): Promise<void> {
    const tbody = document.getElementById('cuerpo-tabla-farmacia') as HTMLTableSectionElement | null;
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--primary);">Buscando empleados de farmacia... <i class="fa-solid fa-spinner fa-spin"></i></td></tr>';

    try {
      await obtenerFarmacias();
      const cifrados = await getEmpleadosFarmacia();
      listaEmpleadosFarmaciaOriginal = await Promise.all(cifrados.map(async (emp) => {
        const [rut, correo] = await Promise.all([
          desencriptarDato(emp.runEf),
          desencriptarDato(emp.correo),
        ]);
        return {
          ...emp,
          rutLegible: limpiarValorDesencriptado(rut),
          correoLegible: limpiarValorDesencriptado(correo),
        };
      }));
      renderEmpleadosFarmacia();
    } catch (error) {
      console.error(error);
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--danger);">No se pudo conectar a la API de Empleados de Farmacia.</td></tr>';
    }
  }

  function renderEmpleadosFarmacia(): void {
    const tbody = document.getElementById('cuerpo-tabla-farmacia') as HTMLTableSectionElement | null;
    if (!tbody) return;

    tbody.innerHTML = '';

    if (listaEmpleadosFarmaciaOriginal.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">No hay empleados de farmacia registrados.</td></tr>';
      return;
    }

    listaEmpleadosFarmaciaOriginal.forEach((emp: any) => {
      const apellidos = `${emp.apellidoPaterno || ''} ${emp.apellidoMaterno || ''}`.trim();
      const farmacia = farmaciasCache.find((f) => Number(f.idFarmacias) === Number(emp.farmaciasIdFarmacias));
      const nombreFarmacia = farmacia?.nombre || (emp.farmaciasIdFarmacias ? `Farmacia ${emp.farmaciasIdFarmacias}` : 'Sin asignar');
      const runCodificado = encodeURIComponent(emp.runEf || '');

      tbody.insertAdjacentHTML(
        'beforeend',
        `<tr><td>${escapeHtml(emp.rutLegible || 'Sin registro')}</td><td>${escapeHtml(emp.nombre || 'Sin registro')}</td><td>${escapeHtml(apellidos || 'Sin registro')}</td><td>${escapeHtml(emp.correoLegible || 'Sin registro')}</td><td>${escapeHtml(nombreFarmacia)}</td><td style="white-space: nowrap;"><button class="btn-action outline" onclick="window.abrirModalEditarEmpleadoFarmacia('${runCodificado}')"><i class="fa-solid fa-pen"></i> Editar</button> <button class="btn-action danger" onclick="window.eliminarEmpleadoFarmacia('${runCodificado}')"><i class="fa-solid fa-trash"></i></button></td></tr>`
      );
    });
  }

  function llenarSelect(id: string, opciones: CatalogoOpcion[], placeholder: string): void {
    const select = document.getElementById(id) as HTMLSelectElement | null;
    if (!select) return;
    select.innerHTML = '';
    const primera = document.createElement('option');
    primera.value = '';
    primera.textContent = placeholder;
    select.appendChild(primera);
    opciones.forEach((opcion) => {
      const option = document.createElement('option');
      option.value = String(opcion.id);
      option.textContent = opcion.nombre;
      select.appendChild(option);
    });
  }

  async function cargarOpcionesProtesis(): Promise<void> {
    if (opcionesTipos.length === 0) opcionesTipos = await getTiposProtesis();
    if (opcionesClinicas.length === 0) opcionesClinicas = await getClinicasProtesis();
    llenarSelect('protesis-tipo', opcionesTipos, 'Seleccionar tipo');
    llenarSelect('protesis-clinica', opcionesClinicas, 'Seleccionar clínica');
  }

  async function cargarProtesisAdmin(): Promise<void> {
    try {
      const tbody = document.getElementById('cuerpo-tabla-protesis') as HTMLTableSectionElement;
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--primary);">Consultando catálogo... <i class="fa-solid fa-spinner fa-spin"></i></td></tr>';
      await cargarOpcionesProtesis();
      listaProtesisOriginal = await getCatalogoProtesis();
      renderProtesisAdmin(listaProtesisOriginal);
    } catch (error) {
      console.error(error);
      const tbody = document.getElementById('cuerpo-tabla-protesis') as HTMLTableSectionElement;
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--danger);">No se pudo cargar el catálogo de prótesis.</td></tr>';
    }
  }

  function renderProtesisAdmin(lista: CatalogoProtesis[]): void {
    const tbody = document.getElementById('cuerpo-tabla-protesis') as HTMLTableSectionElement;
    tbody.innerHTML = '';
    if (lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">No hay prótesis registradas.</td></tr>';
      return;
    }
    lista.forEach((item) => {
      const id = Number(item.idItem);
      const imagen = item.imagenUrl
        ? `<img src="${escapeHtml(item.imagenUrl)}" alt="${escapeHtml(item.nombre)}" style="width:56px;height:56px;object-fit:cover;border-radius:8px;">`
        : '<i class="fa-solid fa-bolt" style="color:var(--text-muted);"></i>';
      tbody.insertAdjacentHTML('beforeend', `
        <tr>
          <td>${imagen}</td>
          <td>${escapeHtml(item.nombre)}</td>
          <td>${escapeHtml(item.descripcion || '—')}</td>
          <td>${escapeHtml(item.stock)} / mín. ${escapeHtml(item.stockMinimo ?? 0)}</td>
          <td>${escapeHtml(item.tipoNombre || '—')}</td>
          <td style="white-space: nowrap;">
            <button class="btn-action outline" onclick="window.abrirModalProtesis(${id})"><i class="fa-solid fa-pen"></i> Modificar</button>
            <button class="btn-action danger" onclick="window.eliminarProtesisAdmin(${id})"><i class="fa-solid fa-trash"></i></button>
          </td>
        </tr>
      `);
    });
  }

  (window as any).abrirModalProtesis = async function (idItem?: number): Promise<void> {
    const modal = document.getElementById('modal-protesis') as HTMLElement | null;
    if (!modal) return;
    const form = modal.querySelector('form') as HTMLFormElement | null;
    form?.reset();

    setValor('protesis-id', idItem ?? '');
    setValor('protesis-nombre', '');
    setValor('protesis-descripcion', '');
    setValor('protesis-stock', 0);
    setValor('protesis-stock-minimo', 1);
    setValor('protesis-tipo', '');
    setValor('protesis-clinica', '');

    const titulo = document.getElementById('titulo-modal-protesis');
    if (titulo) titulo.innerHTML = '<i class="fa-solid fa-bolt"></i> Agregar Prótesis';
    const preview = document.getElementById('protesis-imagen-preview');
    if (preview) preview.innerHTML = 'Sin imagen';

    try {
      await cargarOpcionesProtesis();
      if (idItem != null) {
        const item = listaProtesisOriginal.find((p) => Number(p.idItem) === Number(idItem));
        if (!item) {
          alert('No se encontró la prótesis seleccionada.');
          return;
        }
        if (titulo) titulo.innerHTML = '<i class="fa-solid fa-pen"></i> Modificar Prótesis';
        setValor('protesis-id', item.idItem);
        setValor('protesis-nombre', item.nombre);
        setValor('protesis-descripcion', item.descripcion || '');
        setValor('protesis-stock', item.stock);
        setValor('protesis-stock-minimo', item.stockMinimo ?? 0);
        setValor('protesis-tipo', item.tipoId ?? '');
        setValor('protesis-clinica', item.clinicaId ?? '');
        if (preview && item.imagenUrl) {
          preview.innerHTML = `<img src="${escapeHtml(item.imagenUrl)}" alt="Imagen de ${escapeHtml(item.nombre)}" style="max-width:100%;max-height:160px;object-fit:contain;border-radius:8px;">`;
        }
      }
      modal.style.display = 'flex';
    } catch (error) {
      alert(`No se pudo preparar el formulario. ${mensajeError(error)}`);
    }
  };

  (window as any).cerrarModalProtesis = function (): void {
    const modal = document.getElementById('modal-protesis') as HTMLElement | null;
    if (modal) modal.style.display = 'none';
  };

  (window as any).guardarProtesisAdmin = async function (): Promise<void> {
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value.trim();
    const idTexto = getVal('protesis-id');
    const nombre = getVal('protesis-nombre');
    const descripcion = getVal('protesis-descripcion');
    const stock = Number(getVal('protesis-stock'));
    const stockMinimo = Number(getVal('protesis-stock-minimo'));
    const tipoId = Number(getVal('protesis-tipo'));
    const clinicaTexto = getVal('protesis-clinica');
    const inputImagen = document.getElementById('protesis-imagen') as HTMLInputElement | null;
    const imagen = inputImagen?.files?.[0] ?? null;
    const boton = document.getElementById('btn-guardar-protesis') as HTMLButtonElement | null;

    if (!nombre || !Number.isFinite(tipoId) || tipoId <= 0) {
      alert('Completa el nombre y selecciona un tipo de prótesis.');
      return;
    }
    if (!Number.isFinite(stock) || stock < 0 || !Number.isFinite(stockMinimo) || stockMinimo < 0) {
      alert('El stock y el stock mínimo deben ser números mayores o iguales a 0.');
      return;
    }

    const payload: CatalogoProtesisPayload = {
      nombre,
      descripcion: descripcion || null,
      stock,
      stockMinimo,
      tipoId,
      clinicaId: clinicaTexto ? Number(clinicaTexto) : null,
      imagen,
    };

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    }
    try {
      if (idTexto) await actualizarCatalogoProtesis(Number(idTexto), payload);
      else await crearCatalogoProtesis(payload);
      alert(idTexto ? 'Prótesis actualizada correctamente.' : 'Prótesis agregada correctamente.');
      (window as any).cerrarModalProtesis();
      await cargarProtesisAdmin();
    } catch (error) {
      alert(`No se pudo guardar la prótesis. ${mensajeError(error)}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Prótesis';
      }
    }
  };

  (window as any).eliminarProtesisAdmin = async function (idItem: number): Promise<void> {
    const item = listaProtesisOriginal.find((p) => Number(p.idItem) === Number(idItem));
    if (!item) return;
    if (!confirm(`¿Eliminar la prótesis "${item.nombre}"?\nLa imagen asociada también se borrará del bucket.`)) return;
    try {
      await eliminarCatalogoProtesis(Number(idItem));
      alert('Prótesis eliminada correctamente.');
      await cargarProtesisAdmin();
    } catch (error) {
      alert(`No se pudo eliminar la prótesis. ${mensajeError(error)}`);
    }
  };

  (window as any).cambiarDirectorio = function (tipo: 'pacientes' | 'empleados' | 'farmacia' | 'protesis'): void {
    const botones: Record<string, HTMLElement | null> = {
      pacientes: document.getElementById('btn-tab-pacientes'),
      empleados: document.getElementById('btn-tab-empleados'),
      farmacia: document.getElementById('btn-tab-farmacia'),
      protesis: document.getElementById('btn-tab-protesis'),
    };
    const contenedores: Record<string, HTMLElement | null> = {
      pacientes: document.getElementById('contenedor-pacientes'),
      empleados: document.getElementById('contenedor-empleados'),
      farmacia: document.getElementById('contenedor-farmacia'),
      protesis: document.getElementById('contenedor-protesis'),
    };
    const filtros: Record<string, HTMLElement | null> = {
      pacientes: document.getElementById('filtros-pacientes'),
      empleados: document.getElementById('filtros-empleados'),
    };

    Object.entries(botones).forEach(([clave, boton]) => {
      if (!boton) return;
      if (clave === tipo) boton.classList.remove('outline');
      else boton.classList.add('outline');
    });
    Object.entries(contenedores).forEach(([clave, contenedor]) => {
      if (contenedor) contenedor.style.display = clave === tipo ? 'block' : 'none';
    });
    Object.entries(filtros).forEach(([clave, filtro]) => {
      if (filtro) filtro.style.display = clave === tipo ? 'flex' : 'none';
    });

    if (tipo === 'pacientes') cargarPacientesAdmin();
    else if (tipo === 'empleados') cargarEmpleadosAdmin();
    else if (tipo === 'farmacia') cargarEmpleadosFarmaciaAdmin();
    else cargarProtesisAdmin();
  };

  (window as any).abrirModalAgregar = function (tipo: 'paciente' | 'empleado' | 'farmacia' | 'protesis'): void {
    if (tipo === 'protesis') {
      void (window as any).abrirModalProtesis();
      return;
    }
    if (tipo === 'farmacia') {
      void llenarSelectFarmacias('nuevo-farm-farmacia');
    }
    const ids: Record<string, string> = {
      paciente: 'modal-agregar-paciente',
      empleado: 'modal-agregar-empleado',
      farmacia: 'modal-agregar-farmacia',
    };
    const modal = document.getElementById(ids[tipo]) as HTMLElement | null;
    if (modal) modal.style.display = 'flex';
  };

  (window as any).cerrarModalAgregar = function (tipo: 'paciente' | 'empleado' | 'farmacia' | 'protesis'): void {
    const ids: Record<string, string> = {
      paciente: 'modal-agregar-paciente',
      empleado: 'modal-agregar-empleado',
      farmacia: 'modal-agregar-farmacia',
      protesis: 'modal-protesis',
    };
    const modal = document.getElementById(ids[tipo]) as HTMLElement | null;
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

  (window as any).abrirModalEditarEmpleadoFarmacia = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const empleado = listaEmpleadosFarmaciaOriginal.find((e: any) => e.runEf === run);
    if (!empleado) {
      alert('No se encontró el empleado de farmacia seleccionado.');
      return;
    }

    empleadoFarmaciaEditando = { ...empleado };

    setValor('edit-farm-rut', empleado.rutLegible);
    setValor('edit-farm-nombre', empleado.nombre);
    setValor('edit-farm-apPaterno', empleado.apellidoPaterno);
    setValor('edit-farm-apMaterno', empleado.apellidoMaterno);
    setValor('edit-farm-correo', limpiarValorDesencriptado(await desencriptarDato(empleado.correo)));
    setValor('edit-farm-password', '');

    await llenarSelectFarmacias('edit-farm-farmacia', empleado.farmaciasIdFarmacias);

    const modal = document.getElementById('modal-editar-farmacia') as HTMLElement | null;
    if (modal) modal.style.display = 'flex';
  };

  (window as any).cerrarModalEditarEmpleadoFarmacia = function (): void {
    const modal = document.getElementById('modal-editar-farmacia') as HTMLElement | null;
    if (modal) {
      modal.style.display = 'none';
      const form = modal.querySelector('form') as HTMLFormElement | null;
      if (form) form.reset();
    }
    empleadoFarmaciaEditando = null;
  };

  (window as any).guardarNuevoEmpleadoFarmacia = async function (): Promise<void> {
    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value.trim();
    const rutInput = getVal('nuevo-farm-rut');
    const nombreInput = getVal('nuevo-farm-nombre');
    const apPaternoInput = getVal('nuevo-farm-apPaterno');
    const apMaternoInput = getVal('nuevo-farm-apMaterno');
    const correoInput = getVal('nuevo-farm-correo');
    const passwordInput = getVal('nuevo-farm-password');
    const farmaciaInput = getVal('nuevo-farm-farmacia');
    const boton = document.getElementById('btn-guardar-farmacia') as HTMLButtonElement | null;

    if (!rutInput || !nombreInput || !apPaternoInput || !apMaternoInput || !correoInput || !passwordInput) {
      alert('Por favor, completa todos los campos del empleado de farmacia.');
      return;
    }

    const farmaciaId = parseInt(farmaciaInput, 10);
    if (!Number.isInteger(farmaciaId) || farmaciaId <= 0) {
      alert('Selecciona una farmacia válida.');
      return;
    }

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    }

    try {
      const [rutE, correoE, passwordE] = await Promise.all([
        encriptarDato(rutInput),
        encriptarDato(correoInput),
        encriptarDato(passwordInput),
      ]);

      await postEmpleadoFarmacia({
        runEf: rutE,
        nombre: nombreInput,
        apellidoPaterno: apPaternoInput,
        apellidoMaterno: apMaternoInput,
        correo: correoE,
        password: passwordE,
        farmaciasIdFarmacias: farmaciaId,
      });

      alert('Empleado de farmacia guardado exitosamente.');
      (window as any).cerrarModalAgregar('farmacia');
      await cargarEmpleadosFarmaciaAdmin();
    } catch (error) {
      alert(`No se pudo guardar el empleado de farmacia. ${mensajeError(error)}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Empleado Farmacia';
      }
    }
  };

  (window as any).guardarEdicionEmpleadoFarmacia = async function (): Promise<void> {
    if (!empleadoFarmaciaEditando) {
      alert('No se encontró el empleado de farmacia seleccionado.');
      return;
    }

    const empleado = empleadoFarmaciaEditando;
    const runEf = empleado.runEf;
    if (!runEf) {
      alert('No se encontró el RUT del empleado de farmacia seleccionado.');
      return;
    }

    const getVal = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value.trim();
    const nombreInput = getVal('edit-farm-nombre');
    const apPaternoInput = getVal('edit-farm-apPaterno');
    const apMaternoInput = getVal('edit-farm-apMaterno');
    const correoInput = getVal('edit-farm-correo');
    const passwordInput = getVal('edit-farm-password');
    const farmaciaInput = getVal('edit-farm-farmacia');
    const boton = document.getElementById('btn-guardar-edicion-farmacia') as HTMLButtonElement | null;

    if (!nombreInput || !apPaternoInput) {
      alert('Por favor, completa Nombre y Apellido Paterno.');
      return;
    }

    const farmaciaId = parseInt(farmaciaInput, 10);
    if (!Number.isInteger(farmaciaId) || farmaciaId <= 0) {
      alert('Selecciona una farmacia válida.');
      return;
    }

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    }

    try {
      const correoE = correoInput ? await encriptarDato(correoInput) : (empleado.correo || null);
      const passwordE = passwordInput ? await encriptarDato(passwordInput) : (empleado.password || null);

      await updateEmpleadoFarmacia(runEf, {
        runEf,
        nombre: nombreInput,
        apellidoPaterno: apPaternoInput,
        apellidoMaterno: apMaternoInput,
        correo: correoE,
        password: passwordE,
        farmaciasIdFarmacias: farmaciaId,
      });

      alert('Empleado de farmacia actualizado correctamente.');
      (window as any).cerrarModalEditarEmpleadoFarmacia();
      await cargarEmpleadosFarmaciaAdmin();
    } catch (error) {
      alert(`No se pudo actualizar el empleado de farmacia. ${mensajeError(error)}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Cambios';
      }
    }
  };

  (window as any).eliminarEmpleadoFarmacia = async function (runCodificado: string): Promise<void> {
    const run = decodeURIComponent(runCodificado);
    const empleado = listaEmpleadosFarmaciaOriginal.find((e: any) => e.runEf === run);
    if (!empleado || !empleado.runEf) {
      alert('No se encontró el empleado de farmacia seleccionado.');
      return;
    }

    const nombreCompleto = `${empleado.nombre || ''} ${empleado.apellidoPaterno || ''} ${empleado.apellidoMaterno || ''}`.trim();
    if (!confirm(`¿Eliminar definitivamente al empleado de farmacia ${nombreCompleto || empleado.rutLegible}?\nEsta acción no se puede deshacer.`)) return;

    try {
      await deleteEmpleadoFarmacia(empleado.runEf);
      alert('Empleado de farmacia eliminado correctamente.');
      await cargarEmpleadosFarmaciaAdmin();
    } catch (error) {
      alert(`No se pudo eliminar el empleado de farmacia. ${mensajeError(error)}`);
    }
  };
}
