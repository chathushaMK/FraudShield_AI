export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/** Mock services are used unless VITE_USE_MOCK_API is explicitly "false". */
export const USE_MOCK_API: boolean = (import.meta.env.VITE_USE_MOCK_API ?? 'true').toLowerCase() !== 'false';

export const AUTH_TOKEN_KEY = 'fraudshield.token';
