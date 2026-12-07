import { desencriptarDato, desencriptarSeguro, getUsuarioSesion, normalizarRut } from '../../Services/crypto';
import { getAuthHeaders, iniciarGuardiaSesion } from '../../Services/auth';
import { emitirReceta, getPacientes, getProtesisPaciente, getRecetas } from '../../Services/api';
import type { EmitirRecetaResponse, RecetaEmitida } from '../../Services/api';
import { WEB_BASE_URL } from '../../Services/config';

export function initHome(): void {
  let pacienteActualData: { nombreCompleto: string; rut: string; email: string } | null = null;
  let listaRecetaActual: Array<{ medicamento: string; dosis: string }> = [];

  document.addEventListener('DOMContentLoaded', () => {
    iniciarGuardiaSesion();
    cargarDatosMedico();
    cargarPacientes();

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('return') === 'perfil') {
      const pacGuardado = localStorage.getItem('pacienteActivo');
      if (pacGuardado) {
        const p = JSON.parse(pacGuardado);
        abrirPerfil(p.nombre, p.apP, p.apM, p.rut, p.fono, p.correoEnc, p.rutEnc || '');
      }
    }
  });

  function cargarDatosMedico(): void {
    const user = getUsuarioSesion();
    const el = document.getElementById('doc-name-sidebar');
    if (el) {
      el.innerText = user ? `Dr. ${user.nombre} ${user.apellidoPaterno}` : 'Cargando Médico...';
    }
  }

  async function cargarPacientes(): Promise<void> {
    const urlAPI = 'https://hydra-crud.onrender.com/api/pacientes';

    try {
      const tbody = document.getElementById('cuerpo-tabla-pacientes') as HTMLTableSectionElement;
      const res = await fetch(urlAPI, { headers: getAuthHeaders() });

      if (res.ok) {
        const cifrados: any[] = await res.json();
        const promesas = cifrados.map(async (p) => {
          const [rut, tel, correo] = await Promise.all([
            desencriptarDato(p.runP),
            desencriptarDato(p.telefono),
            desencriptarSeguro(p.correo),
          ]);
          return { ...p, runP: rut, telefono: tel, correo, correoEncriptado: p.correo || '', runPEncriptado: p.runP || '' };
        });
        const legibles = await Promise.all(promesas);

        tbody.innerHTML = '';
        legibles.forEach((p) => {
          const apP = p.apellidoPaterno || '';
          const apM = p.apellidoMaterno || '';
          const nombreCompleto = `${p.nombre} ${apP}`;

          const fila = `<tr>
            <td>${p.runP}</td>
            <td>${p.nombre}</td>
            <td>${apP} ${apM}</td>
            <td>${p.telefono}</td>
            <td style="display: flex; gap: 8px;">
              <button class="btn-action outline" style="display: flex; align-items: center; gap: 5px;" onclick="window.abrirPerfil('${p.nombre}', '${apP}', '${apM}', '${p.runP}', '${p.telefono}', '${p.correoEncriptado}', '${p.runPEncriptado}')">
                <i class="fa-solid fa-user-doctor"></i> Perfil Clínico
              </button>
              <button class="btn-action" style="background-color: #8b5cf6; color: white; border: none; display: flex; align-items: center; gap: 5px;" onclick="window.irAlDashboard('${nombreCompleto}', '${p.runP}')">
                <i class="fa-solid fa-chart-line"></i> Dashboard
              </button>
            </td>
          </tr>`;
          tbody.insertAdjacentHTML('beforeend', fila);
        });
      }
    } catch (e) {
      console.error(e);
    }
  }

  const abrirPerfil = function (
    nombre: string,
    apP: string,
    apM: string,
    rut: string,
    fono: string,
    correoEnc = '',
    rutEnc = ''
  ): void {
    const pacObj = { nombre, apP, apM, rut, fono, correoEnc, rutEnc };
    localStorage.setItem('pacienteActivo', JSON.stringify(pacObj));
    pacienteActualData = { nombreCompleto: `${nombre} ${apP}`, rut, email: '' };

    const iniciales = `${nombre.charAt(0).toUpperCase()}${apP.charAt(0).toUpperCase()}`;
    setText('pac-iniciales', iniciales);
    setText('pac-nombre-completo', `${nombre} ${apP} ${apM}`);
    setText('pac-rut-header', `RUN: ${rut}`);
    setText('pac-rut-grid', rut);
    setText('pac-fono', fono);
    setText('pac-correo', correoEnc ? 'Cargando...' : 'No registrado');

    if (correoEnc) {
      desencriptarSeguro(correoEnc).then((correo) => {
        if (!pacienteActualData || pacienteActualData.rut !== rut) return;
        const limpio = String(correo || '').trim();
        pacienteActualData.email = limpio.includes('@') ? limpio : '';
        setText('pac-correo', pacienteActualData.email || 'No registrado');
      });
    }

    actualizarVistaFinanzasModulo(rut);
    cargarRecetasPaciente(rut);
    cargarProtesisPaciente(rut, rutEnc);

    hide('vista-directorio');
    show('vista-perfil');
  };

  async function cargarProtesisPaciente(rut: string, rutEnc: string): Promise<void> {
    const el = document.getElementById('pac-modelo-protesis');
    if (!el) return;

    el.innerText = 'Cargando...';
    try {
      let runP = rutEnc;
      if (!runP) {
        const pacientes = await getPacientes();
        for (const p of pacientes) {
          const plano = (await desencriptarSeguro(p.runP)) ?? '';
          if (normalizarRut(plano) === normalizarRut(rut)) {
            runP = String(p.runP ?? '');
            break;
          }
        }
      }
      if (!runP) {
        el.innerText = 'No disponible';
        return;
      }

      const data = await getProtesisPaciente(runP);
      if (!pacienteActualData || pacienteActualData.rut !== rut) return;
      const items = Array.isArray(data) ? data : [];
      el.innerText = items.length
        ? items.map((p) => p.modelo).join(', ')
        : 'Sin prótesis vinculada';
    } catch {
      if (pacienteActualData && pacienteActualData.rut === rut) {
        el.innerText = 'No disponible';
      }
    }
  }
  (window as any).abrirPerfil = abrirPerfil;

  const volverAlDirectorio = function (): void {
    localStorage.removeItem('pacienteActivo');
    pacienteActualData = null;

    hide('vista-perfil');
    show('vista-directorio');
    window.history.replaceState({}, document.title, window.location.pathname);
  };
  (window as any).volverAlDirectorio = volverAlDirectorio;

  const irAlDashboard = function (nombrePaciente: string, rutPaciente: string): void {
    const datos14Dias: Array<{ fecha: string; usoHoras: string; bateria: number; temperatura: string }> = [];
    const hoy = new Date();

    for (let i = 13; i >= 0; i--) {
      const fecha = new Date(hoy);
      fecha.setDate(hoy.getDate() - i);
      datos14Dias.push({
        fecha: fecha.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' }),
        usoHoras: (Math.random() * (14 - 4) + 4).toFixed(1),
        bateria: Math.floor(Math.random() * (85 - 15) + 15),
        temperatura: (Math.random() * (39 - 28) + 28).toFixed(1),
      });
    }

    const dataDashboard = { paciente: nombrePaciente, rut: rutPaciente, telemetria: datos14Dias };
    localStorage.setItem('dashboardTemporal', JSON.stringify(dataDashboard));
    window.location.href = '/dashboard/';
  };
  (window as any).irAlDashboard = irAlDashboard;

  const generarDashboardActual = function (): void {
    if (pacienteActualData) {
      irAlDashboard(pacienteActualData.nombreCompleto, pacienteActualData.rut);
    }
  };
  (window as any).generarDashboardActual = generarDashboardActual;

  const abrirModalReceta = function (): void {
    show('modal-receta');
    renderizarListaReceta();
  };
  (window as any).abrirModalReceta = abrirModalReceta;

  const cerrarModalReceta = function (): void {
    hide('modal-receta');
    (document.getElementById('receta-med') as HTMLInputElement).value = '';
    (document.getElementById('receta-dosis') as HTMLInputElement).value = '';
    const indicaciones = document.getElementById('receta-indicaciones') as HTMLTextAreaElement | null;
    if (indicaciones) indicaciones.value = '';
    listaRecetaActual = [];
  };
  (window as any).cerrarModalReceta = cerrarModalReceta;

  const agregarMedicamentoAReceta = function (): void {
    const med = (document.getElementById('receta-med') as HTMLInputElement).value.trim();
    const dosis = (document.getElementById('receta-dosis') as HTMLInputElement).value.trim();

    if (!med || !dosis) {
      alert('Por favor, ingresa el medicamento y la dosis antes de agregar.');
      return;
    }

    listaRecetaActual.push({ medicamento: med, dosis });
    (document.getElementById('receta-med') as HTMLInputElement).value = '';
    (document.getElementById('receta-dosis') as HTMLInputElement).value = '';
    renderizarListaReceta();
  };
  (window as any).agregarMedicamentoAReceta = agregarMedicamentoAReceta;

  function renderizarListaReceta(): void {
    const contenedor = document.getElementById('contenedor-lista-receta') as HTMLElement;

    if (listaRecetaActual.length === 0) {
      contenedor.innerHTML = '<p style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 35px;">No hay medicamentos añadidos aún.</p>';
      return;
    }

    contenedor.innerHTML = listaRecetaActual
      .map(
        (item, index) => `
      <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; padding: 10px; border-bottom: 1px solid #e2e8f0; border-radius: 6px; margin-bottom: 5px;">
        <div>
          <strong style="font-size: 13px; color: #0f172a;">${item.medicamento}</strong><br>
          <span style="font-size: 11px; color: #64748b;"><i class="fa-solid fa-clock"></i> ${item.dosis}</span>
        </div>
        <button onclick="window.eliminarDeReceta(${index})" style="color: #ef4444; background: transparent; border: none; cursor: pointer; font-size: 14px;">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>`
      )
      .join('');
  }

  const eliminarDeReceta = function (index: number): void {
    listaRecetaActual.splice(index, 1);
    renderizarListaReceta();
  };
  (window as any).eliminarDeReceta = eliminarDeReceta;

  function escaparHtmlReceta(valor: unknown): string {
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

  function fechaReceta(valor?: string | null): string {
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

  async function cargarRecetasPaciente(rut: string): Promise<void> {
    const tbody = document.getElementById('cuerpo-tabla-recetas');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">Cargando recetas...</td></tr>';

    try {
      const recetas = await getRecetas(rut);
      const lista = Array.isArray(recetas) ? recetas : [];

      if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">El paciente no tiene recetas emitidas.</td></tr>';
        return;
      }

      tbody.innerHTML = lista
        .map((r: RecetaEmitida) => {
          const estado = estadoRecetaLegible(r.estado);
          const meds = Array.isArray(r.medicamentos)
            ? r.medicamentos
                .map((m) => `${escaparHtmlReceta(m.medicamento)} (${escaparHtmlReceta(m.dosis)})`)
                .join('<br>')
            : '';
          const viewer = r.viewerUrl || `${WEB_BASE_URL}/receta/?token=${encodeURIComponent(r.token)}`;
          const acciones = `
            <button class="btn-action outline" style="color:#2563eb; border-color:#2563eb; padding:5px 12px; font-size:12px;" data-url="${escaparHtmlReceta(viewer)}" onclick="window.open(this.dataset.url, '_blank')">
              <i class="fa-solid fa-qrcode"></i> Ver / QR
            </button>
            ${
              r.pdfUrl
                ? `<button class="btn-action outline" style="color:#16a34a; border-color:#16a34a; padding:5px 12px; font-size:12px;" data-url="${escaparHtmlReceta(r.pdfUrl)}" onclick="window.open(this.dataset.url, '_blank')"><i class="fa-solid fa-file-pdf"></i> PDF</button>`
                : ''
            }
          `;

          return `<tr>
            <td>${escaparHtmlReceta(fechaReceta(r.creadoEn))}</td>
            <td><span style="background:${estado.fondo}; color:${estado.color}; padding:4px 10px; border-radius:12px; font-size:11px; font-weight:700;">${escaparHtmlReceta(estado.texto)}</span></td>
            <td style="font-size:12px; line-height:1.4;">${meds || '-'}</td>
            <td style="display:flex; gap:8px; flex-wrap:wrap;">${acciones}</td>
          </tr>`;
        })
        .join('');
    } catch (e) {
      console.error('Error al cargar recetas:', e);
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--danger);">Error al cargar las recetas</td></tr>';
    }
  }

  const guardarReceta = async function (): Promise<void> {
    const paciente = pacienteActualData;
    if (!paciente) {
      alert('Selecciona un paciente antes de emitir la receta.');
      return;
    }
    if (listaRecetaActual.length === 0) {
      alert('Debes agregar al menos un medicamento a la lista antes de emitir la receta.');
      return;
    }

    const boton = document.getElementById('btn-confirmar-receta') as HTMLButtonElement | null;
    const textoOriginal = boton ? boton.innerHTML : '';
    const indicaciones = (document.getElementById('receta-indicaciones') as HTMLTextAreaElement | null)?.value.trim() || null;
    const usuario = getUsuarioSesion();
    const medicoNombre = usuario
      ? `${usuario.nombre || ''} ${usuario.apellidoPaterno || ''} ${usuario.apellidoMaterno || ''}`.trim() ||
        usuario.correo ||
        null
      : null;

    if (boton) {
      boton.disabled = true;
      boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Emitiendo...';
    }

    try {
      const respuesta = await emitirReceta({
        run: paciente.rut,
        pacienteNombre: paciente.nombreCompleto,
        email: paciente.email || null,
        medicoNombre,
        medicamentos: [...listaRecetaActual],
        indicaciones,
      });

      cerrarModalReceta();
      await cargarRecetasPaciente(paciente.rut);
      mostrarRecetaEmitida(respuesta);
    } catch (e) {
      console.error('Error al emitir receta:', e);
      alert(`No se pudo emitir la receta.\n${e instanceof Error ? e.message : 'Intenta nuevamente.'}`);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.innerHTML = textoOriginal;
      }
    }
  };
  (window as any).guardarReceta = guardarReceta;

  function mostrarRecetaEmitida(respuesta: EmitirRecetaResponse): void {
    const modal = document.getElementById('modal-receta-exito');
    if (!modal || !respuesta) return;

    const qr = document.getElementById('receta-exito-qr') as HTMLImageElement | null;
    if (qr) {
      if (respuesta.qrPngBase64) {
        qr.src = `data:image/png;base64,${respuesta.qrPngBase64}`;
        qr.style.display = 'block';
      } else {
        qr.removeAttribute('src');
        qr.style.display = 'none';
      }
    }

    const mensaje = document.getElementById('receta-exito-mensaje');
    if (mensaje) mensaje.textContent = respuesta.mensaje || 'Receta emitida. Queda pendiente de autorización.';

    const correo = document.getElementById('receta-exito-correo');
    if (correo) {
      correo.textContent = respuesta.emailEnviado
        ? `QR enviado a ${pacienteActualData?.email || 'el correo del paciente'}.`
        : 'El QR se enviará al correo del paciente cuando el Autorizador apruebe la receta.';
    }

    const viewer = document.getElementById('receta-exito-viewer') as HTMLAnchorElement | null;
    if (viewer) {
      viewer.href = respuesta.viewerUrl || '#';
      viewer.style.display = respuesta.viewerUrl ? 'inline-flex' : 'none';
    }

    const pdf = document.getElementById('receta-exito-pdf') as HTMLAnchorElement | null;
    if (pdf) {
      pdf.href = respuesta.pdfUrl || '#';
      pdf.style.display = respuesta.pdfUrl ? 'inline-flex' : 'none';
    }

    modal.style.display = 'flex';
  }

  const cerrarModalRecetaExito = function (): void {
    const modal = document.getElementById('modal-receta-exito');
    if (modal) modal.style.display = 'none';
  };
  (window as any).cerrarModalRecetaExito = cerrarModalRecetaExito;

  function actualizarVistaFinanzasModulo(rut: string): void {
    const finanzasGuardadas = localStorage.getItem('finanzas_paciente_' + rut);

    if (finanzasGuardadas) {
      const datos = JSON.parse(finanzasGuardadas);
      setText('finanzas-prevision-val', datos.prevision);
      setText('finanzas-seguro-val', datos.seguro);
      setText('finanzas-cobertura-val', datos.cobertura);

      hide('finanzas-form-bloque');
      show('finanzas-status-bloque');
    } else {
      const prevSel = document.getElementById('finanzas-prevision-sel') as HTMLSelectElement;
      const segSel = document.getElementById('finanzas-seguro-sel') as HTMLSelectElement;
      const cobInput = document.getElementById('finanzas-cobertura-input') as HTMLInputElement;
      if (prevSel) prevSel.value = '';
      if (segSel) segSel.value = '';
      if (cobInput) cobInput.value = '';

      show('finanzas-form-bloque');
      hide('finanzas-status-bloque');
    }
  }

  const guardarFinanzasModulo = function (): void {
    const prev = (document.getElementById('finanzas-prevision-sel') as HTMLSelectElement).value;
    const seg = (document.getElementById('finanzas-seguro-sel') as HTMLSelectElement).value;
    const cob = (document.getElementById('finanzas-cobertura-input') as HTMLInputElement).value.trim();
    const rutPaciente = pacienteActualData?.rut;

    if (!prev || !seg || !cob) {
      alert('Por favor, seleccione la Previsión, el Seguro y especifique la Cobertura.');
      return;
    }

    const paqueteFinanzas = { prevision: prev, seguro: seg, cobertura: cob };
    localStorage.setItem('finanzas_paciente_' + rutPaciente, JSON.stringify(paqueteFinanzas));
    alert('¡Expediente Financiero guardado con éxito para este paciente!');
    actualizarVistaFinanzasModulo(rutPaciente!);
  };
  (window as any).guardarFinanzasModulo = guardarFinanzasModulo;

  const editarFinanzasModulo = function (): void {
    const rutPaciente = pacienteActualData?.rut;
    const finanzasGuardadas = localStorage.getItem('finanzas_paciente_' + rutPaciente);

    if (finanzasGuardadas) {
      const datos = JSON.parse(finanzasGuardadas);
      (document.getElementById('finanzas-prevision-sel') as HTMLSelectElement).value = datos.prevision;
      (document.getElementById('finanzas-seguro-sel') as HTMLSelectElement).value = datos.seguro;
      (document.getElementById('finanzas-cobertura-input') as HTMLInputElement).value = datos.cobertura;
    }

    show('finanzas-form-bloque');
    hide('finanzas-status-bloque');
  };
  (window as any).editarFinanzasModulo = editarFinanzasModulo;

  function setText(id: string, text: string): void {
    const el = document.getElementById(id);
    if (el) el.innerText = text;
  }

  function show(id: string): void {
    const el = document.getElementById(id);
    if (el) el.style.display = 'flex';
  }

  function hide(id: string): void {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
}
