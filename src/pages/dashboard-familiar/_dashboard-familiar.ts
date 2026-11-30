import Chart from 'chart.js/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { REALTIME_URL, SUPABASE_KEY, SUPABASE_URL } from '../../Services/config';
import { getGeoActual, getGeoHistorial } from '../../Services/api';
import { hashRun, type PacienteLegible } from '../../Services/crypto';
import { requireFamiliar, type FamiliarSesion } from '../../Services/auth';

const MAPA_INICIAL: [number, number] = [-33.4489, -70.6693];

let grafico: Chart | null = null;
let supabase: SupabaseClient | null = null;
let canalBpm: any = null;
let intervaloBpm: ReturnType<typeof setInterval> | null = null;
let intervaloTimestamps: ReturnType<typeof setInterval> | null = null;
let sseGeo: EventSource | null = null;

let leaflet: any = null;
let mapa: any = null;
let marcador: any = null;
let polilinea: any = null;
let puntos: [number, number][] = [];
let ultimoPunto: [number, number] | null = null;
let hashGeo = '';

let bpmData: number[] = [];
let bpmLabels: string[] = [];
let totalLecturas = 0;
let promedio = 0;
let maximo = 0;
let minimo = 9999;

function setTexto(id: string, valor: unknown): void {
  const el = document.getElementById(id);
  if (el) el.textContent = String(valor ?? '');
}

function mostrarAlerta(mensaje: string): void {
  const alerta = document.getElementById('dash-alerta');
  if (!alerta) return;
  alerta.textContent = mensaje;
  alerta.hidden = false;
}

function ocultarAlerta(): void {
  const alerta = document.getElementById('dash-alerta');
  if (alerta) alerta.hidden = true;
}

export function initDashboardFamiliar(): void {
  document.addEventListener('DOMContentLoaded', () => {
    const sesion = requireFamiliar();
    if (!sesion) return;
    if (!sesion.runPaciente) {
      window.location.href = '/seleccionar-paciente/';
      return;
    }

    const paciente = sesion.pacienteDisplay ?? sesion.pacientes.find((p) => p.runPEncriptado === sesion.runPaciente);
    const nombrePaciente = sesion.pacienteNombre || (paciente ? `${paciente.nombre} ${paciente.apellidoPaterno}`.trim() : 'Paciente');

    setTexto('portal-nombre', nombrePaciente);
    setTexto('portal-subtitulo', `Familiar: ${sesion.display.nombre || ''} ${sesion.display.apellidoPaterno || ''}`.trim());
    setTexto('portal-role', 'Familiar');
    setTexto('dash-paciente', nombrePaciente);
    setTexto('dash-run', paciente?.runP ?? '—');
    setTexto('dash-familiar', `${sesion.display.nombre} ${sesion.display.apellidoPaterno}`.trim());

    iniciarGrafico();
    void iniciarMapa();
    void cargarBpm(sesion);
    void cargarGeo(sesion);
    void iniciarSseGeo(paciente);

    intervaloBpm = setInterval(() => void refrescarBpmActual(sesion), 15000);
    intervaloTimestamps = setInterval(actualizarTiempo, 1000);

    window.addEventListener('beforeunload', limpiar);
  });

  function iniciarGrafico(): void {
    const canvas = document.getElementById('grafico-bpm') as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    grafico = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'BPM',
            data: [],
            borderColor: '#e74c3c',
            backgroundColor: 'rgba(231, 76, 60, 0.10)',
            borderWidth: 2,
            tension: 0.3,
            fill: true,
            pointRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        plugins: { legend: { display: false } },
        scales: { y: { min: 40, max: 180 } },
      },
    });
  }

  async function cargarBpm(sesion: FamiliarSesion): Promise<void> {
    try {
      supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });

      const [historial, actual] = await Promise.all([
        supabase
          .from('historial_bpm')
          .select('run_p,valor_bpm,spo2,fecha')
          .eq('run_p', sesion.runPaciente)
          .order('fecha', { ascending: false })
          .limit(50),
        supabase
          .from('bpm')
          .select('paciente_run_p,valor_bpm,spo2,fecha')
          .eq('paciente_run_p', sesion.runPaciente)
          .maybeSingle(),
      ]);

      if (historial.error) throw historial.error;

      const filas = (historial.data ?? []) as any[];
      filas.reverse().forEach((fila) => agregarLectura(Number(fila.valor_bpm), fila.spo2 != null ? Number(fila.spo2) : null, fila.fecha, false));

      if (!actual.error && actual.data) {
        const fila = actual.data as any;
        agregarLectura(Number(fila.valor_bpm), fila.spo2 != null ? Number(fila.spo2) : null, fila.fecha, false);
      }

      if (filas.length || actual.data) ocultarAlerta();

      canalBpm = supabase
        .channel(`bpm-${sesion.runPaciente}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bpm', filter: `paciente_run_p=eq.${sesion.runPaciente}` },
          (payload: any) => {
            const fila = payload?.new;
            if (!fila) return;
            if (fila.valor_bpm != null) agregarLectura(Number(fila.valor_bpm), fila.spo2 != null ? Number(fila.spo2) : null, fila.fecha, true);
          }
        )
        .subscribe();
    } catch (error) {
      console.error('No se pudo cargar el BPM', error);
      mostrarAlerta('No se pudo conectar con los datos de ritmo cardíaco. Se reintentará automáticamente.');
      if (!intervaloBpm) intervaloBpm = setInterval(() => void refrescarBpmActual(sesion), 15000);
    }
  }

  async function refrescarBpmActual(sesion: FamiliarSesion): Promise<void> {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('bpm')
        .select('paciente_run_p,valor_bpm,spo2,fecha')
        .eq('paciente_run_p', sesion.runPaciente)
        .maybeSingle();
      if (error || !data) return;
      const fila = data as any;
      agregarLectura(Number(fila.valor_bpm), fila.spo2 != null ? Number(fila.spo2) : null, fila.fecha, false);
    } catch {
      /* silencioso */
    }
  }

  function agregarLectura(bpm: number, spo2: number | null, fecha?: string, actualizarHora = true): void {
    if (!Number.isFinite(bpm) || bpm <= 0) return;

    setTexto('bpm-actual', bpm);
    if (spo2 != null && Number.isFinite(spo2)) setTexto('spo2-actual', `${spo2}%`);
    setTexto('bpm-actualizado', `Última lectura: ${new Date().toLocaleTimeString('es-CL')}`);

    totalLecturas++;
    if (bpm > maximo) maximo = bpm;
    if (bpm < minimo) minimo = bpm;
    promedio = Math.round((promedio * (totalLecturas - 1) + bpm) / totalLecturas);

    setTexto('bpm-promedio', promedio);
    setTexto('bpm-rango', `${minimo} – ${maximo}`);
    setTexto('bpm-lecturas', `${totalLecturas} ${totalLecturas === 1 ? 'lectura' : 'lecturas'}`);

    bpmData.push(bpm);
    bpmLabels.push(fecha ? new Date(fecha).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }));
    if (bpmData.length > 30) {
      bpmData.shift();
      bpmLabels.shift();
    }

    if (grafico) {
      grafico.data.labels = bpmLabels;
      grafico.data.datasets[0].data = bpmData;
      grafico.update();
    }

    if (actualizarHora) ocultarAlerta();
  }

  async function iniciarMapa(): Promise<void> {
    const contenedor = document.getElementById('mapa-paciente');
    if (!contenedor) return;

    leaflet = await import('leaflet');
    mapa = leaflet.map(contenedor).setView(MAPA_INICIAL, 14);
    leaflet
      .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      })
      .addTo(mapa);

    const icono = leaflet.icon({
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
    });

    const inicial = puntos.length ? puntos[puntos.length - 1] : MAPA_INICIAL;
    marcador = leaflet.marker(inicial, { icon: icono }).addTo(mapa);
    if (puntos.length) dibujarRuta();

    setTimeout(() => mapa?.invalidateSize(), 300);
  }

  async function cargarGeo(sesion: FamiliarSesion): Promise<void> {
    const runPaciente = sesion.runPaciente;
    if (!runPaciente) return;

    try {
      const actual = await getGeoActual(runPaciente);
      const lat = Number(actual?.latitud);
      const lng = Number(actual?.longitud);
      if (Number.isFinite(lat) && Number.isFinite(lng)) agregarPunto(lat, lng);
    } catch {
      /* sin ubicación actual */
    }

    try {
      const historial = await getGeoHistorial(runPaciente, 200);
      const filas = Array.isArray(historial) ? historial.slice().reverse() : [];
      filas.forEach((fila) => {
        const lat = Number(fila?.latitud);
        const lng = Number(fila?.longitud);
        if (Number.isFinite(lat) && Number.isFinite(lng)) agregarPunto(lat, lng, false);
      });
      if (filas.length) {
        setTexto('geo-estado', 'Conectado');
        const ultima = filas[filas.length - 1];
        setTexto('geo-info', `Última ubicación: ${ultima?.fecha ?? ''} ${ultima?.hora ?? ''}`.trim());
        ocultarAlerta();
      }
    } catch {
      setTexto('geo-estado', 'Sin datos');
    }
  }

  function agregarPunto(lat: number, lng: number, redibujar = true): void {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
    if (ultimoPunto && Math.abs(ultimoPunto[0] - lat) < 1e-7 && Math.abs(ultimoPunto[1] - lng) < 1e-7) return;

    ultimoPunto = [lat, lng];
    puntos.push([lat, lng]);
    if (puntos.length > 500) puntos = puntos.slice(-500);

    if (mapa && marcador) {
      marcador.setLatLng([lat, lng]);
      if (redibujar) mapa.panTo([lat, lng]);
      dibujarRuta();
    }
    setTexto('geo-estado', 'Conectado');
    setTexto('geo-info', `Última ubicación: ${new Date().toLocaleString('es-CL')}`);
  }

  function dibujarRuta(): void {
    if (!mapa || !leaflet) return;
    if (polilinea) {
      polilinea.setLatLngs(puntos);
      return;
    }
    if (puntos.length > 1) {
      polilinea = leaflet.polyline(puntos, { color: '#6c5ce7', weight: 3, opacity: 0.7 }).addTo(mapa);
    }
  }

  async function iniciarSseGeo(paciente?: PacienteLegible): Promise<void> {
    if (!paciente?.runP) return;
    hashGeo = await hashRun(paciente.runP);

    try {
      sseGeo = new EventSource(`${REALTIME_URL}/api/realtime/stream`);
      sseGeo.addEventListener('geolocalizacion', (event) => {
        try {
          const payload = JSON.parse((event as MessageEvent).data);
          const fila = payload?.new ?? payload;
          if (!fila) return;
          const runEvento = fila.paciente_run_p ?? fila.pacienteRunP;
          if (!hashGeo || !runEvento || runEvento !== hashGeo) return;
          const lat = Number(fila.latitud);
          const lng = Number(fila.longitud);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            agregarPunto(lat, lng);
            ocultarAlerta();
          }
        } catch {
          /* evento inválido */
        }
      });
    } catch {
      /* sin SSE, queda el polling */
    }
  }

  function actualizarTiempo(): void {
    const el = document.getElementById('bpm-actualizado');
    if (!el) return;
    if (totalLecturas === 0) {
      el.textContent = 'Sin datos recientes';
    }
  }

  function limpiar(): void {
    if (intervaloBpm) clearInterval(intervaloBpm);
    if (intervaloTimestamps) clearInterval(intervaloTimestamps);
    if (sseGeo) sseGeo.close();
    if (canalBpm && supabase) void supabase.removeChannel(canalBpm);
    if (grafico) grafico.destroy();
  }
}
