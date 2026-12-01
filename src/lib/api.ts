import Swal from 'sweetalert2';

// Session token held exclusively in memory (never in localStorage/sessionStorage)
let memoryToken = '';

export function setAuthToken(token: string): void {
  memoryToken = token;
}

export function getAuthToken(): string {
  return memoryToken;
}

export function clearAuthToken(): void {
  memoryToken = '';
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Permintaan gagal (HTTP ${response.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const swalAlert = {
  success(title: string, text?: string) {
    return Swal.fire({
      icon: 'success',
      title,
      text,
      confirmButtonColor: '#1D4ED8',
      confirmButtonText: 'OK',
      timer: 2600,
      timerProgressBar: true,
    });
  },
  error(title: string, text?: string) {
    return Swal.fire({
      icon: 'error',
      title,
      text,
      confirmButtonColor: '#1D4ED8',
      confirmButtonText: 'Tutup',
    });
  },
  warning(title: string, text?: string) {
    return Swal.fire({
      icon: 'warning',
      title,
      text,
      confirmButtonColor: '#1D4ED8',
      confirmButtonText: 'Mengerti',
    });
  },
  async confirm(title: string, text: string, confirmText = 'Ya, Lanjutkan') {
    const res = await Swal.fire({
      icon: 'question',
      title,
      text,
      showCancelButton: true,
      confirmButtonColor: '#1D4ED8',
      cancelButtonColor: '#64748B',
      confirmButtonText: confirmText,
      cancelButtonText: 'Batal',
      reverseButtons: true,
    });
    return res.isConfirmed;
  },
};
