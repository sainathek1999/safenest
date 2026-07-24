import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import MapView from '../components/MapView'
import MapFilters, { DEFAULT_FILTERS } from '../components/MapFilters'
import NearbyPanel from '../components/NearbyPanel'
import { geocodeAddress, getNearbyCommunities, searchCommunities } from '../api'
import { gradeColor } from '../gradeColor'
import './MapPage.css'

function MapSearchBar({ onSelectCommunity, onAddressSearch }) {
  const [mode, setMode] = useState('community')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const [geocoding, setGeocoding] = useState(false)
  const [geoError, setGeoError] = useState(null)
  const timer = useState(null)

  function doSearch(q) {
    if (!q.trim()) { setResults([]); setOpen(false); return }
    searchCommunities(q).then(r => { setResults(r); setOpen(r.length > 0); setActiveIdx(-1) }).catch(() => {})
  }

  function handleChange(e) {
    const q = e.target.value
    setQuery(q)
    if (mode === 'community') {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => doSearch(q), 180)
    }
  }

  async function handleAddressGo(e) {
    e.preventDefault()
    if (!query.trim()) return
    setGeocoding(true); setGeoError(null)
    try {
      const loc = await geocodeAddress(query)
      if (!loc) { setGeoError('Address not found.'); return }
      const nearby = await getNearbyCommunities(parseFloat(loc.lat), parseFloat(loc.lon))
      onAddressSearch({ lat: parseFloat(loc.lat), lon: parseFloat(loc.lon), results: nearby })
      setOpen(false)
    } catch { setGeoError('Search failed.') }
    finally { setGeocoding(false) }
  }

  function pick(id) { setQuery(''); setOpen(false); onSelectCommunity(id) }

  function handleKey(e) {
    if (!open) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)) }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); pick(results[activeIdx].id) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="map-searchbar" role="search">
      <div className="msb-modes">
        <button className={`msb-mode${mode === 'community' ? ' on' : ''}`} onClick={() => { setMode('community'); setQuery(''); setGeoError(null) }}>Community</button>
        <button className={`msb-mode${mode === 'address' ? ' on' : ''}`} onClick={() => { setMode('address'); setQuery(''); setResults([]); setOpen(false); setGeoError(null) }}>Near address</button>
      </div>

      {mode === 'community' ? (
        <div className="msb-input-wrap">
          <label htmlFor="map-search" className="sr-only">Search communities</label>
          <input id="map-search" className="msb-input" type="search" placeholder="Search communities…"
            value={query} autoComplete="off"
            onChange={handleChange} onKeyDown={handleKey}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onFocus={() => results.length > 0 && setOpen(true)}
            aria-expanded={open} aria-controls="msb-listbox"
          />
          {open && (
            <ul id="msb-listbox" className="msb-dropdown" role="listbox">
              {results.map((r, i) => (
                <li key={r.id} id={`msb-opt-${i}`} role="option" aria-selected={i === activeIdx}
                  className={`msb-option${i === activeIdx ? ' active' : ''}`}
                  onMouseDown={() => pick(r.id)}>
                  <span className="msb-name">{r.name}</span>
                  {r.grade && <span className="msb-grade" style={{ color: gradeColor(r.grade) }}>{r.grade}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <form className="msb-addr-form" onSubmit={handleAddressGo}>
          <label htmlFor="map-addr" className="sr-only">Address</label>
          <input id="map-addr" className="msb-input" type="search" placeholder="Enter a Tallahassee address…"
            value={query} onChange={e => setQuery(e.target.value)} />
          <button className="msb-go" type="submit" disabled={geocoding}>{geocoding ? '…' : '→'}</button>
        </form>
      )}
      {geoError && <p className="msb-error mono" role="alert">{geoError}</p>}
    </div>
  )
}

export default function MapPage() {
  const [selectedId, setSelectedId] = useState(null)
  const [compareId, setCompareId] = useState(null)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [addressPin, setAddressPin] = useState(null)
  const [nearbyResults, setNearbyResults] = useState(null)
  const navigate = useNavigate()

  function handleSelect(id) { setSelectedId(id); if (compareId === id) setCompareId(null); setNearbyResults(null) }
  function handleAddressSearch({ lat, lon, results }) { setAddressPin({ lat, lon }); setNearbyResults(results); setSelectedId(null); setCompareId(null) }
  function clearAddress() { setAddressPin(null); setNearbyResults(null) }

  return (
    <div className="map-page">
      <nav className="map-nav">
        <Link to="/" className="map-nav-brand">SafeNest</Link>
        <MapSearchBar onSelectCommunity={handleSelect} onAddressSearch={handleAddressSearch} />
        {selectedId && (
          <button className="map-nav-report" onClick={() => navigate(`/community/${selectedId}`)}>
            View report →
          </button>
        )}
        {selectedId && compareId && selectedId !== compareId && (
          <span className="map-compare-badge mono">
            Comparing 2
            <button className="map-compare-clear" onClick={() => setCompareId(null)} aria-label="Stop comparing">✕</button>
          </span>
        )}
      </nav>

      <div className="map-body">
        <div className="map-area-full">
          <MapView
            selectedId={selectedId}
            compareId={compareId}
            onSelect={handleSelect}
            filters={filters}
            addressPin={addressPin}
          />
          <MapFilters filters={filters} onChange={setFilters} />
          {nearbyResults && (
            <NearbyPanel results={nearbyResults} onSelect={handleSelect} onClose={clearAddress} />
          )}
        </div>

        {selectedId && (
          <MapDetailStrip
            communityId={selectedId}
            compareId={compareId}
            onCompare={id => setCompareId(id === compareId ? null : id)}
            onClose={() => { setSelectedId(null); setCompareId(null) }}
            navigate={navigate}
          />
        )}
      </div>
    </div>
  )
}

import { useEffect } from 'react'
import { getCommunity } from '../api'

function MapDetailStrip({ communityId, compareId, onCompare, onClose, navigate }) {
  const [data, setData] = useState(null)

  useEffect(() => {
    setData(null)
    getCommunity(communityId).then(setData).catch(() => {})
  }, [communityId])

  if (!data) return null
  const color = gradeColor(data.grade)

  return (
    <div className="map-strip" style={{ '--grade-color': color }}>
      <div className="strip-header">
        <div>
          <span className="strip-kind mono">{data.kind}</span>
          <div className="strip-name">{data.name}</div>
        </div>
        <div className="strip-actions">
          <button className="strip-btn" onClick={() => navigate(`/community/${communityId}`)}>Full report</button>
          {!compareId && <button className="strip-btn" onClick={() => onCompare(communityId)}>Compare</button>}
          <button className="strip-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
      </div>
      <div className="strip-score-row">
        <span className="strip-grade" style={{ color }}>{data.grade ?? '–'}</span>
        <span className="strip-num mono">{data.score != null ? data.score.toFixed(0) : '–'}</span>
        <div className="strip-pills">
          <span className="strip-pill" style={{ color: 'var(--grade-f)' }}>{data.breakdown?.violent} violent</span>
          <span className="strip-pill" style={{ color: 'var(--grade-d)' }}>{data.breakdown?.property} property</span>
          <span className="strip-pill" style={{ color: 'var(--grade-c)' }}>{data.breakdown?.qol} qol</span>
        </div>
      </div>
      <p className="strip-disclaimer mono">{data.disclaimer}</p>
    </div>
  )
}
