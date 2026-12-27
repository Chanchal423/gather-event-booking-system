const API_ROOT = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '')

export async function api(path, { method = 'GET', body, token, ...options } = {}) {
  const send = (accessToken) => fetch(`${API_ROOT}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...options.headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  let response = await send(localStorage.getItem('gather-token') || token)
  if (response.status === 401 && localStorage.getItem('gather-refresh')) {
    const renewed = await fetch(`${API_ROOT}/auth/refresh/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: localStorage.getItem('gather-refresh') }) })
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
    throw new Error(detail || `Request failed (${response.status})`)
  }
  return payload
}

export const imageFor = (event) => {
  const category = (event.category || '').toLowerCase()
  if (event.image_url && !event.image_url.includes('images.unsplash.com')) return event.image_url
  const image = category.includes('music') ? 'music' : category.includes('food') ? 'food' : category.includes('art') ? 'art' : category.includes('outdoor') ? 'outdoors' : category.includes('community') ? 'community' : 'general'
  return `/images/${image}.svg`
}
