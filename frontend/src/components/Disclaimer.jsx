import './Disclaimer.css';

export default function Disclaimer({ text }) {
  return (
    <aside className="disclaimer" role="note" aria-label="Data disclaimer">
      <span className="disclaimer-icon" aria-hidden="true">ⓘ</span>
      {text}
    </aside>
  );
}
