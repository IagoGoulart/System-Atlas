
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
      headers: body && !(body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {},
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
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

export async function downloadFile(path, filename) {
  let res;

  try {
    res = await fetch(`${API_URL}/api${path}`, { credentials: 'include' });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Tente de novo.', 0);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 401) {
      window.dispatchEvent(new Event('atlas:unauthorized'));
    }
    throw new ApiError(data?.message || 'Não foi possível baixar o arquivo.', res.status, data?.code);
  }

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Envia uma imagem para o servidor e devolve o endereço salvo.
export async function uploadImage(file) {
  window.dispatchEvent(new Event('atlas:upload-start'));
  try { return await sendImage(file); } finally { window.dispatchEvent(new Event('atlas:upload-end')); }
}

async function sendImage(file) {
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
