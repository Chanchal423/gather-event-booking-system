import { useEffect, useMemo, useState } from 'react'
import { api, downloadFile, imageFor } from './api'
import EventImage from './EventImage.jsx'
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, CircleUserRound, Compass, Heart, MapPin, Menu, Pencil, Plus, Search, ShieldCheck, Sparkles, Ticket, X } from './icons.jsx'
import BookingConfirmationModal from './BookingConfirmationModal.jsx'
import PasswordChangeModal from './PasswordChangeModal.jsx'
import AdminReports from './AdminReports.jsx'
import AdminCheckIn from './AdminCheckIn.jsx'
import EventReviews from './EventReviews.jsx'
import OrganizerAnalytics from './OrganizerAnalytics.jsx'
import './tickets.css'
import './saved.css'
import { AboutPage, ContactPage, UserDashboard } from './InfoPages.jsx'

const money = (amount) => Number(amount) === 0 ? 'Free' : `\u20b9${Number(amount).toLocaleString('en-IN')}`
const dateLabel = (value, options = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...options })
const dateTime = (value) => `${dateLabel(value)} Ã‚Â· ${new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}`
const blankEvent = { title: '', category: 'Music', description: '', venue: '', city: '', starts_at: '', ends_at: '', capacity: 80, price: 0, image_url: '', is_published: true }

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('gather-token') || '')
  const [user, setUser] = useState(null)
  const [events, setEvents] = useState([])
  const [homeBackgroundIndex, setHomeBackgroundIndex] = useState(0)
  const [categoryNames, setCategoryNames] = useState([])
  const [bookings, setBookings] = useState([])
  const [waitlist, setWaitlist] = useState([])
  const [stats, setStats] = useState(null)
  const [page, setPage] = useState(() => ['about', 'contact', 'saved'].includes(new URLSearchParams(window.location.search).get('page')) ? new URLSearchParams(window.location.search).get('page') : 'discover')
  const [pageHistory, setPageHistory] = useState([])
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
  const [loadError, setLoadError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [savedIds, setSavedIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('gather-saved-events') || '[]') } catch { return [] }
  })

  const toggleSaved = (event) => {
    const wasSaved = savedIds.includes(event.id)
    const next = wasSaved ? savedIds.filter((id) => id !== event.id) : [...savedIds, event.id]
    localStorage.setItem('gather-saved-events', JSON.stringify(next))
    setSavedIds(next)
    setToast(wasSaved ? 'Event removed from saved plans.' : 'Event saved for later.')
  }

  const openEvent = (event) => {
    setSelected(event)
    const url = new URL(window.location.href)
    url.searchParams.set('event', event.slug)
    window.history.replaceState(window.history.state, '', url)
  }
  const closeEvent = () => {
    setSelected(null)
    const url = new URL(window.location.href)
    url.searchParams.delete('event')
    window.history.replaceState(window.history.state, '', url)
  }
  const shareEvent = async (event) => {
    const url = new URL(window.location.href)
    url.search = ''
    url.searchParams.set('event', event.slug)
    try {
      if (navigator.share) await navigator.share({ title: event.title, text: `Join me at ${event.title}`, url: url.href })
      else { await navigator.clipboard.writeText(url.href); setToast('Event link copied.') }
    } catch (error) { if (error.name !== 'AbortError') setToast('Could not share the event link.') }
  }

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
      const bookingScope = userData.is_staff ? '?all=true' : userData.is_organizer ? '?managed=true' : ''
      const myBookings = await api(`/bookings/${bookingScope}`, { token: activeToken }).catch(() => [])
      setBookings(myBookings)
      setWaitlist(await api('/waitlist/', { token: activeToken }).catch(() => []))
      if (userData.is_staff) setStats(await api('/admin/stats/', { token: activeToken }).catch(() => null))
      else setStats(null)
      if (userData.is_staff) setAdminUsers(await api('/admin/users/', { token: activeToken }).catch(() => []))
      else setAdminUsers([])
    } else {
      setBookings([]); setWaitlist([]); setStats(null)
    }
    setLoading(false)
    setLoadError('')
  }

  useEffect(() => { refresh().catch((error) => { setLoading(false); setLoadError(error.message || 'The event service is unavailable.') }) }, [])
  useEffect(() => {
    const timer = setInterval(() => refresh().catch((error) => setLoadError(error.message || 'The event service is unavailable.')), 15000)
    return () => clearInterval(timer)
  }, [search, category, dateFrom, dateTo, token])
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('event')
    if (slug && events.length) {
      const sharedEvent = events.find((event) => event.slug === slug)
      if (sharedEvent) setSelected(sharedEvent)
    }
  }, [events])
  useEffect(() => { const timer = setTimeout(() => refresh().catch((error) => setLoadError(error.message || 'The event service is unavailable.')), 250); return () => clearTimeout(timer) }, [search, category, dateFrom, dateTo])
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3200); return () => clearTimeout(timer) }, [toast])
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search)
      const nextPage = window.history.state?.gatherPage || (['about', 'contact', 'saved'].includes(params.get('page')) ? params.get('page') : 'discover')
      setPage(nextPage)
      setPageHistory((current) => current.slice(0, -1))
      setSelected(null)
      setMenuOpen(false)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const categories = useMemo(() => ['All events', ...new Set([...categoryNames, ...events.map((event) => event.category)])], [categoryNames, events])
  const upcoming = useMemo(() => events.filter((event) => new Date(event.starts_at) > new Date()), [events])
  useEffect(() => {
    setHomeBackgroundIndex(0)
    if (upcoming.length < 2) return
    const timer = setInterval(() => setHomeBackgroundIndex((index) => (index + 1) % upcoming.length), 8000)
    return () => clearInterval(timer)
  }, [upcoming.length])
  const homeBackgroundEvent = upcoming[homeBackgroundIndex % Math.max(upcoming.length, 1)] || events[0]
  const visibleEvents = showAllEvents ? upcoming : upcoming.slice(0, 6)
  const homeCategories = useMemo(() => {
    const names = categoryNames.length ? categoryNames : ['Music', 'Food', 'Arts', 'Community']
    return names.filter((name) => name !== 'All events').slice(0, 4).map((name) => ({ name, event: events.find((item) => item.category.toLowerCase() === name.toLowerCase()) }))
  }, [categoryNames, events])
  const featured = events[0]
  const exploreCategory = (name) => {
    setCategory(name); setSearch(''); setDateFrom(''); setDateTo('')
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })
  }
  const go = (next) => {
    if (next !== page) {
      setPageHistory((current) => [...current, page])
      const url = new URL(window.location.href)
      if (next === 'discover') url.searchParams.delete('page')
      else url.searchParams.set('page', next)
      url.searchParams.delete('event')
      window.history.pushState({ gatherPage: next }, '', url)
    }
    setPage(next)
    setMenuOpen(false)
    setSelected(null)
    if (['admin', 'saved', 'discover'].includes(next)) { setSearch(''); setCategory('All events'); setDateFrom(''); setDateTo('') }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const goBack = () => {
    if (selected) closeEvent()
    else if (pageHistory.length) window.history.back()
    else if (page !== 'discover') {
      const url = new URL(window.location.href)
      url.searchParams.delete('page')
      url.searchParams.delete('event')
      window.history.replaceState({ gatherPage: 'discover' }, '', url)
      setPage('discover')
      setSelected(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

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
    setToast(authMode === 'register' ? 'Welcome to Gather!' : 'YouÃ¢â‚¬â„¢re signed in.')
  }
  const logout = () => { localStorage.removeItem('gather-token'); localStorage.removeItem('gather-refresh'); setToken(''); setUser(null); setBookings([]); setStats(null); setPage('discover'); setToast('YouÃ¢â‚¬â„¢ve been signed out.') }
  const book = async (event, seats = 1, ticketTypeId = null, promoCode = '', paymentOutcome = 'successful') => {
    if (!token) { closeEvent(); setAuthMode('login'); setAuthOpen(true); return }
    try {
      const hold = await api(`/events/${event.id}/hold/`, { method: 'POST', body: { seats, ticket_type_id: ticketTypeId }, token })
      const booking = await api(`/events/${event.id}/book/`, { method: 'POST', body: { seats, ticket_type_id: ticketTypeId, promo_code: promoCode, payment_outcome: paymentOutcome, hold_id: hold.id }, token })
      await refresh()
      closeEvent()
      setConfirmation({ booking, event })
    } catch (error) {
      if (error.payload?.payment_status === 'failed') {
        setToast(`Simulated payment failed. No booking was created. Reference: ${error.payload.payment_reference}`)
        await refresh().catch(() => {})
      } else setToast(error.message)
    }
  }
  const cancel = async (booking, allBookings = false) => {
    const scope = allBookings ? user?.is_staff ? '?all=true' : user?.is_organizer ? '?managed=true' : '' : ''
    try { await api(`/bookings/${booking.id}/cancel/${scope}`, { method: 'POST', token }); await refresh(); setToast(Number(booking.total_amount) > 0 ? 'Booking cancelled. Your refund request is being tracked in My bookings.' : 'Booking cancelled. Your seats are available again.') }
    catch (error) { setToast(error.message) }
  }
  const joinWaitlist = async (event, seats) => {
    if (!token) { closeEvent(); setAuthMode('login'); setAuthOpen(true); return }
    try { await api(`/events/${event.id}/waitlist/`, { method: 'POST', token, body: { seats } }); await refresh(); setToast('YouÃ¢â‚¬â„¢re on the waitlist. If seats open, weÃ¢â‚¬â„¢ll reserve them and email your ticket.') }
    catch (error) { setToast(error.message) }
  }
  const toggleOrganizer = async (person) => {
    await api(`/admin/users/${person.id}/organizer/`, { method: 'POST', token, body: { is_organizer: !person.is_organizer } })
    await refresh()
  }
  const updateRefund = async (booking, refund_status) => {
    await api(`/admin/bookings/${booking.id}/refund/`, { method: 'POST', token, body: { refund_status } })
    await refresh()
    setToast(`Refund status updated to ${refund_status}.`)
  }

  return <div className="app-shell">
    <header className="topbar">
      <button className="back-control" onClick={goBack} disabled={!selected && page === 'discover' && pageHistory.length === 0} aria-label="Go back"><ArrowLeft size={17} /><span>Back</span></button>
      <button className="brand" onClick={() => go('discover')} aria-label="Gather home"><span className="brand-mark"><Sparkles size={18} strokeWidth={2.4} /></span>gather<span className="brand-period">.</span></button>
      <nav className={`nav-links ${menuOpen ? 'nav-open' : ''}`}>
        <button className={page === 'discover' ? 'nav-active' : ''} onClick={() => go('discover')}>Discover</button>
        <button className={page === 'about' ? 'nav-active' : ''} onClick={() => go('about')}>About</button>
        <button className={page === 'contact' ? 'nav-active' : ''} onClick={() => go('contact')}>Contact</button>
        <button className={page === 'saved' ? 'nav-active' : ''} onClick={() => go('saved')}>Saved{savedIds.length > 0 && <span className="nav-count">{savedIds.length}</span>}</button>
        {user && <button className={page === 'dashboard' ? 'nav-active' : ''} onClick={() => go('dashboard')}>My dashboard</button>}
        {user && <button className={page === 'bookings' ? 'nav-active' : ''} onClick={() => go('bookings')}>My bookings</button>}
        {(user?.is_staff || user?.is_organizer) && <button className={page === 'admin' ? 'nav-active' : ''} onClick={() => go('admin')}>{user.is_staff ? 'Admin studio' : 'Organizer studio'}</button>}
      </nav>
      <div className="top-actions">
        <button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        {user ? <div className="account-menu"><span className="avatar">{(user.first_name || user.username).slice(0, 1).toUpperCase()}</span><span className="account-name">{user.first_name || user.username}</span><button className="text-button" onClick={() => setPasswordOpen(true)}>Password</button><button className="text-button" onClick={logout}>Log out</button></div> : <button className="sign-in" onClick={() => { setAuthMode('login'); setAuthOpen(true) }}>Log in <ArrowRight size={15} /></button>}
      </div>
    </header>
    {loadError && <div className="connection-banner" role="alert"><span><strong>We can’t reach Gather right now.</strong> Check that the Django server is running.</span><button className="outline-button" onClick={() => { setLoading(true); refresh().catch((error) => { setLoading(false); setLoadError(error.message || 'The event service is unavailable.') }) }}>Try again</button></div>}

    <main>
      {page === 'discover' && <>
        <section className="hero">
          <EventImage className="hero-live-image" event={homeBackgroundEvent || { category: 'Community' }} alt="" aria-hidden="true" loading="eager" />
          <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> GOOD THINGS HAPPEN TOGETHER</div><h1>Find your<br /><em>next good thing.</em></h1><p className="hero-description">From live music to little neighborhood plans, find something worth getting out for.</p><label className="hero-search"><Search size={18} /><input aria-label="Search events" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })} placeholder="Search events, venues, or places" /><button type="button" onClick={() => document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })}>Find events <ArrowRight size={15} /></button></label><div className="hero-quick-categories"><span>START WITH</span>{homeCategories.slice(0, 3).map(({ name }) => <button key={name} onClick={() => exploreCategory(name)}>{name}</button>)}</div><div className="hero-social"><span className="hero-live-dot" /><span><strong>{upcoming.length} upcoming {upcoming.length === 1 ? 'plan' : 'plans'}</strong> ready to explore</span></div></div>
          <div className="hero-art"><div className="hero-image"><EventImage className="hero-featured-photo" event={featured || { category: 'Community' }} alt={featured?.title || 'Gather event'} loading="eager" /><div className="hero-photo-shade" /><div className="image-label"><span className="live-dot" /> THE CITY IS ALIVE</div><div className="hero-image-caption"><div><span className="caption-kicker">A LITTLE SOMETHING FOR EVERYONE</span><h2>{featured?.title || 'Make room for a little magic.'}</h2><p><MapPin size={14} /> {featured ? `${featured.city} \u00b7 ${dateLabel(featured.starts_at)}` : 'Find your next favorite thing'}</p></div><button className="round-arrow" onClick={() => featured && openEvent(featured)} aria-label="View featured event"><ArrowRight size={18} /></button></div></div><div className="hero-stamp"><span>MAKE</span><Sparkles size={19} /><span>MEMORIES</span></div></div>
        </section>
        <section className="home-categories"><div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> START WITH A FEELING</div><h2>What sounds <em>good?</em></h2></div><span className="section-note">Pick a mood. Find your people.</span></div><div className="home-category-grid">{homeCategories.map(({ name, event }, index) => <button className={`home-category-card category-tone-${index + 1}`} key={name} onClick={() => exploreCategory(name)} style={event ? { backgroundImage: `linear-gradient(180deg,rgba(21,26,22,.08),rgba(21,26,22,.72)),url('${imageFor(event)}')` } : undefined}><span className="home-category-index">0{index + 1}</span><span className="home-category-copy"><strong>{name}</strong><span>Explore the lineup <ArrowRight size={14} /></span></span></button>)}</div></section>
        <section className="explore-section" id="explore"><div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> THE GOOD STUFF</div><h2>Find your <em>kind</em> of fun.</h2></div><span className="section-note">Little plans. Big memories.</span></div>
          <div className="search-row"><label className="search-field"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Try Ã¢â‚¬Ëœlive musicÃ¢â‚¬â„¢ or Ã¢â‚¬ËœweekendÃ¢â‚¬â„¢" /><kbd>Ã¢Å’Ëœ K</kbd></label><label className="category-select"><Compass size={17} /><select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label><label className="date-filter">From<input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></label><label className="date-filter">To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} /></label></div>
          <div className="category-chips">{categories.map((item) => <button key={item} className={category === item ? 'chip selected-chip' : 'chip'} onClick={() => setCategory(item)}>{item}</button>)}{(dateFrom || dateTo) && <button className="chip" onClick={() => { setDateFrom(''); setDateTo('') }}>Clear dates</button>}</div>
          <div className="events-grid">{loading ? Array.from({ length: 3 }, (_, index) => <EventSkeleton key={index} />) : upcoming.length ? visibleEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} saved={savedIds.includes(event.id)} onSave={() => toggleSaved(event)} onOpen={() => openEvent(event)} />) : <div className="empty-state"><span className="empty-icon"><Search /></span><h3>No events found just yet.</h3><p>Try another search or clear your filters.</p><button className="outline-button" onClick={() => { setSearch(''); setCategory('All events'); setDateFrom(''); setDateTo('') }}>Clear filters</button></div>}</div>
          {upcoming.length > 6 && <button className="load-more" onClick={() => { setShowAllEvents(!showAllEvents); if (showAllEvents) document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' }) }}>{showAllEvents ? 'Show fewer events' : 'Show all events'} <ArrowRight size={15} /></button>}
        </section>
        <section className="how-it-works"><div className="how-intro"><div className="eyebrow"><span className="eyebrow-line" /> EASY AS ONE, TWO, GO</div><h2>A good plan is <em>closer than you think.</em></h2><p>From first scroll to walking through the door, Gather keeps the details together.</p></div><div className="how-steps"><article><span>01</span><h3>Find your thing</h3><p>Explore events by category, date, or what catches your eye.</p></article><article><span>02</span><h3>Save your spot</h3><p>Choose tickets, apply a promo code, and get your booking confirmation.</p></article><article><span>03</span><h3>Show up ready</h3><p>Keep your QR ticket close or add the event to your calendar.</p></article></div></section>
        <section className="newsletter"><div className="newsletter-icon"><Heart size={20} /></div><div><span className="eyebrow">KEEP THE GOOD PLANS CLOSE</span><h2>Found something you love?</h2><p>Save an event now and come back to it whenever you?re ready.</p></div><button className="dark-button" onClick={() => go('saved')}>View saved events <ArrowRight size={16} /></button></section>
      </>}
      {page === 'saved' && <section className="interior-page saved-page"><div className="eyebrow"><span className="eyebrow-line" /> YOUR SHORTLIST</div><div className="interior-heading"><div><h1>Plans worth <em>keeping.</em></h1><p>Your favorite events, ready when you are.</p></div><button className="dark-button" onClick={() => go('discover')}>Discover events <ArrowRight size={15} /></button></div>{events.filter((event) => savedIds.includes(event.id)).length ? <div className="events-grid">{events.filter((event) => savedIds.includes(event.id)).map((event, index) => <EventCard key={event.id} event={event} index={index} saved onSave={() => toggleSaved(event)} onOpen={() => openEvent(event)} />)}</div> : <div className="empty-state booking-empty"><span className="empty-icon"><Heart /></span><h3>Your shortlist is waiting.</h3><p>Tap the heart on any event to keep it close.</p><button className="dark-button" onClick={() => go('discover')}>Explore events <ArrowRight size={15} /></button></div>}</section>}
      {page === 'bookings' && <BookingPage bookings={bookings} waitlist={waitlist} onCancel={cancel} onCalendar={(booking) => downloadFile(`/bookings/${booking.id}/calendar.ics`, 'gather-event.ics').catch((error) => setToast(error.message))} onDiscover={() => go('discover')} />}
      {page === 'dashboard' && user && <UserDashboard bookings={bookings} onBookings={() => go('bookings')} onDiscover={() => go('discover')} />}
      {page === 'admin' && (user?.is_staff || user?.is_organizer) && <AdminDashboardShell user={user} events={events} bookings={bookings} stats={stats} onRefresh={() => refresh()} onCreate={() => window.dispatchEvent(new Event('gather-create-event'))}><AdminPage token={token} events={events} bookings={bookings} stats={stats} users={adminUsers} onRefresh={() => refresh()} onCancel={(booking) => cancel(booking, true)} notify={setToast} /><OrganizerAnalytics stats={stats} events={events} bookings={bookings} />{user.is_staff && <><AdminCheckIn token={token} onCheckedIn={() => refresh()} /><AdminReports stats={stats} users={adminUsers} bookings={bookings} onCancel={(booking) => cancel(booking, true)} onToggleOrganizer={toggleOrganizer} onRefundStatus={updateRefund} onExportCsv={() => downloadFile('/admin/bookings.csv', 'gather-bookings.csv').catch((error) => setToast(error.message))} notify={setToast} /></>}</AdminDashboardShell>}
      {page === 'about' && <AboutPage onDiscover={() => go('discover')} />}
      {page === 'contact' && <ContactPage notify={setToast} />}
    </main>

    <footer className="footer"><button className="brand footer-brand" onClick={() => go('discover')}><span className="brand-mark"><Sparkles size={17} /></span>gather<span className="brand-period">.</span></button><button className="footer-link" onClick={() => go('about')}>About us</button><button className="footer-link" onClick={() => go('contact')}>Contact</button><p>Make a plan. Find your people. Make a memory.</p><span>Ã‚Â© 2026 Gather Events</span></footer>
    {selected && <EventModal event={selected} user={user} token={token} saved={savedIds.includes(selected.id)} onSave={() => toggleSaved(selected)} canReview={Boolean(user && bookings.some((b) => b.user_id === user.id && b.event.id === selected.id && b.status === 'confirmed') && new Date(selected.ends_at) <= new Date())} booking={bookings.find((b) => b.user_id === user?.id && b.event.id === selected.id && b.status === 'confirmed')} onClose={closeEvent} onBook={book} onWaitlist={joinWaitlist} onShare={shareEvent} />}
    {authOpen && <AuthModal mode={authMode} setMode={setAuthMode} onClose={() => setAuthOpen(false)} onSubmit={authenticate} />}
    {passwordOpen && <PasswordChangeModal token={token} onClose={() => setPasswordOpen(false)} onDone={() => setToast('Password updated successfully.')} />}
    {confirmation && <BookingConfirmationModal value={confirmation} onClose={() => setConfirmation(null)} onBookings={() => { setConfirmation(null); go('bookings') }} />}
    {toast && <div className="toast"><span><Check size={15} /></span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </div>
}

function EventSkeleton() {
  return <article className="event-skeleton" aria-hidden="true"><div /><span /><span /><span /></article>
}

function EventCard({ event, index, onOpen, onSave, saved }) {
  return <article className="event-card" style={{ animationDelay: `${index * 60}ms` }} onClick={onOpen} role="group" aria-label={`Open event: ${event.title}`} tabIndex="0" onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen() } }}><div className="card-photo"><EventImage className="event-photo" event={event} alt={event.title} /><span className="date-badge"><strong>{new Date(event.starts_at).toLocaleDateString('en', { timeZone: 'Asia/Kolkata', day: '2-digit' })}</strong>{new Date(event.starts_at).toLocaleDateString('en', { timeZone: 'Asia/Kolkata', month: 'short' }).toUpperCase()}</span><button className={`save-button ${saved ? 'is-saved' : ''}`} onClick={(e) => { e.stopPropagation(); onSave() }} aria-label={saved ? `Remove ${event.title} from saved events` : `Save ${event.title}`} aria-pressed={saved}><Heart size={17} fill={saved ? 'currentColor' : 'none'} /></button><span className="card-category">{event.category}</span></div><div className="card-content"><div className="card-meta"><span><CalendarDays size={14} /> {dateLabel(event.starts_at, { weekday: 'long', month: 'short', day: 'numeric' })}</span><span>{money(event.price)}</span></div><h3>{event.title}</h3><p className="card-location"><MapPin size={14} /> {event.venue}, {event.city}</p><div className="card-bottom"><span className="seat-note">{event.available_seats > 0 ? `${event.available_seats} spots left` : 'Sold out'}</span><span className="card-link">See details <ArrowRight size={14} /></span></div></div></article>
}

function EventModal({ event, booking, token, saved, onSave, canReview, onClose, onBook, onWaitlist, onShare }) {
  const [seats, setSeats] = useState(1)
  const [ticketTypeId, setTicketTypeId] = useState(event.ticket_types?.[0]?.id || '')
  const [promoInput, setPromoInput] = useState('')
  const [appliedPromo, setAppliedPromo] = useState(null)
  const [promoError, setPromoError] = useState('')
  const [paymentBusy, setPaymentBusy] = useState(false)
  const selectedTicketType = event.ticket_types?.find((ticket) => String(ticket.id) === String(ticketTypeId))
  const unitPrice = Number(selectedTicketType?.price ?? event.price)
  const availableForType = selectedTicketType?.available_seats ?? event.available_seats
  const subtotal = unitPrice * seats
  const total = Math.max(0, subtotal - Number(appliedPromo?.discount_amount || 0))
  const changeTicketType = (value) => {
    setTicketTypeId(value)
    setSeats(1)
    setAppliedPromo(null)
    setPromoError('')
  }
  const applyPromo = async () => {
    setPromoError('')
    try {
      const result = await api(`/events/${event.id}/promo/validate/`, { method: 'POST', body: { code: promoInput, seats, ticket_type_id: ticketTypeId || null } })
      setAppliedPromo(result)
    } catch (error) {
      setAppliedPromo(null)
      setPromoError(error.message)
    }
  }
  const simulatePayment = async (outcome) => {
    setPaymentBusy(true)
    try { await onBook(event, seats, ticketTypeId || null, appliedPromo?.code || '', outcome) }
    finally { setPaymentBusy(false) }
  }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <section className="event-modal">
      <button className="modal-back-link" onClick={onClose}><ArrowLeft size={16} /> Back</button>
      <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="modal-image"><EventImage className="modal-event-photo" event={event} alt={event.title} /></div>
      <div className="modal-body"><div className="modal-title-row"><span className="pill">{event.category}</span><button className={`modal-save ${saved ? 'is-saved' : ''}`} onClick={onSave}><Heart size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save event'}</button></div><h2>{event.title}</h2>
        <p className="modal-date"><CalendarDays size={16} /> {dateTime(event.starts_at)} Ã‚Â· {event.city}</p>
        <p className="modal-location"><MapPin size={16} /> {event.venue}, {event.city}</p><p className="modal-description">{event.description}</p><div className="event-trust-note"><ShieldCheck size={18} /><div><strong>Organized by {event.organizer_name || 'the Gather events team'}</strong><span>You can cancel before the event starts. Paid booking refund requests are tracked in My bookings.</span></div></div><button className="event-share" onClick={() => onShare(event)}>Share event link</button>
        <div className="modal-facts"><div><small>PRICE PER TICKET</small><strong>{money(event.price)}</strong></div><div><small>AVAILABILITY</small><strong>{event.available_seats} spots</strong></div><div><small>ENDS</small><strong>{dateLabel(event.ends_at)}</strong></div></div>
        {booking ? <div className="already-booked"><Check size={17} /> You have {booking.seats} {booking.seats === 1 ? 'spot' : 'spots'} booked for this event.</div> : event.available_seats > 0 ? <>{event.ticket_types?.length > 0 && <label className="ticket-type-select">Ticket type<select value={ticketTypeId} onChange={(e) => changeTicketType(e.target.value)}>{event.ticket_types.map((ticket) => <option key={ticket.id} value={ticket.id} disabled={!ticket.available_seats}>{ticket.name} · {money(ticket.price)} · {ticket.available_seats} left</option>)}</select></label>}<div className="promo-entry"><label>Promo code<input value={promoInput} onChange={(e) => { setPromoInput(e.target.value); setAppliedPromo(null); setPromoError('') }} placeholder="Enter a code" /></label><button className="outline-button" onClick={applyPromo} disabled={!promoInput.trim()}>Apply</button></div>{promoError && <div className="form-error">{promoError}</div>}{appliedPromo && <div className="promo-success">{appliedPromo.code} applied · You save {money(appliedPromo.discount_amount)}</div>}<div className="price-summary"><span>{seats} {seats === 1 ? 'ticket' : 'tickets'} · {money(unitPrice)} each{appliedPromo && <small>Subtotal {money(subtotal)} − {money(appliedPromo.discount_amount)}</small>}</span><strong>Total {money(total)}</strong></div><div className="modal-cta"><label>Tickets<select value={seats} onChange={(e) => { setSeats(Number(e.target.value)); setAppliedPromo(null) }}>{Array.from({ length: Math.min(10, availableForType) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></label></div><div className="payment-simulation">{total > 0 ? <><button className="dark-button" disabled={!availableForType || paymentBusy} onClick={() => simulatePayment('successful')}>{paymentBusy ? 'Processing demo…' : 'Simulate payment success'} <ArrowRight size={16} /></button><button className="outline-button" disabled={!availableForType || paymentBusy} onClick={() => simulatePayment('failed')}>Simulate payment failure</button></> : <button className="dark-button" disabled={!availableForType || paymentBusy} onClick={() => simulatePayment('successful')}>{paymentBusy ? 'Confirming…' : 'Confirm free booking'} <ArrowRight size={16} /></button>}<small>Demo only. No card details are collected or charged.</small></div></> : <div className="waitlist-join"><p>This event is full. Join the waitlist and weÃ¢â‚¬â„¢ll reserve a spot if one opens.</p><label>Tickets<select value={seats} onChange={(e) => setSeats(Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select></label><button className="dark-button" onClick={() => onWaitlist(event, seats)}>Join waitlist <ArrowRight size={16} /></button></div>}
        <EventReviews event={event} token={token} canReview={canReview} />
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
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="auth-modal"><button className="modal-back-link" onClick={onClose}><ArrowLeft size={16} /> Back</button><button className="modal-close" onClick={onClose}><X size={19} /></button><span className="auth-symbol"><Sparkles size={20} /></span><span className="eyebrow">COME ON IN</span><h2>{mode === 'login' ? 'Good to see you.' : 'Find your people.'}</h2><p>{mode === 'login' ? 'Pick up right where your next story starts.' : 'One little account. A lot of good plans.'}</p><form onSubmit={submit} className="auth-form">{mode === 'register' && <div className="name-fields"><label>First name<input required value={form.first_name} onChange={update('first_name')} autoComplete="given-name" /></label><label>Last name<input value={form.last_name} onChange={update('last_name')} autoComplete="family-name" /></label></div>}<label>Username<input required value={form.username} onChange={update('username')} autoComplete="username" /></label>{mode === 'register' && <label>Email<input type="email" required value={form.email} onChange={update('email')} autoComplete="email" /></label>}<label>Password<input type="password" required minLength="8" value={form.password} onChange={update('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>{error && <div className="form-error">{error}</div>}<button className="dark-button auth-submit" disabled={busy}>{busy ? 'One momentÃ¢â‚¬Â¦' : mode === 'login' ? 'Log in' : 'Create account'} <ArrowRight size={16} /></button></form><div className="auth-switch">{mode === 'login' ? 'New around here?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Make an account' : 'Log in'}</button></div><div className="auth-safe"><ShieldCheck size={14} /> Your details stay yours.</div></section></div>
}

function BookingPage({ bookings, waitlist, onCancel, onCalendar, onDiscover }) {
  const active = bookings.filter((b) => b.status === 'confirmed' && new Date(b.event.starts_at) > new Date())
  const activeIds = new Set(active.map((b) => b.id))
  const past = bookings.filter((b) => !activeIds.has(b.id))
  return <section className="interior-page"><div className="eyebrow"><span className="eyebrow-line" /> YOUR LITTLE BLACK BOOK</div><div className="interior-heading"><div><h1>Plans worth <em>keeping.</em></h1><p>Your tickets and the good times ahead.</p></div><span className="count-bubble"><Ticket size={16} /> {active.length} upcoming</span></div><div className="booking-policy-note">Cancellation is available before an event starts. For paid tickets, the event team tracks refund requests in your booking details.</div>{active.length ? <div className="booking-list">{active.map((booking) => <BookingRow key={booking.id} booking={booking} onCancel={onCancel} onCalendar={onCalendar} />)}</div> : <div className="empty-state booking-empty"><span className="empty-icon"><Ticket /></span><h3>No plans on the calendar yet.</h3><p>The best ones start with a little curiosity.</p><button className="dark-button" onClick={onDiscover}>Find your next thing <ArrowRight size={16} /></button></div>}{waitlist?.some((entry) => entry.status === 'waiting') && <div className="waitlist-card"><span className="eyebrow">KEEPING AN EYE OUT</span><h2>Your waitlists</h2>{waitlist.filter((entry) => entry.status === 'waiting').map((entry) => <p key={entry.id}>{entry.event_title} Ã‚Â· {entry.seats} ticket{entry.seats === 1 ? '' : 's'} Ã‚Â· Waiting for a spot</p>)}</div>}{past.length > 0 && <><h2 className="subsection-title">The ones that were</h2><div className="booking-list past-list">{past.map((booking) => <BookingRow key={booking.id} booking={booking} onCalendar={onCalendar} />)}</div></>}</section>
}
function BookingRow({ booking, onCancel, onCalendar }) {
  const [showTicket, setShowTicket] = useState(false)
  const event = booking.event
  return <article className="booking-row">
    <div className="booking-thumb"><EventImage className="booking-event-photo" event={event} alt={event.title} /></div>
    <div className="booking-info"><span className="eyebrow">{event.category} Ã‚Â· {booking.checked_in_at ? 'CHECKED IN' : booking.status === 'confirmed' ? 'CONFIRMED' : 'CANCELLED'}</span><h3>{event.title}</h3>{booking.ticket_type_name && <span className="pill booking-tier">{booking.ticket_type_name}</span>}<p><CalendarDays size={14} /> {dateTime(event.starts_at)}</p><p><MapPin size={14} /> {event.venue}, {event.city}</p><small className="booking-reference">{booking.booking_reference || 'GTH-' + String(booking.id).padStart(6, '0')}</small></div>
    <div className="booking-ticket"><strong>{booking.seats}</strong><span>{booking.seats === 1 ? 'SPOT' : 'SPOTS'}</span><small>{money(booking.total_amount ?? Number(event.price) * booking.seats)}</small>{booking.promo_code_used && <small className="booking-promo">{booking.promo_code_used} applied</small>}</div>
    {booking.status === 'confirmed' && booking.ticket_qr && <div className="booking-qr"><button className="outline-button" onClick={() => setShowTicket(!showTicket)}>{showTicket ? 'Hide QR ticket' : 'Show QR ticket'}</button>{showTicket && <div className="ticket-qr"><img src={booking.ticket_qr} alt={`QR ticket ${booking.booking_reference}`} /><span>Show this code at event entry Ã‚Â· {booking.booking_reference}</span></div>}</div>}
    <div className="booking-actions">{booking.status === 'confirmed' && onCalendar && <button className="outline-button" onClick={() => onCalendar(booking)}>Add to calendar</button>}{booking.status === 'confirmed' && !booking.checked_in_at && new Date(event.starts_at) > new Date() && onCancel && <button className="outline-button cancel-button" onClick={() => onCancel(booking)}>Cancel booking</button>}{booking.status === 'cancelled' && Number(booking.total_amount) > 0 && <small className="refund-status">Refund: {booking.refund_status.replace('_', ' ')}</small>}</div>
  </article>
}

function AdminDashboardShell({ user, events, bookings, stats, onRefresh, onCreate, children }) {
  const confirmed = bookings.filter((booking) => booking.status === 'confirmed').length
  const cancelled = bookings.filter((booking) => booking.status === 'cancelled').length
  const pending = bookings.filter((booking) => !['confirmed', 'cancelled'].includes(booking.status)).length
  const totalStatus = Math.max(confirmed + cancelled + pending, 1)
  const activity = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - offset))
    const nextDay = new Date(date); nextDay.setDate(nextDay.getDate() + 1)
    const count = bookings.filter((booking) => { const created = new Date(booking.booked_at); return created >= date && created < nextDay }).length
    return { label: date.toLocaleDateString('en-IN', { weekday: 'short' }), count }
  })
  const maxActivity = Math.max(...activity.map((item) => item.count), 1)
  const scrollTo = (selector) => document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const adminName = user.first_name || user.username || 'Organizer'
  return <div className="admin-dashboard-layout">
    <aside className="admin-sidebar"><button className="admin-sidebar-brand" onClick={() => scrollTo('.admin-dashboard-welcome')}><span className="admin-brand-mark"><Sparkles size={18} /></span><span>gather<span>.</span><small>STUDIO</small></span></button><span className="admin-sidebar-label">WORKSPACE</span><nav><button className="admin-side-link active" onClick={() => scrollTo('.admin-dashboard-welcome')}><Compass size={16} />Overview</button><button className="admin-side-link" onClick={() => scrollTo('#admin-events')}><CalendarDays size={16} />Events<span>{events.length}</span></button>{user.is_staff && <button className="admin-side-link" onClick={() => scrollTo('#admin-categories')}><Compass size={16} />Categories</button>}<button className="admin-side-link" onClick={() => scrollTo(user.is_staff ? '#admin-all-bookings' : '#admin-bookings')}><Ticket size={16} />Bookings<span>{bookings.length}</span></button>{user.is_staff && <><button className="admin-side-link" onClick={() => scrollTo('#admin-customers')}><CircleUserRound size={16} />Customers</button><button className="admin-side-link" onClick={() => scrollTo('#admin-reports-data')}><Heart size={16} />Reports</button></>}</nav><div className="admin-sidebar-bottom"><span className="admin-side-avatar">{adminName.slice(0, 1).toUpperCase()}</span><span><strong>{adminName}</strong><small>{user.is_staff ? 'Administrator' : 'Event organizer'}</small></span></div></aside>
    <div className="admin-dashboard-main"><header className="admin-dashboard-toolbar"><div><span>Admin</span><b>›</b><strong>Overview</strong></div><button className="admin-profile-chip"><span>{adminName.slice(0, 1).toUpperCase()}</span><span>{adminName}<small>{user.is_staff ? 'Administrator' : 'Organizer'}</small></span></button></header>
      <div className="admin-dashboard-welcome"><div><span className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase()}</span><h1>Welcome, {adminName}.</h1><p>Here’s what’s happening across your events.</p></div><div className="admin-welcome-actions"><button className="outline-button" onClick={onRefresh}><span>↻</span> Refresh</button><button className="admin-create-button" onClick={onCreate}><Plus size={15} /> New event</button></div></div>
      <div className="admin-kpi-grid"><article className="admin-kpi-card featured"><span className="admin-kpi-icon"><Heart size={16} /></span><small>Confirmed booking value</small><strong>{money(stats?.gross_booking_value ?? bookings.filter((booking) => booking.status === 'confirmed').reduce((sum, booking) => sum + Number(booking.total_amount || 0), 0))}</strong><span>From confirmed bookings</span></article><article className="admin-kpi-card"><span className="admin-kpi-icon"><Ticket size={16} /></span><small>Total bookings</small><strong>{stats?.total_bookings ?? bookings.length}</strong><span>{confirmed} confirmed</span></article><article className="admin-kpi-card"><span className="admin-kpi-icon"><CalendarDays size={16} /></span><small>Total events</small><strong>{stats?.total_events ?? events.length}</strong><span>{stats?.upcoming_events ?? events.filter((event) => new Date(event.starts_at) > new Date()).length} upcoming</span></article><article className="admin-kpi-card"><span className="admin-kpi-icon"><CircleUserRound size={16} /></span><small>Registered customers</small><strong>{stats?.total_users ?? '—'}</strong><span>Gather accounts</span></article></div>
      <div className="admin-chart-grid"><section className="admin-chart-panel"><div className="admin-chart-heading"><div><h2>Booking activity</h2><p>Bookings created over the last 7 days</p></div><span>LAST 7 DAYS</span></div><div className="admin-bar-chart">{activity.map((item) => <div className="admin-bar-column" key={item.label}><strong>{item.count || ''}</strong><div className="admin-bar-track"><i style={{ height: `${Math.max(item.count ? (item.count / maxActivity) * 100 : 4, 4)}%` }} /></div><small>{item.label}</small></div>)}</div><div className="admin-chart-foot"><span><i /> All bookings</span><span>{activity.reduce((sum, item) => sum + item.count, 0)} this week</span></div></section><section className="admin-chart-panel status-panel"><div className="admin-chart-heading"><div><h2>Booking status</h2><p>Current booking distribution</p></div><span>ALL TIME</span></div><div className="admin-status-content"><div className="admin-donut" style={{ '--confirmed-share': `${confirmed / totalStatus * 100}%`, '--cancelled-share': `${cancelled / totalStatus * 100}%` }}><span><strong>{bookings.length}</strong><small>bookings</small></span></div><div className="admin-status-legend"><span><i className="status-confirmed" />Confirmed<strong>{confirmed}</strong></span><span><i className="status-cancelled" />Cancelled<strong>{cancelled}</strong></span><span><i className="status-pending" />Other<strong>{pending}</strong></span></div></div></section></div>
      <div className="admin-dashboard-content">{children}</div>
    </div>
  </div>
}

function AdminPage({ token, events, bookings, stats, onRefresh, notify }) {
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(blankEvent)
  const [editingId, setEditingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const openEventForm = () => { setEditingId(null); setForm(blankEvent); setError(''); setShowForm(true) }
    window.addEventListener('gather-create-event', openEventForm)
    return () => window.removeEventListener('gather-create-event', openEventForm)
  }, [])
  useEffect(() => { if (showForm) document.querySelector('.admin-page .event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [showForm])
  const managedTickets = bookings.filter((booking) => booking.status === 'confirmed').reduce((sum, booking) => sum + booking.seats, 0)
  const managedValue = bookings.filter((booking) => booking.status === 'confirmed').reduce((sum, booking) => sum + Number(booking.total_amount || 0), 0)
  const update = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await api(editingId ? `/events/${editingId}/` : '/events/', { method: editingId ? 'PATCH' : 'POST', token, body: { ...form, capacity: Number(form.capacity), price: Number(form.price), starts_at: new Date(form.starts_at).toISOString(), ends_at: new Date(form.ends_at).toISOString() } }); setForm(blankEvent); setEditingId(null); setShowForm(false); await onRefresh(); notify(editingId ? 'Event details updated.' : 'Your event is live.') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const edit = (event) => { const localDate = (value) => { const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }; setForm({ ...event, starts_at: localDate(event.starts_at), ends_at: localDate(event.ends_at) }); setEditingId(event.id); setShowForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const remove = async (event) => { if (!window.confirm(`Delete Ã¢â‚¬Å“${event.title}Ã¢â‚¬Â? This also removes its bookings.`)) return; try { await api(`/events/${event.id}/`, { method: 'DELETE', token }); await onRefresh(); notify('Event removed.') } catch (err) { notify(err.message) } }
  return <section className="interior-page admin-page"><div className="eyebrow"><span className="eyebrow-line" /> THE CONTROL ROOM</div><div className="interior-heading"><div><h1>Make good <em>things happen.</em></h1><p>A little overview of whatÃ¢â‚¬â„¢s bringing people together.</p></div><button className="dark-button" onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(blankEvent) }}>{showForm ? <X size={16} /> : <Plus size={17} />}{showForm ? 'Close form' : 'Create event'}</button></div><div className="stats-grid">{[{ label: 'Published events', value: stats?.total_events ?? events.length, icon: <CalendarDays /> }, { label: 'Tickets reserved', value: stats?.tickets_reserved ?? managedTickets, icon: <Ticket /> }, { label: 'Confirmed bookings', value: stats?.confirmed_bookings ?? bookings.length, icon: <CircleUserRound /> }, { label: 'Booking value', value: money(stats?.gross_booking_value ?? managedValue), icon: <Heart /> }].map((s) => <div className="stat-card" key={s.label}><span className="stat-icon">{s.icon}</span><span>{s.label}</span><strong>{s.value}</strong></div>)}</div>{showForm && <form className="event-form" onSubmit={submit}><div className="form-title"><div><span className="eyebrow">PUT IT ON THE CALENDAR</span><h2>{editingId ? 'Update the details.' : 'A new good thing.'}</h2></div><span className="form-step">01 / EVENT DETAILS</span></div><div className="form-grid"><label className="span-2">Event name<input required value={form.title} onChange={update('title')} placeholder="A name people will remember" /></label><label>Category<input required value={form.category} onChange={update('category')} placeholder="Music, Food, ArtÃ¢â‚¬Â¦" /></label><label>Image URL<input type="url" value={form.image_url} onChange={update('image_url')} placeholder="https://Ã¢â‚¬Â¦" /></label><label className="span-2">WhatÃ¢â‚¬â„¢s the plan?<textarea required rows="3" value={form.description} onChange={update('description')} /></label><label>Venue<input required value={form.venue} onChange={update('venue')} /></label><label>City<input required value={form.city} onChange={update('city')} /></label><label>Starts<input required type="datetime-local" value={form.starts_at} onChange={update('starts_at')} /></label><label>Ends<input required type="datetime-local" value={form.ends_at} onChange={update('ends_at')} /></label><label>Capacity<input required type="number" min="1" value={form.capacity} onChange={update('capacity')} /></label><label>Price per spot (Ã¢â€šÂ¹)<input required type="number" min="0" step="0.01" value={form.price} onChange={update('price')} /></label><label className="publish-toggle"><input type="checkbox" checked={form.is_published} onChange={update('is_published')} /> Publish event when itÃ¢â‚¬â„¢s ready</label></div>{error && <div className="form-error">{error}</div>}<div className="form-footer"><span>Seats are counted automatically as bookings come in.</span><button className="dark-button" disabled={busy}>{busy ? 'SavingÃ¢â‚¬Â¦' : editingId ? 'Update event' : 'Save event'} <ArrowRight size={16} /></button></div></form>}<div className="admin-table-wrap" id="admin-events"><div className="table-heading"><div><span className="eyebrow">YOUR LINEUP</span><h2>Events in the works.</h2></div><span>{events.length} total</span></div><div className="admin-table"><div className="table-head"><span>EVENT</span><span>WHEN</span><span>SPOTS LEFT</span><span>STATUS</span><span /></div>{events.map((event) => <div className="table-row" key={event.id}><div className="table-event"><EventImage className="table-thumb table-event-photo" event={event} alt="" /><span><strong>{event.title}</strong><small>{event.category} Ã‚Â· {event.city}</small></span></div><span>{dateLabel(event.starts_at)}</span><span>{event.available_seats} / {event.capacity}</span><span className={event.is_published ? 'status-live' : 'status-draft'}>{event.is_published ? 'Live' : 'Draft'}</span><span className="row-actions"><button className="delete-button" onClick={() => edit(event)} aria-label={`Edit ${event.title}`}><Pencil size={15} /></button><button className="delete-button" onClick={() => remove(event)} aria-label={`Delete ${event.title}`}><X size={17} /></button></span></div>)}</div></div><div className="admin-bookings" id="admin-bookings"><div className="table-heading"><div><span className="eyebrow">THE PEOPLE COMING</span><h2>Recent bookings.</h2></div><span>{bookings.length} total</span></div>{bookings.length ? bookings.slice(0, 6).map((booking) => <div className="mini-booking" key={booking.id}><span className="avatar mini-avatar">{booking.user_name?.slice(0, 1).toUpperCase() || booking.event.title.slice(0, 1)}</span><div><strong>{booking.user_name || booking.event.title}</strong><small>{booking.event.title} Ã‚Â· {dateLabel(booking.booked_at, { month: 'short', day: 'numeric' })} Ã‚Â· {booking.seats} spots</small></div><span className={booking.status === 'confirmed' ? 'status-live' : 'status-draft'}>{booking.status}</span></div>) : <p className="muted">No bookings yet. Good things take a minute.</p>}</div></section>
}

export default App
