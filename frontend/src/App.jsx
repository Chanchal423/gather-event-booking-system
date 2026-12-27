import { useEffect, useMemo, useState } from 'react'
import { api, imageFor } from './api'
import { ArrowDownRight, ArrowRight, CalendarDays, Check, ChevronDown, CircleUserRound, Compass, Heart, MapPin, Menu, Pencil, Plus, Search, ShieldCheck, Sparkles, Ticket, X } from './icons.jsx'
import BookingConfirmationModal from './BookingConfirmationModal.jsx'
import PasswordChangeModal from './PasswordChangeModal.jsx'
import AdminReports from './AdminReports.jsx'
import { AboutPage, ContactPage, UserDashboard } from './InfoPages.jsx'

const money = (amount) => Number(amount) === 0 ? 'Free' : `₹${Number(amount).toLocaleString('en-IN')}`
const dateLabel = (value, options = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(value).toLocaleDateString('en-IN', options)
const dateTime = (value) => `${dateLabel(value)} · ${new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
const blankEvent = { title: '', category: 'Music', description: '', venue: '', city: '', starts_at: '', ends_at: '', capacity: 80, price: 0, image_url: '', is_published: true }

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('gather-token') || '')
  const [user, setUser] = useState(null)
  const [events, setEvents] = useState([])
  const [categoryNames, setCategoryNames] = useState([])
  const [bookings, setBookings] = useState([])
  const [stats, setStats] = useState(null)
  const [page, setPage] = useState(() => ['about', 'contact'].includes(new URLSearchParams(window.location.search).get('page')) ? new URLSearchParams(window.location.search).get('page') : 'discover')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All events')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showAllEvents, setShowAllEvents] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [selected, setSelected] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [adminUsers, setAdminUsers] = useState([])
  const [toast, setToast] = useState('')
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)

  const refresh = async (activeToken = token) => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (category !== 'All events') params.set('category', category)
    if (dateFrom) params.set('date_from', dateFrom)
    if (dateTo) params.set('date_to', dateTo)
    const [eventData, userData, categoryData] = await Promise.all([
      api(`/events/${params.size ? `?${params}` : ''}`),
      activeToken ? api('/auth/me/', { token: activeToken }).catch(() => null) : Promise.resolve(null),
      api('/categories/').catch(() => []),
    ])
    setEvents(eventData)
    setCategoryNames(categoryData.map((item) => item.name))
    setUser(userData)
    if (activeToken && userData) {
      const myBookings = await api(`/bookings/${userData.is_staff ? '?all=true' : ''}`, { token: activeToken }).catch(() => [])
      setBookings(myBookings)
      if (userData.is_staff) setStats(await api('/admin/stats/', { token: activeToken }).catch(() => null))
      else setStats(null)
      if (userData.is_staff) setAdminUsers(await api('/admin/users/', { token: activeToken }).catch(() => []))
      else setAdminUsers([])
    } else {
      setBookings([]); setStats(null)
    }
    setLoading(false)
  }

  useEffect(() => { refresh().catch(() => setLoading(false)) }, [])
  useEffect(() => { const timer = setTimeout(() => refresh().catch(() => {}), 250); return () => clearTimeout(timer) }, [search, category, dateFrom, dateTo])
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3200); return () => clearTimeout(timer) }, [toast])

  const categories = useMemo(() => ['All events', ...new Set([...categoryNames, ...events.map((event) => event.category)])], [categoryNames, events])
  const upcoming = useMemo(() => events.filter((event) => event.available_seats > 0), [events])
  const visibleEvents = showAllEvents ? upcoming : upcoming.slice(0, 6)
  const featured = events[0]
  const go = (next) => { setPage(next); setMenuOpen(false); setSelected(null); if (next === 'admin') { setSearch(''); setCategory('All events'); setDateFrom(''); setDateTo('') }; window.scrollTo({ top: 0, behavior: 'smooth' }) }

  const authenticate = async (form) => {
    if (authMode === 'register') {
      await api('/auth/register/', { method: 'POST', body: { username: form.username, email: form.email, first_name: form.first_name, last_name: form.last_name, password: form.password } })
    }
    const result = await api('/auth/login/', { method: 'POST', body: { username: form.username, password: form.password } })
    localStorage.setItem('gather-token', result.access)
    localStorage.setItem('gather-refresh', result.refresh)
    setToken(result.access)
    await refresh(result.access)
    setAuthOpen(false)
    setToast(authMode === 'register' ? 'Welcome to Gather!' : 'You’re signed in.')
  }
  const logout = () => { localStorage.removeItem('gather-token'); localStorage.removeItem('gather-refresh'); setToken(''); setUser(null); setBookings([]); setStats(null); setPage('discover'); setToast('You’ve been signed out.') }
  const book = async (event, seats = 1) => {
    if (!token) { setSelected(null); setAuthMode('login'); setAuthOpen(true); return }
    try {
      const booking = await api(`/events/${event.id}/book/`, { method: 'POST', body: { seats }, token })
      await refresh()
      setSelected(null)
      setConfirmation({ booking, event })
    } catch (error) { setToast(error.message) }
  }
  const cancel = async (booking, allBookings = false) => {
    try { await api(`/bookings/${booking.id}/cancel/${allBookings ? '?all=true' : ''}`, { method: 'POST', token }); await refresh(); setToast('Booking cancelled. Your seats are available again.') }
    catch (error) { setToast(error.message) }
  }

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go('discover')} aria-label="Gather home"><span className="brand-mark"><Sparkles size={18} strokeWidth={2.4} /></span>gather<span className="brand-period">.</span></button>
      <nav className={`nav-links ${menuOpen ? 'nav-open' : ''}`}>
        <button className={page === 'discover' ? 'nav-active' : ''} onClick={() => go('discover')}>Discover</button>
        <button className={page === 'about' ? 'nav-active' : ''} onClick={() => go('about')}>About</button>
        <button className={page === 'contact' ? 'nav-active' : ''} onClick={() => go('contact')}>Contact</button>
        {user && <button className={page === 'dashboard' ? 'nav-active' : ''} onClick={() => go('dashboard')}>My dashboard</button>}
        {user && <button className={page === 'bookings' ? 'nav-active' : ''} onClick={() => go('bookings')}>My bookings</button>}
        {user?.is_staff && <button className={page === 'admin' ? 'nav-active' : ''} onClick={() => go('admin')}>Admin studio</button>}
      </nav>
      <div className="top-actions">
        <button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        {user ? <div className="account-menu"><span className="avatar">{(user.first_name || user.username).slice(0, 1).toUpperCase()}</span><span className="account-name">{user.first_name || user.username}</span><button className="text-button" onClick={() => setPasswordOpen(true)}>Password</button><button className="text-button" onClick={logout}>Log out</button></div> : <button className="sign-in" onClick={() => { setAuthMode('login'); setAuthOpen(true) }}>Log in <ArrowRight size={15} /></button>}
      </div>
    </header>

    <main>
      {page === 'discover' && <>
        <section className="hero">
          <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> GOOD THINGS HAPPEN TOGETHER</div><h1>Your next<br /><em>great story</em><br />starts here.</h1><p className="hero-description">Find the moments, people, and places that make a city feel like yours.</p><button className="dark-button" onClick={() => document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })}>Explore events <ArrowDownRight size={17} /></button><div className="hero-social"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>R</span></div><span><strong>2,400+</strong> people found their thing</span></div></div>
          <div className="hero-art"><div className="hero-image" style={{ backgroundImage: `linear-gradient(180deg, transparent 44%, rgba(15,20,18,.61)), url('${featured ? imageFor(featured) : 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=85'}')` }}><div className="image-label"><span className="live-dot" /> THE CITY IS ALIVE</div><div className="hero-image-caption"><div><span className="caption-kicker">A LITTLE SOMETHING FOR EVERYONE</span><h2>{featured?.title || 'Make room for a little magic.'}</h2><p><MapPin size={14} /> {featured ? `${featured.city} · ${dateLabel(featured.starts_at)}` : 'Find your next favorite thing'}</p></div><button className="round-arrow" onClick={() => featured && setSelected(featured)} aria-label="View featured event"><ArrowRight size={18} /></button></div></div><div className="hero-stamp"><span>MAKE</span><Sparkles size={19} /><span>MEMORIES</span></div></div>
        </section>
        <section className="explore-section" id="explore"><div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> THE GOOD STUFF</div><h2>Find your <em>kind</em> of fun.</h2></div><span className="section-note">Little plans. Big memories.</span></div>
          <div className="search-row"><label className="search-field"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Try ‘live music’ or ‘weekend’" /><kbd>⌘ K</kbd></label><label className="category-select"><Compass size={17} /><select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label><label className="date-filter">From<input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></label><label className="date-filter">To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} /></label></div>
          <div className="category-chips">{categories.map((item) => <button key={item} className={category === item ? 'chip selected-chip' : 'chip'} onClick={() => setCategory(item)}>{item}</button>)}{(dateFrom || dateTo) && <button className="chip" onClick={() => { setDateFrom(''); setDateTo('') }}>Clear dates</button>}</div>
          <div className="events-grid">{loading ? <div className="empty-state">Finding good things…</div> : upcoming.length ? visibleEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} onOpen={() => setSelected(event)} />) : <div className="empty-state"><span className="empty-icon"><Search /></span><h3>No events found just yet.</h3><p>Try another search or clear your filters.</p><button className="outline-button" onClick={() => { setSearch(''); setCategory('All events'); setDateFrom(''); setDateTo('') }}>Clear filters</button></div>}</div>
          {upcoming.length > 6 && <button className="load-more" onClick={() => { setShowAllEvents(!showAllEvents); if (showAllEvents) document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' }) }}>{showAllEvents ? 'Show fewer events' : 'Show all events'} <ArrowRight size={15} /></button>}
        </section>
        <section className="newsletter"><div className="newsletter-icon"><Heart size={20} /></div><div><span className="eyebrow">A GOOD NOTE, NOW AND THEN</span><h2>Your inbox called. It wants better plans.</h2><p>Our favorite picks, once a week. No weird stuff.</p></div><button className="dark-button" onClick={() => setToast('Weekly picks are coming soon.')}>I’m in <ArrowRight size={16} /></button></section>
      </>}
      {page === 'bookings' && <BookingPage bookings={bookings} onCancel={cancel} onDiscover={() => go('discover')} />}
      {page === 'dashboard' && user && <UserDashboard bookings={bookings} onBookings={() => go('bookings')} onDiscover={() => go('discover')} />}
      {page === 'admin' && user?.is_staff && <><AdminPage token={token} events={events} bookings={bookings} stats={stats} users={adminUsers} onRefresh={() => refresh()} onCancel={(booking) => cancel(booking, true)} notify={setToast} /><AdminReports stats={stats} users={adminUsers} bookings={bookings} onCancel={(booking) => cancel(booking, true)} /></>}
      {page === 'about' && <AboutPage onDiscover={() => go('discover')} />}
      {page === 'contact' && <ContactPage notify={setToast} />}
    </main>

    <footer className="footer"><button className="brand footer-brand" onClick={() => go('discover')}><span className="brand-mark"><Sparkles size={17} /></span>gather<span className="brand-period">.</span></button><button className="footer-link" onClick={() => go('about')}>About us</button><button className="footer-link" onClick={() => go('contact')}>Contact</button><p>Make a plan. Find your people. Make a memory.</p><span>© 2026 Gather Events</span></footer>
    {selected && <EventModal event={selected} booking={bookings.find((b) => b.event.id === selected.id && b.status === 'confirmed')} onClose={() => setSelected(null)} onBook={book} />}
    {authOpen && <AuthModal mode={authMode} setMode={setAuthMode} onClose={() => setAuthOpen(false)} onSubmit={authenticate} />}
    {passwordOpen && <PasswordChangeModal token={token} onClose={() => setPasswordOpen(false)} onDone={() => setToast('Password updated successfully.')} />}
    {confirmation && <BookingConfirmationModal value={confirmation} onClose={() => setConfirmation(null)} onBookings={() => { setConfirmation(null); go('bookings') }} />}
    {toast && <div className="toast"><span><Check size={15} /></span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </div>
}

function EventCard({ event, index, onOpen }) {
  return <article className="event-card" style={{ animationDelay: `${index * 60}ms` }} onClick={onOpen} tabIndex="0" onKeyDown={(e) => e.key === 'Enter' && onOpen()}><div className="card-photo" style={{ backgroundImage: `url('${imageFor(event)}')` }}><span className="date-badge"><strong>{new Date(event.starts_at).toLocaleDateString('en', { day: '2-digit' })}</strong>{new Date(event.starts_at).toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span><button className="save-button" onClick={(e) => { e.stopPropagation(); onOpen() }} aria-label="View event"><Heart size={17} /></button><span className="card-category">{event.category}</span></div><div className="card-content"><div className="card-meta"><span><CalendarDays size={14} /> {dateLabel(event.starts_at, { weekday: 'long', month: 'short', day: 'numeric' })}</span><span>{money(event.price)}</span></div><h3>{event.title}</h3><p className="card-location"><MapPin size={14} /> {event.venue}, {event.city}</p><div className="card-bottom"><span className="seat-note">{event.available_seats > 0 ? `${event.available_seats} spots left` : 'Sold out'}</span><span className="card-link">See details <ArrowRight size={14} /></span></div></div></article>
}

function EventModal({ event, booking, onClose, onBook }) {
  const [seats, setSeats] = useState(1)
  const total = Number(event.price) * seats
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <section className="event-modal">
      <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="modal-image" style={{ backgroundImage: 'url(' + imageFor(event) + ')' }} />
      <div className="modal-body">
        <span className="pill">{event.category}</span><h2>{event.title}</h2>
        <p className="modal-date"><CalendarDays size={16} /> {dateTime(event.starts_at)} <span>·</span> {event.city}</p>
        <p className="modal-location"><MapPin size={16} /> {event.venue}, {event.city}</p>
        <p className="modal-description">{event.description}</p>
        <div className="modal-facts"><div><small>PRICE PER TICKET</small><strong>{money(event.price)}</strong></div><div><small>AVAILABILITY</small><strong>{event.available_seats} spots</strong></div><div><small>ENDS</small><strong>{dateLabel(event.ends_at)}</strong></div></div>
        {booking ? <div className="already-booked"><Check size={17} /> You have {booking.seats} {booking.seats === 1 ? 'spot' : 'spots'} booked for this event.</div> : <><div className="price-summary"><span>{seats} {seats === 1 ? 'ticket' : 'tickets'} × {money(event.price)}</span><strong>Total {money(total)}</strong></div><div className="modal-cta"><label>Tickets<select value={seats} onChange={(e) => setSeats(Number(e.target.value))}>{Array.from({ length: Math.min(10, event.available_seats) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></label><button className="dark-button" disabled={!event.available_seats} onClick={() => onBook(event, seats)}>{event.available_seats ? 'Book your spot' : 'Sold out'} <ArrowRight size={16} /></button></div></>}
      </div>
    </section>
  </div>
}
function AuthModal({ mode, setMode, onClose, onSubmit }) {
  const [form, setForm] = useState({ username: '', email: '', first_name: '', last_name: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value })
  const submit = async (event) => { event.preventDefault(); setError(''); setBusy(true); try { await onSubmit(form) } catch (err) { setError(err.message) } finally { setBusy(false) } }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="auth-modal"><button className="modal-close" onClick={onClose}><X size={19} /></button><span className="auth-symbol"><Sparkles size={20} /></span><span className="eyebrow">COME ON IN</span><h2>{mode === 'login' ? 'Good to see you.' : 'Find your people.'}</h2><p>{mode === 'login' ? 'Pick up right where your next story starts.' : 'One little account. A lot of good plans.'}</p><form onSubmit={submit} className="auth-form">{mode === 'register' && <div className="name-fields"><label>First name<input required value={form.first_name} onChange={update('first_name')} autoComplete="given-name" /></label><label>Last name<input value={form.last_name} onChange={update('last_name')} autoComplete="family-name" /></label></div>}<label>Username<input required value={form.username} onChange={update('username')} autoComplete="username" /></label>{mode === 'register' && <label>Email<input type="email" required value={form.email} onChange={update('email')} autoComplete="email" /></label>}<label>Password<input type="password" required minLength="8" value={form.password} onChange={update('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>{error && <div className="form-error">{error}</div>}<button className="dark-button auth-submit" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={16} /></button></form><div className="auth-switch">{mode === 'login' ? 'New around here?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Make an account' : 'Log in'}</button></div><div className="auth-safe"><ShieldCheck size={14} /> Your details stay yours.</div></section></div>
}

function BookingPage({ bookings, onCancel, onDiscover }) {
  const active = bookings.filter((b) => b.status === 'confirmed' && new Date(b.event.starts_at) > new Date())
  const activeIds = new Set(active.map((b) => b.id))
  const past = bookings.filter((b) => !activeIds.has(b.id))
  return <section className="interior-page"><div className="eyebrow"><span className="eyebrow-line" /> YOUR LITTLE BLACK BOOK</div><div className="interior-heading"><div><h1>Plans worth <em>keeping.</em></h1><p>Your tickets and the good times ahead.</p></div><span className="count-bubble"><Ticket size={16} /> {active.length} upcoming</span></div>{active.length ? <div className="booking-list">{active.map((booking) => <BookingRow key={booking.id} booking={booking} onCancel={onCancel} />)}</div> : <div className="empty-state booking-empty"><span className="empty-icon"><Ticket /></span><h3>No plans on the calendar yet.</h3><p>The best ones start with a little curiosity.</p><button className="dark-button" onClick={onDiscover}>Find your next thing <ArrowRight size={16} /></button></div>}{past.length > 0 && <><h2 className="subsection-title">The ones that were</h2><div className="booking-list past-list">{past.map((booking) => <BookingRow key={booking.id} booking={booking} />)}</div></>}</section>
}
function BookingRow({ booking, onCancel }) {
  const event = booking.event
  return <article className="booking-row">
    <div className="booking-thumb" style={{ backgroundImage: 'url(' + imageFor(event) + ')' }} />
    <div className="booking-info"><span className="eyebrow">{event.category} · {booking.status === 'confirmed' ? 'CONFIRMED' : 'CANCELLED'}</span><h3>{event.title}</h3><p><CalendarDays size={14} /> {dateTime(event.starts_at)}</p><p><MapPin size={14} /> {event.venue}, {event.city}</p><small className="booking-reference">{booking.booking_reference || 'GTH-' + String(booking.id).padStart(6, '0')}</small></div>
    <div className="booking-ticket"><strong>{booking.seats}</strong><span>{booking.seats === 1 ? 'SPOT' : 'SPOTS'}</span><small>{money(booking.total_amount ?? Number(event.price) * booking.seats)}</small></div>
    {booking.status === 'confirmed' && new Date(event.starts_at) > new Date() && onCancel && <button className="outline-button cancel-button" onClick={() => onCancel(booking)}>Cancel booking</button>}
  </article>
}

function AdminPage({ token, events, bookings, stats, onRefresh, notify }) {
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(blankEvent)
  const [editingId, setEditingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await api(editingId ? `/events/${editingId}/` : '/events/', { method: editingId ? 'PATCH' : 'POST', token, body: { ...form, capacity: Number(form.capacity), price: Number(form.price), starts_at: new Date(form.starts_at).toISOString(), ends_at: new Date(form.ends_at).toISOString() } }); setForm(blankEvent); setEditingId(null); setShowForm(false); await onRefresh(); notify(editingId ? 'Event details updated.' : 'Your event is live.') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const edit = (event) => { const localDate = (value) => { const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }; setForm({ ...event, starts_at: localDate(event.starts_at), ends_at: localDate(event.ends_at) }); setEditingId(event.id); setShowForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const remove = async (event) => { if (!window.confirm(`Delete “${event.title}”? This also removes its bookings.`)) return; try { await api(`/events/${event.id}/`, { method: 'DELETE', token }); await onRefresh(); notify('Event removed.') } catch (err) { notify(err.message) } }
  return <section className="interior-page admin-page"><div className="eyebrow"><span className="eyebrow-line" /> THE CONTROL ROOM</div><div className="interior-heading"><div><h1>Make good <em>things happen.</em></h1><p>A little overview of what’s bringing people together.</p></div><button className="dark-button" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(blankEvent) }}>{showForm ? <X size={16} /> : <Plus size={17} />}{showForm ? 'Close form' : 'Create event'}</button></div><div className="stats-grid">{[{ label: 'Published events', value: stats?.total_events ?? events.length, icon: <CalendarDays /> }, { label: 'Tickets reserved', value: stats?.tickets_reserved ?? 0, icon: <Ticket /> }, { label: 'Confirmed bookings', value: stats?.confirmed_bookings ?? bookings.length, icon: <CircleUserRound /> }, { label: 'Booking value', value: money(stats?.gross_booking_value ?? 0), icon: <Heart /> }].map((s) => <div className="stat-card" key={s.label}><span className="stat-icon">{s.icon}</span><span>{s.label}</span><strong>{s.value}</strong></div>)}</div>{showForm && <form className="event-form" onSubmit={submit}><div className="form-title"><div><span className="eyebrow">PUT IT ON THE CALENDAR</span><h2>{editingId ? 'Update the details.' : 'A new good thing.'}</h2></div><span className="form-step">01 / EVENT DETAILS</span></div><div className="form-grid"><label className="span-2">Event name<input required value={form.title} onChange={update('title')} placeholder="A name people will remember" /></label><label>Category<input required value={form.category} onChange={update('category')} placeholder="Music, Food, Art…" /></label><label>Image URL<input type="url" value={form.image_url} onChange={update('image_url')} placeholder="https://…" /></label><label className="span-2">What’s the plan?<textarea required rows="3" value={form.description} onChange={update('description')} /></label><label>Venue<input required value={form.venue} onChange={update('venue')} /></label><label>City<input required value={form.city} onChange={update('city')} /></label><label>Starts<input required type="datetime-local" value={form.starts_at} onChange={update('starts_at')} /></label><label>Ends<input required type="datetime-local" value={form.ends_at} onChange={update('ends_at')} /></label><label>Capacity<input required type="number" min="1" value={form.capacity} onChange={update('capacity')} /></label><label>Price per spot (₹)<input required type="number" min="0" step="0.01" value={form.price} onChange={update('price')} /></label><label className="publish-toggle"><input type="checkbox" checked={form.is_published} onChange={update('is_published')} /> Publish event when it’s ready</label></div>{error && <div className="form-error">{error}</div>}<div className="form-footer"><span>Seats are counted automatically as bookings come in.</span><button className="dark-button" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Update event' : 'Save event'} <ArrowRight size={16} /></button></div></form>}<div className="admin-table-wrap"><div className="table-heading"><div><span className="eyebrow">YOUR LINEUP</span><h2>Events in the works.</h2></div><span>{events.length} total</span></div><div className="admin-table"><div className="table-head"><span>EVENT</span><span>WHEN</span><span>SPOTS LEFT</span><span>STATUS</span><span /></div>{events.map((event) => <div className="table-row" key={event.id}><div className="table-event"><span className="table-thumb" style={{ backgroundImage: `url('${imageFor(event)}')` }} /><span><strong>{event.title}</strong><small>{event.category} · {event.city}</small></span></div><span>{dateLabel(event.starts_at)}</span><span>{event.available_seats} / {event.capacity}</span><span className={event.is_published ? 'status-live' : 'status-draft'}>{event.is_published ? 'Live' : 'Draft'}</span><span className="row-actions"><button className="delete-button" onClick={() => edit(event)} aria-label={`Edit ${event.title}`}><Pencil size={15} /></button><button className="delete-button" onClick={() => remove(event)} aria-label={`Delete ${event.title}`}><X size={17} /></button></span></div>)}</div></div><div className="admin-bookings"><div className="table-heading"><div><span className="eyebrow">THE PEOPLE COMING</span><h2>Recent bookings.</h2></div><span>{bookings.length} total</span></div>{bookings.length ? bookings.slice(0, 6).map((booking) => <div className="mini-booking" key={booking.id}><span className="avatar mini-avatar">{booking.user_name?.slice(0, 1).toUpperCase() || booking.event.title.slice(0, 1)}</span><div><strong>{booking.user_name || booking.event.title}</strong><small>{booking.event.title} · {dateLabel(booking.booked_at, { month: 'short', day: 'numeric' })} · {booking.seats} spots</small></div><span className={booking.status === 'confirmed' ? 'status-live' : 'status-draft'}>{booking.status}</span></div>) : <p className="muted">No bookings yet. Good things take a minute.</p>}</div></section>
}

export default App
