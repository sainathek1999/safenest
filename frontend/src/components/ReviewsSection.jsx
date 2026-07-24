import { useEffect, useState } from 'react';
import { getReviews, postReview } from '../api';
import { StarDisplay, StarInput } from './StarRating';
import './ReviewsSection.css';

export default function ReviewsSection({ communityId }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    setLoading(true);
    getReviews(communityId)
      .then(r => { setReviews(r); setLoading(false); })
      .catch(() => setLoading(false));
  }, [communityId]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!rating) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const review = await postReview(communityId, {
        rating,
        body: body.trim() || null,
        author_name: authorName.trim() || null,
      });
      setReviews(prev => [review, ...prev]);
      setBody('');
      setAuthorName('');
      setRating(5);
      setShowForm(false);
    } catch {
      setSubmitError('Failed to submit review. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <section className="reviews-section" aria-labelledby="reviews-heading">
      <div className="reviews-header">
        <h2 id="reviews-heading" className="section-title">
          Reviews
          {avgRating && (
            <span className="avg-rating">
              <StarDisplay rating={Math.round(avgRating)} size={13} />
              {avgRating} ({reviews.length})
            </span>
          )}
        </h2>
        <button
          className="write-review-btn"
          onClick={() => setShowForm(v => !v)}
          aria-expanded={showForm}
        >
          {showForm ? 'Cancel' : 'Write a review'}
        </button>
      </div>

      {showForm && (
        <form className="review-form" onSubmit={handleSubmit} aria-label="Review form">
          <div className="form-field">
            <label className="form-label">Rating *</label>
            <StarInput value={rating} onChange={setRating} />
          </div>
          <div className="form-field">
            <label htmlFor="review-name" className="form-label">Name (optional)</label>
            <input
              id="review-name"
              className="form-input"
              type="text"
              maxLength={80}
              placeholder="Anonymous"
              value={authorName}
              onChange={e => setAuthorName(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="review-body" className="form-label">Comments (optional)</label>
            <textarea
              id="review-body"
              className="form-textarea"
              maxLength={2000}
              rows={3}
              placeholder="Share your experience…"
              value={body}
              onChange={e => setBody(e.target.value)}
            />
          </div>
          {submitError && <p className="form-error" role="alert">{submitError}</p>}
          <button className="submit-btn" type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit review'}
          </button>
        </form>
      )}

      {loading && <p className="reviews-empty">Loading…</p>}

      {!loading && reviews.length === 0 && (
        <p className="reviews-empty">No reviews yet. Be the first!</p>
      )}

      <ul className="review-list" aria-label="Community reviews">
        {reviews.map(r => (
          <li key={r.id} className="review-item">
            <div className="review-meta">
              <StarDisplay rating={r.rating} size={13} />
              <span className="review-author">{r.author_name || 'Anonymous'}</span>
              <span className="review-date">
                {new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>
            {r.body && <p className="review-body">{r.body}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
