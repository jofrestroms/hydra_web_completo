import { getFamiliares, getPacientes, updateFamiliar, updatePaciente } from '../../Services/api';
import {
  desencriptarSeguro,
  encriptarDato,
  normalizarRut,
  obtenerFamiliarLegible,
  obtenerPacienteLegible,
} from '../../Services/crypto';

interface CuentaEncontrada {
  tipo: 'paciente' | 'familiar';
  cifrado: any;
  telefono: string;
}

let cuenta: CuentaEncontrada | null = null;

export function initOlvidarContrasena(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const rutInput = document.getElementById('recuperar-rut') as HTMLInputElement | null;
    rutInput?.addEventListener('input', () => {
      rutInput.value = formatearRut(rutInput.value);
    });

    document.getElementById('btn-buscar')?.addEventListener('click', () => void buscarCuenta());
    document.getElementById('btn-verificar')?.addEventListener('click', () => void verificarTelefono());
    document.getElementById('btn-guardar')?.addEventListener('click', () => void cambiarPassword());
  });

  function formatearRut(valor: string): string {
    const limpio = valor.replace(/[^0-9kK]/g, '').toUpperCase();
    if (limpio.length < 2) return limpio;
    const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${cuerpo}-${limpio.slice(-1)}`;
  }

  function mostrarPaso(paso: 1 | 2 | 3): void {
    for (const n of [1, 2, 3] as const) {
      const seccion = document.getElementById(`paso-${n}`);
      if (seccion) seccion.hidden = n !== paso;
    }
    const subtitulo = document.getElementById('recuperar-subtitulo');
    if (subtitulo) {
      subtitulo.textContent =
        paso === 1
          ? 'Ingresa tu RUT para buscar tu cuenta'
          : paso === 2
            ? 'Verifica que eres el dueño de la cuenta'
            : 'Crea una nueva contraseña';
    }
    ocultarMensajes();
  }

  function mostrarError(mensaje: string): void {
    const alerta = document.getElementById('recuperar-alerta');
    if (alerta) {
      alerta.textContent = mensaje;
      alerta.hidden = false;
    }
  }

  function mostrarExito(mensaje: string): void {
    const exito = document.getElementById('recuperar-exito');
    if (exito) {
      exito.textContent = mensaje;
      exito.hidden = false;
    }
  }

  function ocultarMensajes(): void {
    const alerta = document.getElementById('recuperar-alerta');
    const exito = document.getElementById('recuperar-exito');
    if (alerta) alerta.hidden = true;
    if (exito) exito.hidden = true;
  }

  async function buscarCuenta(): Promise<void> {
    ocultarMensajes();
    const rut = (document.getElementById('recuperar-rut') as HTMLInputElement | null)?.value.trim() ?? '';
    if (!rut) {
      mostrarError('Ingresa tu RUT.');
      return;
    }

    const boton = document.getElementById('btn-buscar') as HTMLButtonElement | null;
    if (boton) boton.disabled = true;
    const objetivo = normalizarRut(rut);

    try {
      const pacientes = await getPacientes();
      for (const paciente of pacientes) {
        const run = (await desencriptarSeguro(paciente.runP)) ?? paciente.runP ?? '';
        if (normalizarRut(run) !== objetivo) continue;
        const legible = await obtenerPacienteLegible(paciente);
        cuenta = { tipo: 'paciente', cifrado: paciente, telefono: legible.telefono };
        mostrarPaso(2);
        return;
      }

      const familiares = await getFamiliares();
      for (const familiar of familiares) {
        const run = (await desencriptarSeguro(familiar.run)) ?? familiar.run ?? '';
        if (normalizarRut(run) !== objetivo) continue;
        const legible = await obtenerFamiliarLegible(familiar);
        cuenta = { tipo: 'familiar', cifrado: familiar, telefono: legible.telefono };
        mostrarPaso(2);
        return;
      }

      mostrarError('RUT no registrado.');
    } catch (error) {
      console.error(error);
      mostrarError('Error de conexión. Intenta de nuevo.');
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  async function verificarTelefono(): Promise<void> {
    ocultarMensajes();
    if (!cuenta) {
      mostrarPaso(1);
      return;
    }
    const telefono = (document.getElementById('recuperar-telefono') as HTMLInputElement | null)?.value ?? '';
    if (!telefono) {
      mostrarError('Ingresa tu teléfono registrado.');
      return;
    }

    if (!normalizarTelefono(cuenta.telefono) || normalizarTelefono(cuenta.telefono) !== normalizarTelefono(telefono)) {
      mostrarError('El teléfono no coincide con el registrado.');
      return;
    }
    mostrarPaso(3);
  }

  async function cambiarPassword(): Promise<void> {
    ocultarMensajes();
    if (!cuenta) {
      mostrarPaso(1);
      return;
    }

    const pass1 = (document.getElementById('recuperar-password') as HTMLInputElement | null)?.value ?? '';
    const pass2 = (document.getElementById('recuperar-password2') as HTMLInputElement | null)?.value ?? '';
    if (!pass1 || !pass2) {
      mostrarError('Completa ambos campos de contraseña.');
      return;
    }
    if (pass1.length < 6) {
      mostrarError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (pass1 !== pass2) {
      mostrarError('Las contraseñas no coinciden.');
      return;
    }

    const boton = document.getElementById('btn-guardar') as HTMLButtonElement | null;
    if (boton) boton.disabled = true;

    try {
      const passwordEncriptada = await encriptarDato(pass1);
      const actualizado = { ...cuenta.cifrado, password: passwordEncriptada };

      if (cuenta.tipo === 'paciente') {
        await updatePaciente(cuenta.cifrado.runP, actualizado);
      } else {
        await updateFamiliar(cuenta.cifrado.run, actualizado);
      }

      mostrarExito('Contraseña actualizada correctamente. Redirigiendo al login...');
      cuenta = null;
      setTimeout(() => {
        window.location.href = '/login/';
      }, 1800);
    } catch (error) {
      console.error(error);
      mostrarError('No se pudo actualizar la contraseña. Intenta de nuevo.');
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  function normalizarTelefono(telefono: string): string {
    let limpio = (telefono || '').replace(/\D/g, '');
    if (limpio.startsWith('56')) limpio = limpio.slice(2);
    return limpio;
  }
}
