import { useEffect, useState } from 'react'
import { fallbackImageFor, imageFor } from './api'

export default function EventImage({ event, alt = '', className = '', loading = 'lazy', ...props }) {
  const fallback = fallbackImageFor(event || {})
  const [source, setSource] = useState(() => imageFor(event || {}))
  useEffect(() => setSource(imageFor(event || {})), [event?.image_url, event?.category])
  return <img
    {...props}
    className={className}
    src={source}
    alt={alt}
    loading={loading}
    decoding="async"
    onError={() => { if (source !== fallback) setSource(fallback) }}
  />
}
