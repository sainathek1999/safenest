import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { getCommunity, getNearbyCommunities, searchCommunities } from '../api'
import { gradeColor } from '../gradeColor'
import MiniMap from '../components/MiniMap'
import BreakdownChart from '../components/BreakdownChart'
import TrendChart from '../components/TrendChart'
import Disclaimer from '../components/Disclaimer'
import ReviewsSection from '../components/ReviewsSection'
import NearbyComparison from '../components/NearbyComparison'
import Sparkline from '../components/Sparkline'
import './ReportPage.css'

function ScoreGauge({ score, grade }) {
  const color = gradeColor(grade)
  const pct = score != null ? Math.max(0, Math.min(100, score)) : 0
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    const t = requestAnimationFrame(() => setAnimated(true))
    return () => cancelAnimationFrame(t)
  }, [score])

  return (
    <div className="rp-gauge" aria-label={`Safety score ${score != null ? score.toFixed(1) : 'N/A'} out of 100, grade ${grade ?? 'N/A'}`}>
      <div className="rp-gauge-grade-row">
        <span className="rp-gauge-grade" style={{ color }}>{grade ?? '–'}</span>
        <div className="rp-gauge-score-col">
          <span className="rp-gauge-number mono">{score != null ? score.toFixed(1) : '–'}</span>
          <span className="rp-gauge-denom mono">/ 100</span>
        </div>
      </div>
      <div className="rp-gauge-track" aria-hidden="true">
        <div
          className="rp-gauge-marker"
          style={{
            left: `${animated ? pct : 0}%`,
            borderColor: color,
            transition: animated ? 'left 0.4s cubic-bezier(0.4, 0, 0.2, 1)' : 'none',
          }}
        />
      </div>
      <div className="rp-gauge-axis mono">
        <span>0 — unsafe</span>
        <span>100 — safe</span>
      </div>
    </div>
  )
}

function InlineSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const timer = useRef(null)
  const navigate = useNavigate()

  const doSearch = useCallback((q) => {
    if (!q.trim()) { setResults([]); setOpen(false); return }
    searchCommunities(q, 6).then(r => { setResults(r); setOpen(r.length > 0); setActiveIdx(-1) }).catch(() => {})
  }, [])

  useEffect(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => doSearch(query), 180)
    return () => clearTimeout(timer.current)
  }, [query, doSearch])

  function pick(id) { setOpen(false); setQuery(''); navigate(`/community/${id}`) }

  function handleKey(e) {
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)) }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); pick(results[activeIdx].id) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="rp-search" role="search">
      <label htmlFor="rp-search-input" className="sr-only">Search communities</label>
      <input
        id="rp-search-input"
        className="rp-search-input"
        type="search"
        placeholder="Search another community…"
        value={query}
        autoComplete="off"
        onChange={e => setQuery(e.target.value)}
        onKeyDown={handleKey}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => results.length > 0 && setOpen(true)}
        aria-expanded={open}
        aria-controls="rp-listbox"
        aria-activedescendant={activeIdx >= 0 ? `rp-opt-${activeIdx}` : undefined}
        aria-autocomplete="list"
      />
      {open && (
        <ul id="rp-listbox" className="rp-dropdown" role="listbox">
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`rp-opt-${i}`}
              role="option"
              aria-selected={i === activeIdx}
              className={`rp-option${i === activeIdx ? ' active' : ''}`}
              onMouseDown={() => pick(r.id)}
            >
              <span className="rp-opt-name">{r.name}</span>
              {r.grade && (
                <span className="rp-opt-grade" style={{ color: gradeColor(r.grade) }}>{r.grade}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function ReportPage() {
  const { id } = useParams()
  const [data, setData] = useState(null)
  const [nearby, setNearby] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    setData(null)
    setNearby([])
    getCommunity(Number(id))
      .then(d => {
        setData(d)
        setLoading(false)
        return getNearbyCommunities(d.lat, d.lon, 4000)
      })
      .then(setNearby)
      .catch(e => {
        setError('Community not found.')
        setLoading(false)
      })
  }, [id])

  if (loading) return (
    <div className="rp-shell">
      <ReportNav />
      <div className="rp-loading mono">Loading…</div>
    </div>
  )

  if (error) return (
    <div className="rp-shell">
      <ReportNav />
      <div className="rp-error">{error} <Link to="/">← Search</Link></div>
    </div>
  )

  const color = gradeColor(data.grade)

  return (
    <div className="rp-shell">
      <ReportNav />

      <main className="rp-main">
        {/* ── Hero ── */}
        <section className="rp-hero" style={{ '--grade-color': color }}>
          <div className="rp-hero-inner">
            <div className="rp-hero-left">
              <div className="rp-hero-meta">
                <span className="rp-kind mono">{data.kind === 'apartment' ? 'Apartment complex' : 'Neighborhood'}</span>
                {data.window_days && <span className="rp-window mono">{data.window_days}-day window</span>}
              </div>
              <h1 className="rp-name">{data.name}</h1>
              <ScoreGauge score={data.score} grade={data.grade} />
            </div>
            {data.lat && data.lon && (
              <MiniMap lat={data.lat} lon={data.lon} grade={data.grade} />
            )}
          </div>
        </section>

        <div className="rp-content">
          <Disclaimer text={data.disclaimer} />

          {/* ── Breakdown + Trend ── */}
          <div className="rp-charts-grid">
            <section className="rp-card" aria-labelledby="breakdown-h">
              <h2 id="breakdown-h" className="report-section-label">Incident breakdown</h2>
              <BreakdownChart breakdown={data.breakdown} />
              <div className="breakdown-pills">
                <StatPill label="Violent" value={data.breakdown.violent} color="var(--grade-f)" />
                <StatPill label="Property" value={data.breakdown.property} color="var(--grade-d)" />
                <StatPill label="Quality of life" value={data.breakdown.qol} color="var(--grade-c)" />
              </div>
            </section>

            <section className="rp-card" aria-labelledby="trend-h">
              <h2 id="trend-h" className="report-section-label">12-month trend</h2>
              <TrendChart trend={data.trend} />
              {data.trend && data.trend.length > 1 && (
                <div className="trend-footer mono">
                  <Sparkline data={data.trend} width={72} height={18} color={color} />
                  <span>{data.trend.length} months of data</span>
                </div>
              )}
            </section>
          </div>

          {/* ── Nearby ── */}
          {nearby.length > 1 && (
            <NearbyComparison results={nearby} currentId={Number(id)} />
          )}

          {/* ── Reviews ── */}
          <section className="rp-card" aria-labelledby="reviews-h">
            <h2 id="reviews-h" className="report-section-label">Reviews</h2>
            <ReviewsSection communityId={Number(id)} />
          </section>
        </div>
      </main>

      <footer className="rp-footer mono">
        Data: TPD + Leon County CAD calls for service via CDA TOPS · Not official crime statistics
      </footer>
    </div>
  )
}

function ReportNav() {
  return (
    <nav className="rp-nav" aria-label="Site navigation">
      <Link to="/" className="rp-nav-brand">SafeNest</Link>
      <InlineSearch />
    </nav>
  )
}

function StatPill({ label, value, color }) {
  return (
    <div className="stat-pill">
      <span className="stat-dot" style={{ background: color }} aria-hidden="true" />
      <span className="stat-label">{label}</span>
      <span className="stat-value mono">{value}</span>
    </div>
  )
}
