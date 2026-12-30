import { useState } from 'react'
import { api } from './api'
import { ArrowRight, CalendarDays, Check, Heart, MapPin, ShieldCheck, Sparkles, Ticket } from './icons.jsx'

export function AboutPage({ onDiscover }) {
  return <section className="interior-page info-page">
    <div className="eyebrow"><span className="eyebrow-line" /> A LITTLE ABOUT US</div>
    <h1>Good days are <em>made together.</em></h1>
    <p className="info-lede">Gather helps you find the small plans that turn into the stories you keep telling. A neighborhood dinner, a new band, a Sunday walk: there’s room for all of it.</p>
    <div className="about-panel"><div className="about-mark"><Sparkles size={26} /></div><div><span className="eyebrow">OUR REASON FOR BEING</span><h2>Make it easier to show up.</h2><p>Discover local events, reserve your tickets, and keep every plan together in one place.</p></div></div>
    <div className="about-values"><article><span>01</span><h3>Find your people</h3><p>Browse events by city, date, category, and what sounds fun.</p></article><article><span>02</span><h3>Keep your ticket close</h3><p>Get a booking email, a QR ticket, and a calendar download for your plan.</p></article><article><span>03</span><h3>Make a memory</h3><p>Join a waitlist when an event fills up, then leave a review after you go.</p></article></div>
    <div className="about-organizers"><span className="eyebrow">FOR EVENT ORGANIZERS</span><h2>Bring your event to Gather.</h2><p>An admin can grant organizer access. Organizers get a studio to manage their own events and attendee bookings.</p></div>
    <button className="dark-button" onClick={onDiscover}>Explore events <ArrowRight size={16} /></button>
  </section>
}

export function ContactPage({ notify }) {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await api('/contact/', { method: 'POST', body: form }); setSent(true); notify('Your message is on its way.') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <section className="interior-page contact-page">
    <div className="contact-intro"><div className="eyebrow"><span className="eyebrow-line" /> SAY HELLO</div><h1>We’re all <em>ears.</em></h1><p>Need help with a booking, QR ticket, waitlist, refund status, or organizing an event? Send the Gather team a note.</p><div className="contact-note"><span><Heart size={17} /></span><div><strong>Real humans, good intentions.</strong><small>Your message goes to our event team.</small></div></div><div className="contact-note"><span><MapPin size={17} /></span><div><strong>Out and about in India.</strong><small>Building community, one plan at a time.</small></div></div></div>
    <form className="contact-form" onSubmit={submit}>{sent ? <div className="contact-success"><span><Check size={20} /></span><h2>Message received.</h2><p>Thanks for reaching out. We’ll be in touch soon.</p><button type="button" className="outline-button" onClick={() => { setSent(false); setForm({ name: '', email: '', subject: '', message: '' }) }}>Send another message</button></div> : <><span className="eyebrow">DROP US A LINE</span><h2>What’s on your mind?</h2><label>Your name<input required maxLength="120" value={form.name} onChange={set('name')} /></label><label>Email address<input required type="email" value={form.email} onChange={set('email')} /></label><label>Subject<input required maxLength="180" value={form.subject} onChange={set('subject')} /></label><label>Your message<textarea required rows="5" maxLength="4000" value={form.message} onChange={set('message')} /></label>{error && <div className="form-error">{error}</div>}<button className="dark-button" disabled={busy}>{busy ? 'Sending…' : 'Send message'} <ArrowRight size={16} /></button></>}</form>
  </section>
}

export function UserDashboard({ bookings, onBookings, onDiscover }) {
  const upcoming = bookings.filter((b) => b.status === 'confirmed' && new Date(b.event.starts_at) > new Date())
  const totalTickets = upcoming.reduce((sum, booking) => sum + booking.seats, 0)
  const next = upcoming[0]
  return <section className="interior-page user-dashboard"><div className="eyebrow"><span className="eyebrow-line" /> YOUR GATHER</div><div className="interior-heading"><div><h1>A little more <em>to look forward to.</em></h1><p>Your plans, all in one place.</p></div><button className="dark-button" onClick={onDiscover}>Find another plan <ArrowRight size={15} /></button></div><div className="stats-grid"><article className="stat-card"><span className="stat-icon"><CalendarDays size={16} /></span><span>Upcoming plans</span><strong>{upcoming.length}</strong></article><article className="stat-card"><span className="stat-icon"><Ticket size={16} /></span><span>Tickets saved</span><strong>{totalTickets}</strong></article><article className="stat-card"><span className="stat-icon"><Heart size={16} /></span><span>Past bookings</span><strong>{bookings.filter((b) => b.status !== 'confirmed' || new Date(b.event.starts_at) <= new Date()).length}</strong></article></div>{next ? <div className="next-plan"><div className="eyebrow">UP NEXT</div><h2>{next.event.title}</h2><p><CalendarDays size={15} /> {new Date(next.event.starts_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })}</p><button className="outline-button" onClick={onBookings}>View all bookings <ArrowRight size={14} /></button></div> : <div className="empty-state booking-empty"><span className="empty-icon"><ShieldCheck /></span><h3>Your next story is waiting.</h3><p>Explore events and save a spot for something good.</p><button className="dark-button" onClick={onDiscover}>Explore events <ArrowRight size={15} /></button></div>}</section>
}
