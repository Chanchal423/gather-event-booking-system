const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`

export default function OrganizerAnalytics({ stats, events = [], bookings = [] }) {
  const confirmed = bookings.filter((booking) => booking.status === 'confirmed')
  const reserved = stats?.tickets_reserved ?? confirmed.reduce((sum, booking) => sum + booking.seats, 0)
  const attended = stats?.tickets_checked_in ?? confirmed.filter((booking) => booking.checked_in_at).reduce((sum, booking) => sum + booking.seats, 0)
  const totalValue = stats?.gross_booking_value ?? confirmed.reduce((sum, booking) => sum + Number(booking.total_amount || 0), 0)
  const rows = stats?.by_event || events.map((event) => {
    const eventBookings = confirmed.filter((booking) => booking.event.id === event.id)
    return { id: event.id, title: event.title, category: event.category, confirmed_booking_count: eventBookings.length, seats_reserved: eventBookings.reduce((sum, booking) => sum + booking.seats, 0), checked_in_bookings: eventBookings.filter((booking) => booking.checked_in_at).length, tickets_checked_in: eventBookings.filter((booking) => booking.checked_in_at).reduce((sum, booking) => sum + booking.seats, 0) }
  })
  return <section className="analytics-panel"><div className="eyebrow">LIVE EVENT PERFORMANCE</div><h2>Attendance and bookings.</h2><div className="analytics-cards"><article><span>Tickets reserved</span><strong>{reserved}</strong></article><article><span>Tickets checked in</span><strong>{attended}</strong></article><article><span>Attendance rate</span><strong>{reserved ? `${Math.round(attended / reserved * 100)}%` : '0%'}</strong></article><article><span>Confirmed booking value</span><strong>{money(totalValue)}</strong></article></div><div className="analytics-event-list">{rows.map((row) => <article key={row.id}><div><strong>{row.title}</strong><small>{row.category}</small></div><span>{row.confirmed_booking_count} bookings</span><span>{row.tickets_checked_in || 0} / {row.seats_reserved} attended</span></article>)}</div></section>
}
