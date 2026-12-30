import { useEffect, useState } from 'react'
import { api } from './api'

export default function EventReviews({ event, token, canReview }) {
  const [reviews, setReviews] = useState([])
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { api(`/events/${event.id}/reviews/`).then(setReviews).catch(() => setReviews([])) }, [event.id])
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaved(false)
    try {
      const review = await api(`/events/${event.id}/reviews/`, { method: 'POST', token, body: { rating: Number(rating), comment } })
      setReviews((items) => [review, ...items.filter((item) => item.username !== review.username)])
      setSaved(true)
    } catch (err) { setError(err.message) }
  }
  return <section className="event-reviews"><div className="eyebrow">GOOD WORDS FROM THE CROWD</div><h3>Reviews <span>({reviews.length})</span></h3>{reviews.length ? <div className="review-list">{reviews.slice(0, 5).map((review) => <article key={review.id}><strong>{review.username}</strong><span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>{review.comment && <p>{review.comment}</p>}</article>)}</div> : <p className="review-empty">No reviews yet.</p>}{canReview && <form className="review-form" onSubmit={submit}><label>Your rating<select value={rating} onChange={(e) => setRating(e.target.value)}>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} out of 5</option>)}</select></label><label>Your experience<textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength="1200" rows="3" placeholder="What should people know?" /></label>{error && <div className="form-error">{error}</div>}{saved && <p className="review-saved">Your review is saved.</p>}<button className="outline-button">Post review</button></form>}</section>
}
