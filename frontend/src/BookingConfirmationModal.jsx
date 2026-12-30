import { ArrowLeft, ArrowRight, CalendarDays, Check, MapPin, Ticket, X } from './icons.jsx'
import EventImage from './EventImage.jsx'

const money = (amount) => Number(amount) === 0 ? 'Free' : `₹${Number(amount).toLocaleString('en-IN')}`
const when = (value) => `${new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', month: 'long', day: 'numeric' })} · ${new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}`

export default function BookingConfirmationModal({ value, onClose, onBookings }) {
  const { booking, event } = value
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <section className="confirmation-modal">
      <button className="modal-back-link" onClick={onClose}><ArrowLeft size={16} /> Back</button>
      <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="confirmation-badge"><Check size={24} /></div>
      <span className="eyebrow">IT’S OFFICIALLY A PLAN</span>
      <h2>You’re going.</h2>
      <p className="confirmation-lede">Your spot is saved. Bring a friend, bring your good mood, bring both.</p>
      <div className="confirmation-event"><div className="confirmation-thumb"><EventImage className="confirmation-event-photo" event={event} alt={event.title} /></div><div><span className="eyebrow">{event.category}</span><h3>{event.title}</h3><p><CalendarDays size={14} /> {when(event.starts_at)}</p><p><MapPin size={14} /> {event.venue}, {event.city}</p></div></div>
      <div className="confirmation-details"><div><span>BOOKING ID</span><strong>{booking.booking_reference || `GTH-${String(booking.id).padStart(6, '0')}`}</strong></div><div><span>{booking.ticket_type_name || "TICKETS"}</span><strong><Ticket size={14} /> {booking.seats}</strong></div><div><span>TOTAL</span><strong>{money(booking.total_amount ?? Number(event.price) * booking.seats)}</strong>{booking.promo_code_used && <small>{booking.promo_code_used} ? saved {money(booking.discount_amount)}</small>}</div><div><span>PAYMENT</span><strong>{booking.payment_status || "not_required"}</strong>{booking.payment_reference && <small>{booking.payment_reference}</small>}</div></div>
      {booking.ticket_qr && <div className="confirmation-qr"><img src={booking.ticket_qr} alt={`QR ticket ${booking.booking_reference}`} /><div><strong>Your entry ticket</strong><span>Show this QR code at the event door.</span></div></div>}
      <div className="confirmation-actions"><button className="outline-button" onClick={onClose}>Keep exploring</button><button className="dark-button" onClick={onBookings}>See my bookings <ArrowRight size={15} /></button></div>
    </section>
  </div>
}
