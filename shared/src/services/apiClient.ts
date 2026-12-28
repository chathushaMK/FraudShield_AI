import axios, { AxiosError, type AxiosInstance } from 'axios';
import { API_BASE_URL, AUTH_TOKEN_KEY } from './config';

export class ApiError extends Error {
  status?: number;
  details?: unknown;

  constructor(message: string, status?: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const toCamel = (key: string): string => key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const toSnake = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Deeply convert object keys – FastAPI/Pydantic conventionally uses snake_case. */
function transformKeys(value: unknown, transform: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => transformKeys(v, transform));
  if (value && typeof value === 'object' && !(value instanceof Blob) && !(value instanceof FormData)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, Json>).map(([k, v]) => [transform(k), transformKeys(v, transform)]),
    );
  }
  return value;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  if (config.data) config.data = transformKeys(config.data, toSnake);
  if (config.params) config.params = transformKeys(config.params, toSnake);
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    response.data = transformKeys(response.data, toCamel);
    return response;
  },
  (error: AxiosError<{ detail?: unknown; message?: string }>) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    const message =
      (typeof detail === 'string' ? detail : undefined) ??
      error.response?.data?.message ??
      (error.code === 'ECONNABORTED' ? 'The request timed out.' : undefined) ??
      (status ? `Request failed with status ${status}` : 'Unable to reach the FraudShield API.');
    return Promise.reject(new ApiError(message, status, error.response?.data));
  },
);

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred.';
};
