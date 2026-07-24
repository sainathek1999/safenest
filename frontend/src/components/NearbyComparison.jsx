import { useNavigate } from 'react-router-dom'
import { gradeColor } from '../gradeColor'
import './NearbyComparison.css'

export default function NearbyComparison({ results, currentId }) {
  const navigate = useNavigate()
  const others = results.filter(r => r.id !== currentId).slice(0, 6)
  if (!others.length) return null

  return (
    <section className="nearby-comp" aria-labelledby="nearby-heading">
      <h2 id="nearby-heading" className="report-section-label">Nearby communities</h2>
      <div className="nearby-scroll" role="list">
        {others.map(r => {
          const color = gradeColor(r.grade)
          const dist = r.distance_m < 1000
            ? `${Math.round(r.distance_m)}m`
            : `${(r.distance_m / 1000).toFixed(1)}km`
          return (
            <button
              key={r.id}
              className="nearby-card"
              onClick={() => navigate(`/community/${r.id}`)}
              role="listitem"
              aria-label={`${r.name}, grade ${r.grade}, ${dist} away`}
            >
              <div className="nc-grade" style={{ color, borderColor: color }}>{r.grade ?? '–'}</div>
              <div className="nc-name">{r.name}</div>
              <div className="nc-meta mono">
                <span>{r.kind}</span>
                <span>{dist}</span>
              </div>
              {r.score != null && (
                <div className="nc-score mono" style={{ color }}>{r.score.toFixed(0)}</div>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
