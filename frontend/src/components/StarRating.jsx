import './StarRating.css';

export function StarDisplay({ rating, size = 14 }) {
  return (
    <span className="star-display" aria-label={`${rating} out of 5 stars`} style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map(n => (
        <span key={n} className={n <= rating ? 'star-on' : 'star-off'} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

export function StarInput({ value, onChange }) {
  return (
    <fieldset className="star-input" aria-label="Rating">
      <legend className="sr-only">Star rating</legend>
      {[1, 2, 3, 4, 5].map(n => (
        <label key={n} className={`star-label${n <= value ? ' active' : ''}`}>
          <input
            type="radio"
            name="rating"
            value={n}
            className="sr-only"
            checked={value === n}
            onChange={() => onChange(n)}
          />
          <span aria-hidden="true">★</span>
        </label>
      ))}
    </fieldset>
  );
}
