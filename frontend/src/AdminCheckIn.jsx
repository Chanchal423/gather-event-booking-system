import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Camera, Check } from './icons.jsx'

export default function AdminCheckIn({ token, onCheckedIn }) {
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [scans, setScans] = useState([])
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const frameRef = useRef(null)
  const loadScans = () => api('/admin/scans/', { token }).then(setScans).catch(() => {})

  useEffect(() => { loadScans() }, [token])
  const stopCamera = () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    frameRef.current = null
    setScanning(false)
  }
  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])
  useEffect(() => {
    if (!scanning || !videoRef.current) return
    let active = true
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    const detect = async () => {
      if (!active) return
      if (videoRef.current?.readyState >= 2) {
        try {
          const codes = await detector.detect(videoRef.current)
          if (codes[0]?.rawValue) { setReference(codes[0].rawValue); stopCamera(); return }
        } catch { /* Wait for the camera to focus. */ }
      }
      frameRef.current = requestAnimationFrame(detect)
    }
    detect()
    return () => { active = false; if (frameRef.current) cancelAnimationFrame(frameRef.current) }
  }, [scanning])

  const startCamera = async () => {
    setError(''); setMessage('')
    if (!('BarcodeDetector' in window)) { setError('Camera QR scanning is not supported in this browser. Enter the ticket code below instead.'); return }
    if (!navigator.mediaDevices?.getUserMedia) { setError('Camera access is unavailable. Enter the ticket code below instead.'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
      streamRef.current = stream
      setScanning(true)
      requestAnimationFrame(() => { if (videoRef.current) videoRef.current.srcObject = stream })
    } catch { setError('Camera permission was denied or no camera was found. Enter the ticket code below instead.') }
  }

  const checkIn = async (value) => {
    setBusy(true); setError(''); setMessage('')
    try {
      const code = value.trim()
      const body = code.toUpperCase().startsWith('GTH-') ? { booking_reference: code.toUpperCase() } : { ticket_token: code }
      const booking = await api('/admin/check-in/', { method: 'POST', token, body })
      setReference(booking.booking_reference)
      setMessage(`${booking.booking_reference} checked in · ${booking.seats} ${booking.seats === 1 ? 'ticket' : 'tickets'} · ${booking.event.title}`)
      onCheckedIn?.()
      await loadScans()
    } catch (err) { setError(err.message); await loadScans() } finally { setBusy(false) }
  }

  return <section className="check-in-panel">
    <div className="table-heading"><div><span className="eyebrow">AT THE DOOR</span><h2>Scan a ticket.</h2></div><button className="outline-button" type="button" onClick={scanning ? stopCamera : startCamera}><Camera size={15} /> {scanning ? 'Stop camera' : 'Open camera'}</button></div>
    {scanning && <div className="scanner-preview"><video ref={videoRef} autoPlay muted playsInline /><span>Hold the QR ticket inside the frame</span></div>}
    <form className="check-in-form" onSubmit={(event) => { event.preventDefault(); checkIn(reference) }}><label>Ticket code<input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="GTH-000123" autoCapitalize="characters" required /></label><button className="dark-button" disabled={busy || !reference.trim()}>{busy ? 'Checking…' : 'Check in'} <Check size={15} /></button></form>
    {error && <div className="form-error">{error}</div>}{message && <div className="check-in-success"><Check size={16} /> {message}</div>}
    <p className="check-in-note">Each confirmed booking can be checked in once. A booking covers all tickets in that reservation.</p>
    {scans.length > 0 && <div className="scan-history"><div className="eyebrow">RECENT SCANS</div>{scans.slice(0, 8).map((scan) => <div className="scan-history-row" key={scan.id}><strong>{scan.booking_reference || 'Unknown code'}</strong><span>{scan.result.replace('_', ' ')}</span><small>{scan.username || 'Admin'} · {new Date(scan.scanned_at).toLocaleString()}</small></div>)}</div>}
  </section>
}
