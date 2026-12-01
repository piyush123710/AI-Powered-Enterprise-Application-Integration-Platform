export interface ApiCallResult<T> {
  ok: boolean;
  status: number;
  latencyMs: number;
  data?: T;
  error?: string;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<ApiCallResult<T>> {
  const started = performance.now();
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const latencyMs = Math.round(performance.now() - started);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok) {
      const message =
        typeof json.message === 'string'
          ? json.message
          : typeof json.error === 'string'
            ? json.error
            : `HTTP ${res.status}`;
      return {
        ok: false,
        status: res.status,
        latencyMs,
        data: json as T,
        error: message,
      };
    }

    return {
      ok: true,
      status: res.status,
      latencyMs,
      data: json as T,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: false,
      status: 0,
      latencyMs,
      error: err instanceof Error ? err.message : 'Network request failed.',
    };
  }
}
