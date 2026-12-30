const API_ROOT = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '')

export async function api(path, { method = 'GET', body, token, ...options } = {}) {
  const send = (accessToken) => fetch(`${API_ROOT}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...options.headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  let response
  try {
    response = await send(localStorage.getItem('gather-token') || token)
  } catch {
    throw new Error(`Could not reach Gather’s backend. Start Django and try again (${API_ROOT}).`)
  }
  if (response.status === 401 && localStorage.getItem('gather-refresh')) {
    let renewed
    try {
      renewed = await fetch(`${API_ROOT}/auth/refresh/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: localStorage.getItem('gather-refresh') }) })
    } catch {
      throw new Error(`Could not reach Gather’s backend. Start Django and try again (${API_ROOT}).`)
    }
    if (renewed.ok) {
      const credentials = await renewed.json()
      localStorage.setItem('gather-token', credentials.access)
      response = await send(credentials.access)
    }
  }
  if (response.status === 204) return null
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = payload.detail || Object.entries(payload).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(' ') : value}`).join('\n')
    const error = new Error(detail || `Request failed (${response.status})`)
    error.payload = payload
    error.status = response.status
    throw error
  }
  return payload
}

export async function downloadFile(path, fallbackName = 'download') {
  const request = (access) => fetch(`${API_ROOT}${path}`, { headers: access ? { Authorization: `Bearer ${access}` } : {} })
  let response = await request(localStorage.getItem('gather-token'))
  if (response.status === 401 && localStorage.getItem('gather-refresh')) {
    const renewed = await fetch(`${API_ROOT}/auth/refresh/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: localStorage.getItem('gather-refresh') }) })
    if (renewed.ok) {
      const credentials = await renewed.json()
      localStorage.setItem('gather-token', credentials.access)
      response = await request(credentials.access)
    }
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.detail || `Download failed (${response.status})`)
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/)?.[1] || fallbackName
  document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(objectUrl)
}

export const fallbackImageFor = (event) => {
  const category = (event.category || '').toLowerCase()
  const image = category.includes('music') ? 'music' : category.includes('food') ? 'food' : category.includes('art') ? 'art' : category.includes('outdoor') ? 'outdoors' : category.includes('community') ? 'community' : 'general'
  return `/images/${image}.svg`
}
export const imageFor = (event) => event?.image_url || fallbackImageFor(event || {})
