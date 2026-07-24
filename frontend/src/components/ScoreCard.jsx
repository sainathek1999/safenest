import { useEffect, useRef, useState } from 'react';
import { gradeColor } from '../gradeColor';
import Sparkline from './Sparkline';
import './ScoreCard.css';

function ScoreGauge({ score, grade }) {
  const color = gradeColor(grade);
  const pct = score != null ? Math.max(0, Math.min(100, score)) : 0;
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const t = requestAnimationFrame(() => setAnimated(true));
    return () => cancelAnimationFrame(t);
  }, [score]);

  return (
    <div className="gauge" role="img" aria-label={`Safety score ${score != null ? score.toFixed(0) : 'N/A'}, grade ${grade ?? 'N/A'}`}>
      <div className="gauge-grade-row">
        <span className="gauge-grade" style={{ color }}>{grade ?? '–'}</span>
        <span className="gauge-score mono">{score != null ? score.toFixed(1) : '–'}<span className="gauge-denom"> / 100</span></span>
      </div>
      <div className="gauge-track" aria-hidden="true">
        <div
          className="gauge-marker"
          style={{
            left: `${animated ? pct : 0}%`,
            borderColor: color,
            transition: animated ? 'left 0.35s cubic-bezier(0.4, 0, 0.2, 1)' : 'none',
          }}
        />
      </div>
      <div className="gauge-axis" aria-hidden="true">
        <span className="mono">0</span>
        <span className="gauge-axis-label">safety score</span>
        <span className="mono">100</span>
      </div>
    </div>
  );
}

export default function ScoreCard({ name, kind, score, grade, breakdown, windowDays, trend }) {
  const color = gradeColor(grade);

  return (
    <div className="score-card" style={{ '--grade-color': color }}>
      <div className="score-card-top">
        <div className="score-card-meta">
          <span className="score-card-kind">{kind === 'apartment' ? 'Apartment' : 'Neighborhood'}</span>
          {windowDays && <span className="score-card-window mono">{windowDays}d window</span>}
        </div>
        <h1 className="score-card-name">{name}</h1>
      </div>

      <ScoreGauge score={score} grade={grade} />

      {breakdown && (
        <div className="breakdown-row" aria-label="Incident breakdown">
          <Pill label="Violent" count={breakdown.violent} color="var(--grade-f)" />
          <Pill label="Property" count={breakdown.property} color="var(--grade-d)" />
          <Pill label="Quality of life" count={breakdown.qol} color="var(--grade-c)" />
          <Pill label="Total" count={breakdown.total} color="var(--dim)" />
        </div>
      )}

      {trend && trend.length > 1 && (
        <div className="score-sparkline-row">
          <span className="score-sparkline-label mono">12mo trend</span>
          <Sparkline data={trend} width={96} height={22} color={color} />
        </div>
      )}
    </div>
  );
}

function Pill({ label, count, color }) {
  return (
    <div className="breakdown-pill">
      <span className="pill-dot" style={{ background: color }} aria-hidden="true" />
      <span className="pill-label">{label}</span>
      <span className="pill-count mono">{count}</span>
    </div>
  );
}
