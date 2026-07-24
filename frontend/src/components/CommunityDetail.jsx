import { useEffect, useState } from 'react';
import { getCommunity } from '../api';
import ScoreCard from './ScoreCard';
import BreakdownChart from './BreakdownChart';
import TrendChart from './TrendChart';
import Disclaimer from './Disclaimer';
import ReviewsSection from './ReviewsSection';
import './CommunityDetail.css';

export default function CommunityDetail({ communityId, onClose, onCompare, comparingId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getCommunity(communityId)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => { setError('Failed to load community data.'); setLoading(false); });
  }, [communityId]);

  return (
    <aside className="detail-panel" aria-label="Community detail">
      <div className="detail-header">
        <div className="detail-actions">
          {onCompare && !comparingId && (
            <button
              className="compare-btn"
              onClick={() => onCompare(communityId)}
              aria-label="Compare this community"
            >
              Compare
            </button>
          )}
        </div>
        <button
          className="close-btn"
          onClick={onClose}
          aria-label="Close detail panel"
        >
          ✕
        </button>
      </div>

      {loading && <p className="detail-status">Loading…</p>}
      {error && <p className="detail-status detail-error">{error}</p>}

      {data && (
        <div className="detail-body">
          <ScoreCard
            name={data.name}
            kind={data.kind}
            score={data.score}
            grade={data.grade}
            breakdown={data.breakdown}
            windowDays={data.window_days}
            trend={data.trend}
          />

          <section className="chart-section" aria-labelledby="breakdown-heading">
            <h2 id="breakdown-heading" className="section-title">Incident breakdown</h2>
            <BreakdownChart breakdown={data.breakdown} />
          </section>

          <section className="chart-section" aria-labelledby="trend-heading">
            <h2 id="trend-heading" className="section-title">12-month trend</h2>
            <TrendChart trend={data.trend} />
          </section>

          <Disclaimer text={data.disclaimer} />

          <ReviewsSection communityId={communityId} />
        </div>
      )}
    </aside>
  );
}
