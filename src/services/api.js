import axios from 'axios';

const TOKEN_KEY = 'tillbook_token';
export const AUTH_EVENT = 'tillbook-auth-changed';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

const api = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL || '/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.response?.data?.code === 'UNAUTHORIZED') {
      setToken(null);
      window.dispatchEvent(new Event(AUTH_EVENT));
    }
    const message = error.response?.data?.error || error.message || 'Request failed';
    return Promise.reject(new Error(message));
  }
);

const data = (request) => request.then((response) => response.data);

export const getAuthStatus = () => data(api.get('/auth/status'));
export const setupOwner = (body) => data(api.post('/auth/setup', body));
export const login = (userId, password) => data(api.post('/auth/login', { userId, password }));
export const logout = () => data(api.post('/auth/logout'));
export const changePassword = (currentPassword, password) => data(api.post('/auth/password', { currentPassword, password }));

export const getUsers = () => data(api.get('/users'));
export const createUser = (body) => data(api.post('/users', body));
export const resetUserPassword = (id, password) => data(api.post(`/users/${id}/password`, { password }));
export const deleteUser = (id) => data(api.delete(`/users/${id}`));

export const getSettings = () => data(api.get('/settings'));
export const updateSettings = (body) => data(api.put('/settings', body));
export const getDashboard = () => data(api.get('/dashboard'));

export const getCategories = () => data(api.get('/categories'));
export const createCategory = (body) => data(api.post('/categories', body));
export const updateCategory = (id, body) => data(api.put(`/categories/${id}`, body));
export const deleteCategory = (id) => data(api.delete(`/categories/${id}`));

export const getProducts = () => data(api.get('/products'));
export const createProduct = (body) => data(api.post('/products', body));
export const updateProduct = (id, body) => data(api.put(`/products/${id}`, body));
export const deleteProduct = (id) => data(api.delete(`/products/${id}`));
export const moveStock = (id, body) => data(api.post(`/products/${id}/stock`, body));
export const getProductMovements = (id) => data(api.get(`/products/${id}/movements`));

export const getCompanies = () => data(api.get('/companies'));
export const createCompany = (body) => data(api.post('/companies', body));
export const updateCompany = (id, body) => data(api.put(`/companies/${id}`, body));
export const deleteCompany = (id) => data(api.delete(`/companies/${id}`));

export const getOrders = (params) => data(api.get('/orders', { params }));
export const getOrder = (id) => data(api.get(`/orders/${id}`));
export const createOrder = (body) => data(api.post('/orders', body));
export const updateOrder = (id, body) => data(api.put(`/orders/${id}`, body));
export const updateOrderStatus = (id, status) => data(api.patch(`/orders/${id}/status`, { status }));

export async function downloadBackup() {
  const response = await api.get('/backup', { responseType: 'blob' });
  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tillbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.URL.revokeObjectURL(url);
}

export default api;
