import { useState } from 'react'
import { api } from './api'
import { ArrowLeft, ArrowRight, Check, ShieldCheck, X } from './icons.jsx'

export default function PasswordChangeModal({ token, onClose, onDone }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setError('')
    if (form.new_password !== form.confirm) { setError('The new passwords do not match.'); return }
    setBusy(true)
    try { await api('/auth/password/', { method: 'POST', token, body: { current_password: form.current_password, new_password: form.new_password } }); onDone(); onClose() }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="auth-modal"><button className="modal-back-link" onClick={onClose}><ArrowLeft size={16} /> Back</button><button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button><span className="auth-symbol"><ShieldCheck size={20} /></span><span className="eyebrow">YOUR ACCOUNT</span><h2>Change password.</h2><p>Choose a new password you haven’t used before.</p><form className="auth-form" onSubmit={submit}><label>Current password<input required type="password" autoComplete="current-password" value={form.current_password} onChange={set('current_password')} /></label><label>New password<input required type="password" minLength="8" autoComplete="new-password" value={form.new_password} onChange={set('new_password')} /></label><label>Confirm new password<input required type="password" minLength="8" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></label>{error && <div className="form-error">{error}</div>}<button className="dark-button auth-submit" disabled={busy}>{busy ? 'Saving…' : 'Update password'} <ArrowRight size={16} /></button></form><div className="auth-safe"><Check size={14} /> Passwords are stored as secure hashes.</div></section></div>
}
