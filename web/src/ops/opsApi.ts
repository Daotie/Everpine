const OPS_TOKEN_KEY = 'everpine.ops.session.v1'

export function getOpsToken(): string {
  try {
    return sessionStorage.getItem(OPS_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setOpsToken(token: string) {
  try {
    if (token) sessionStorage.setItem(OPS_TOKEN_KEY, token)
    else sessionStorage.removeItem(OPS_TOKEN_KEY)
  } catch { /* ignore */ }
}

export class OpsError extends Error {
  status: number
  totpRequired?: boolean
  constructor(status: number, message: string, totpRequired?: boolean) {
    super(message)
    this.status = status
    this.totpRequired = totpRequired
  }
}

export async function opsRequest<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = getOpsToken()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token

  const res = await fetch('/api/ops/' + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    if (res.status === 401 && !path.startsWith('auth/login')) {
      setOpsToken('')
    }
    throw new OpsError(res.status, data.message || `请求失败 (${res.status})`, Boolean(data.totpRequired))
  }
  return res.json()
}
