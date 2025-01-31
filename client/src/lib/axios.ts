/**
 * Axios instance configured for the SaaS platform API
 * 
 * This module exports a configured Axios instance that:
 * - Uses the API URL from environment variables as the base URL
 * - Automatically adds JWT authentication tokens from the NextAuth session
 * - Handles request/response interceptors for authentication
 * 
 * The instance automatically adds the Bearer token from the NextAuth session
 * to all outgoing requests via an interceptor. This ensures authenticated 
 * requests to protected API endpoints.
 */

import axios from 'axios';
import { getSession } from 'next-auth/react';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true,
});

// Cache the CSRF token
let csrfToken: string | null = null;

// Function to fetch CSRF token
export const fetchCSRFToken = async () => {
  if (csrfToken) return csrfToken;
  
  try {
    const response = await api.get('/csrf-token');
    csrfToken = response.data.csrfToken;
    return csrfToken;
  } catch (error) {
    console.error('Error fetching CSRF token:', error);
    return null;
  }
};

// Check if route is exempt from CSRF
const isCSRFExemptRoute = (url: string) => {
  const exemptRoutes = [
    '/auth/google',
    '/auth/google/callback',
    '/auth/login',
    '/auth/register',
    '/auth/callback',
    '/auth/refresh',
    '/auth/oauth'
  ];
  return exemptRoutes.some(route => url.includes(route));
};

// Add request interceptor to add auth token and CSRF token
api.interceptors.request.use(async (config) => {
  console.log(`Request to ${config.url} with method ${config.method}`);
  
  const session = await getSession();
  
  // Add JWT token if available
  if (session?.accessToken) {
    config.headers.Authorization = `Bearer ${session.accessToken}`;
    console.log('Added JWT token to request');
  }
  
  // Only add CSRF token for state-changing methods and non-exempt routes
  if (
    ['POST', 'PUT', 'DELETE', 'PATCH'].includes(config.method?.toUpperCase() || '') &&
    !isCSRFExemptRoute(config.url || '')
  ) {
    try {
      console.log(`Fetching CSRF token for ${config.url}`);
      const token = await fetchCSRFToken();
      if (token) {
        config.headers['X-CSRF-Token'] = token;
        console.log('Added CSRF token to request');
      } else {
        console.warn('No CSRF token available');
      }
    } catch (error) {
      console.error('Error setting CSRF token:', error);
    }
  } else {
    console.log(`Skipping CSRF token for ${config.url} (exempt route or non-state-changing method)`);
  }
  
  console.log('Final request headers:', config.headers);
  return config;
}, (error) => {
  console.error('Request interceptor error:', error);
  return Promise.reject(error);
});

// Add response interceptor to log errors
api.interceptors.response.use(
  (response) => {
    console.log(`Response from ${response.config.url}:`, response.status);
    return response;
  },
  (error) => {
    console.error('API Error:', {
      url: error.config?.url,
      method: error.config?.method,
      status: error.response?.status,
      data: error.response?.data,
      headers: error.config?.headers
    });
    return Promise.reject(error);
  }
);

export default api;