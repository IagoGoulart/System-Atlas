
const API_URL = import.meta.env.PROD
  ? ''
  : (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

// Cliente HTTP único. A sessão vai em cookie httpOnly.
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;

  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: 'include',
      headers: body
        ? { 'Content-Type': 'application/json' }
        : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Tente de novo.', 0);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('atlas:unauthorized'));
    }

    throw new ApiError(
      data?.message || 'Erro inesperado. Tente de novo.',
      res.status,
      data?.code
    );
  }

  return data;
}

export const authService = {
  login: (nick, password) =>
    api('/auth/login', {
      method: 'POST',
      body: { nick, password },
    }),

  register: body =>
    api('/auth/register', {
      method: 'POST',
      body,
    }),

  verify: (nick, purpose) =>
    api('/auth/verify-habbo', {
      method: 'POST',
      body: { nick, purpose },
    }),

  forgot: nick =>
    api('/auth/forgot', {
      method: 'POST',
      body: { nick },
    }),

  reset: body =>
    api('/auth/reset', {
      method: 'POST',
      body,
    }),

  me: () => api('/auth/me'),

  logout: () =>
    api('/auth/logout', {
      method: 'POST',
    }),
};

// Envia uma imagem para o servidor e devolve o endereço salvo.
export async function uploadImage(file) {
  const fd = new FormData();
  fd.append('file', file);

  let res;

  try {
    res = await fetch(`${API_URL}/api/uploads`, {
      method: 'POST',
      credentials: 'include',
      body: fd,
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Tente de novo.', 0);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new ApiError(
      data?.message || 'Não foi possível enviar a imagem.',
      res.status
    );
  }

  return data.url;
}
