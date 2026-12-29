import { USE_MOCK_API } from './config';
import { httpApi } from './httpApi';
import { mockApi } from './mockApi';
import type { FraudShieldApi } from './types';

/**
 * Single entry point used by the UI. Pages never import mock data directly;
 * they go through this service so the FastAPI backend can be plugged in by
 * flipping VITE_USE_MOCK_API=false.
 */
export const api: FraudShieldApi = USE_MOCK_API ? mockApi : httpApi;

export { USE_MOCK_API, API_BASE_URL } from './config';
export { ENDPOINTS } from './endpoints';
export { ApiError, getErrorMessage } from './apiClient';
export type { FraudShieldApi } from './types';
