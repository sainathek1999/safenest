import { gradeColor } from '../gradeColor';
import Sparkline from './Sparkline';
import './ScoreCard.css';

export default function ScoreCard({ name, kind, score, grade, breakdown, windowDays, trend }) {
  const color = gradeColor(grade);

  return (
    <div className="score-card">
      <div className="score-card-header">
        <div>
          <h1 className="score-card-name">{name}</h1>
          <span className="score-card-kind">{kind === 'apartment' ? 'Apartment complex' : 'Neighborhood'}</span>
        </div>
        <div className="score-badge" style={{ borderColor: color, color }} aria-label={`Safety score ${score?.toFixed(0)} grade ${grade}`}>
          <span className="score-number">{score != null ? score.toFixed(0) : '–'}</span>
          <span className="score-grade">{grade ?? '–'}</span>
        </div>
      </div>

      {breakdown && (
        <div className="breakdown-row" aria-label="Incident breakdown">
          <Pill label="Violent" count={breakdown.violent} color="#dc2626" />
          <Pill label="Property" count={breakdown.property} color="#ea580c" />
          <Pill label="Quality of life" count={breakdown.qol} color="#ca8a04" />
          <Pill label="Total" count={breakdown.total} color="#64748b" />
        </div>
      )}

      <div className="score-footer">
        {windowDays && (
          <p className="score-window">Based on {windowDays}-day rolling window</p>
        )}
        {trend && trend.length > 1 && (
          <Sparkline data={trend} width={80} height={24} color={gradeColor(grade)} />
        )}
      </div>
    </div>
  );
}

function Pill({ label, count, color }) {
  return (
    <div className="breakdown-pill">
      <span className="pill-dot" style={{ background: color }} aria-hidden="true" />
      <span className="pill-label">{label}</span>
      <span className="pill-count">{count}</span>
    </div>
  );
}
