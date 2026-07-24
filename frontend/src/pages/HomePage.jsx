import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { searchCommunities } from '../api'
import { gradeColor } from '../gradeColor'
import './HomePage.css'

export default function HomePage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const timer = useRef(null)
  const navigate = useNavigate()

  const doSearch = useCallback((q) => {
    if (!q.trim()) { setResults([]); setOpen(false); return }
    searchCommunities(q, 8).then(r => {
      setResults(r)
      setOpen(r.length > 0)
      setActiveIdx(-1)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => doSearch(query), 180)
    return () => clearTimeout(timer.current)
  }, [query, doSearch])

  function pick(id) {
    setOpen(false)
    navigate(`/community/${id}`)
  }

  function handleKey(e) {
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)) }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); pick(results[activeIdx].id) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="home">
      <main className="home-main">
        <div className="home-hero">
          <div className="home-wordmark">SafeNest</div>
          <p className="home-tagline">Community safety data for Tallahassee, FL</p>

          <div className="home-search" role="search">
            <label htmlFor="home-input" className="sr-only">Search communities</label>
            <input
              id="home-input"
              className="home-input"
              type="search"
              placeholder="Search apartments or neighborhoods…"
              value={query}
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls="home-listbox"
              aria-activedescendant={activeIdx >= 0 ? `home-opt-${activeIdx}` : undefined}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={handleKey}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onFocus={() => results.length > 0 && setOpen(true)}
              autoFocus
            />

            {open && (
              <ul id="home-listbox" className="home-dropdown" role="listbox">
                {results.map((r, i) => {
                  const color = gradeColor(r.grade)
                  return (
                    <li
                      key={r.id}
                      id={`home-opt-${i}`}
                      role="option"
                      aria-selected={i === activeIdx}
                      className={`home-option${i === activeIdx ? ' active' : ''}`}
                      onMouseDown={() => pick(r.id)}
                    >
                      <div className="opt-left">
                        <span className="opt-name">{r.name}</span>
                        <span className="opt-kind mono">{r.kind}</span>
                      </div>
                      {r.grade && (
                        <div className="opt-right">
                          <span className="opt-grade" style={{ color }}>{r.grade}</span>
                          {r.score != null && <span className="opt-score mono">{r.score.toFixed(0)}</span>}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <Link to="/map" className="home-map-link mono">or explore the map →</Link>

          <p className="home-hint mono">
            Data: TPD + Leon County CAD calls for service · Not official crime statistics
          </p>
        </div>
      </main>
    </div>
  )
}
