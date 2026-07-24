import { useState, useEffect, useRef, useCallback } from 'react';
import { searchCommunities, geocodeAddress, getNearbyCommunities } from '../api';
import { gradeColor } from '../gradeColor';
import './SearchBar.css';

export default function SearchBar({ onSelect, onAddressSearch }) {
  const [mode, setMode] = useState('community'); // 'community' | 'address'
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [geocoding, setGeocoding] = useState(false);
  const [geoError, setGeoError] = useState(null);
  const timerId = useRef(null);

  const doSearch = useCallback((q) => {
    if (!q.trim()) { setResults([]); setOpen(false); return; }
    searchCommunities(q).then(r => {
      setResults(r);
      setOpen(r.length > 0);
      setActiveIdx(-1);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode !== 'community') return;
    clearTimeout(timerId.current);
    timerId.current = setTimeout(() => doSearch(query), 200);
    return () => clearTimeout(timerId.current);
  }, [query, mode, doSearch]);

  useEffect(() => {
    setQuery('');
    setResults([]);
    setOpen(false);
    setGeoError(null);
  }, [mode]);

  async function handleAddressSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setGeocoding(true);
    setGeoError(null);
    try {
      const loc = await geocodeAddress(query);
      if (!loc) { setGeoError('Address not found in Tallahassee area.'); return; }
      const nearby = await getNearbyCommunities(parseFloat(loc.lat), parseFloat(loc.lon));
      onAddressSearch({ lat: parseFloat(loc.lat), lon: parseFloat(loc.lon), results: nearby });
      setOpen(false);
    } catch {
      setGeoError('Search failed. Try again.');
    } finally {
      setGeocoding(false);
    }
  }

  function handleKeyDown(e) {
    if (!open || mode !== 'community') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)); }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); pick(results[activeIdx]); }
    else if (e.key === 'Escape') setOpen(false);
  }

  function pick(community) {
    setQuery(community.name);
    setOpen(false);
    onSelect(community.id);
  }

  return (
    <div className="search-wrap" role="search">
      <div className="mode-toggle" role="group" aria-label="Search mode">
        <button
          className={`mode-btn${mode === 'community' ? ' active' : ''}`}
          onClick={() => setMode('community')}
          aria-pressed={mode === 'community'}
        >
          Community
        </button>
        <button
          className={`mode-btn${mode === 'address' ? ' active' : ''}`}
          onClick={() => setMode('address')}
          aria-pressed={mode === 'address'}
        >
          Near address
        </button>
      </div>

      <div className="search-input-row">
        {mode === 'community' ? (
          <>
            <label htmlFor="community-search" className="sr-only">Search communities</label>
            <input
              id="community-search"
              className="search-input"
              type="search"
              placeholder="Search apartments or neighborhoods…"
              value={query}
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls="search-listbox"
              aria-activedescendant={activeIdx >= 0 ? `search-opt-${activeIdx}` : undefined}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onFocus={() => results.length > 0 && setOpen(true)}
            />
          </>
        ) : (
          <form className="address-form" onSubmit={handleAddressSearch} role="search">
            <label htmlFor="address-search" className="sr-only">Search by address</label>
            <input
              id="address-search"
              className="search-input"
              type="search"
              placeholder="Enter an address in Tallahassee…"
              value={query}
              autoComplete="off"
              onChange={e => setQuery(e.target.value)}
            />
            <button className="address-go-btn" type="submit" disabled={geocoding} aria-label="Search">
              {geocoding ? '…' : '→'}
            </button>
          </form>
        )}
      </div>

      {geoError && <p className="geo-error" role="alert">{geoError}</p>}

      {open && mode === 'community' && (
        <ul
          id="search-listbox"
          className="search-dropdown"
          role="listbox"
          aria-label="Community suggestions"
        >
          {results.map((r, i) => (
            <li
              key={r.id}
              id={`search-opt-${i}`}
              role="option"
              aria-selected={i === activeIdx}
              className={`search-option${i === activeIdx ? ' active' : ''}`}
              onMouseDown={() => pick(r)}
            >
              <span className="opt-name">{r.name}</span>
              <span className="opt-meta">
                <span className="opt-kind">{r.kind}</span>
                {r.grade && (
                  <span className="opt-grade" style={{ color: gradeColor(r.grade) }}>{r.grade}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
