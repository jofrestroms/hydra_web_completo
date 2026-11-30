const env = import.meta.env as Record<string, string | undefined>;

export const API_URL = env.PUBLIC_API_URL ?? 'https://hydra-crud.onrender.com/api';
export const SECURITY_URL = env.PUBLIC_SECURITY_URL ?? 'https://hydra-arm-security.onrender.com/api';
export const AUTH_URL = env.PUBLIC_AUTH_URL ?? `${SECURITY_URL}/auth`;
export const GEO_URL = env.PUBLIC_GEO_URL ?? 'https://geolocalizaci-n-1.onrender.com/api';
export const REALTIME_URL = env.PUBLIC_REALTIME_URL ?? 'https://hydra-realtime.onrender.com';
export const WEB_BASE_URL = env.PUBLIC_WEB_URL ?? 'https://hydra-web-completo.onrender.com';
export const SUPABASE_URL = env.PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = env.PUBLIC_SUPABASE_KEY ?? '';
