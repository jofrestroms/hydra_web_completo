import {
  loginStaff,
  loginPaciente,
  loginFamiliar,
  loginFarmacia,
  rutaInicial,
  rutaPostLogin,
  safeNextPath,
  getSesionPortal,
  getFarmaciaSesion,
  getAccessToken,
  logout,
} from '../../Services/auth';
import { formatearRut } from '../../Services/crypto';

type Tab = 'staff' | 'paciente' | 'familiar' | 'farmacia';

export function initLogin(): void {
  let tabActiva: Tab = 'staff';

  document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const next = safeNextPath(params.get('next'));

    if (params.get('cerrar') === '1' || params.get('logout') === '1') {
      logout();
      return;
    }

    if (getSesionPortal() || getFarmaciaSesion() || rutaInicial() !== '/login/') {
      window.location.href = next ?? rutaInicial();
      return;
    }
    const tabParam = params.get('tab');
    if (tabParam === 'farmacia' || tabParam === 'paciente' || tabParam === 'familiar') {
      tabActiva = tabParam;
    }

    aplicarTab(tabActiva);

    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as Tab | undefined;
        if (!tab) return;
        tabActiva = tab;
        aplicarTab(tab);
      });
    });

    const runInput = document.getElementById('login-run') as HTMLInputElement | null;
    runInput?.addEventListener('input', () => {
      runInput.value = formatearRut(runInput.value);
    });

    const form = document.getElementById('login-form') as HTMLFormElement | null;
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      void iniciarSesion();
    });
  });

  function aplicarTab(tab: Tab): void {
    tabActiva = tab;
    document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    const grupoCorreo = document.getElementById('grupo-correo');
    const grupoRun = document.getElementById('grupo-run');
    const subtitulo = document.getElementById('login-subtitulo');
    const linkRecuperar = document.getElementById('link-recuperar');
    const passInput = document.getElementById('login-password') as HTMLInputElement | null;

    if (grupoCorreo) grupoCorreo.hidden = tab === 'paciente' || tab === 'familiar';
    if (grupoRun) grupoRun.hidden = tab === 'staff' || tab === 'farmacia';
    if (linkRecuperar) linkRecuperar.hidden = tab === 'staff' || tab === 'farmacia';

    if (subtitulo) {
      const textos: Record<Tab, string> = {
        staff: 'Ingresa con tu correo institucional',
        paciente: 'Ingresa con tu RUN y contraseña',
        familiar: 'Ingresa con tu RUN y contraseña',
        farmacia: 'Acceso exclusivo para empleados de farmacia',
      };
      subtitulo.textContent = textos[tab];
    }

    if (passInput) {
      passInput.placeholder = tab === 'staff' || tab === 'farmacia' ? 'Contraseña' : 'Contraseña';
    }
    ocultarError();
  }

  function mostrarError(mensaje: string): void {
    const error = document.getElementById('login-error');
    if (error) {
      error.textContent = mensaje;
      error.hidden = false;
    }
  }

  function ocultarError(): void {
    const error = document.getElementById('login-error');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  }

  async function iniciarSesion(): Promise<void> {
    const btn = document.getElementById('btn-login') as HTMLButtonElement | null;
    const correo = (document.getElementById('login-correo') as HTMLInputElement | null)?.value.trim() ?? '';
    const run = (document.getElementById('login-run') as HTMLInputElement | null)?.value.trim() ?? '';
    const password = (document.getElementById('login-password') as HTMLInputElement | null)?.value ?? '';

    ocultarError();

    if (tabActiva === 'staff' || tabActiva === 'farmacia') {
      if (!correo || !password) {
        mostrarError('Completa correo y contraseña.');
        return;
      }
    } else if (!run || !password) {
      mostrarError('Completa RUN y contraseña.');
      return;
    }

    const textoOriginal = btn?.innerHTML ?? '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = 'Verificando... <i class="fa-solid fa-spinner fa-spin"></i>';
    }

    try {
      const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
      if (tabActiva === 'staff') {
        await loginStaff(correo, password);
        if (!getAccessToken()) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          await loginStaff(correo, password);
        }
        window.location.href = rutaPostLogin(next);
        return;
      }
      if (tabActiva === 'paciente') {
        await loginPaciente(run, password);
        window.location.href = next ?? '/perfil/';
        return;
      }
      if (tabActiva === 'familiar') {
        await loginFamiliar(run, password);
        window.location.href = next ?? '/seleccionar-paciente/';
        return;
      }
      await loginFarmacia(correo, password);
      window.location.href = next ?? '/farmacia/';
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
      mostrarError(mensaje);
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = textoOriginal;
      }
    }
  }
}
