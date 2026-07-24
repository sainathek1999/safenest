import { gradeColor } from '../gradeColor';
import './NearbyPanel.css';

export default function NearbyPanel({ results, onSelect, onClose }) {
  if (!results || results.length === 0) return null;

  return (
    <aside className="nearby-panel" aria-label="Nearby communities">
      <div className="nearby-header">
        <span className="nearby-title">Communities nearby</span>
        <button className="nearby-close" onClick={onClose} aria-label="Close nearby panel">✕</button>
      </div>
      <ul className="nearby-list">
        {results.map(r => {
          const color = gradeColor(r.grade);
          const dist = r.distance_m < 1000
            ? `${Math.round(r.distance_m)} m`
            : `${(r.distance_m / 1000).toFixed(1)} km`;
          return (
            <li key={r.id} className="nearby-item" onClick={() => onSelect(r.id)} role="button" tabIndex={0}
              onKeyDown={e => e.key === 'Enter' && onSelect(r.id)}>
              <div className="nearby-grade" style={{ color, borderColor: color }}>{r.grade ?? '–'}</div>
              <div className="nearby-info">
                <span className="nearby-name">{r.name}</span>
                <span className="nearby-meta">
                  <span className="nearby-kind">{r.kind}</span>
                  <span className="nearby-dist">{dist} away</span>
                </span>
              </div>
              {r.score != null && (
                <span className="nearby-score" style={{ color }}>{r.score.toFixed(0)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
