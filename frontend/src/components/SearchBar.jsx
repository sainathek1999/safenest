import { useState, useEffect, useRef, useCallback } from 'react';
import { searchCommunities } from '../api';
import { gradeColor } from '../gradeColor';
import './SearchBar.css';

export default function SearchBar({ onSelect }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef(null);
  const listRef = useRef(null);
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
    clearTimeout(timerId.current);
    timerId.current = setTimeout(() => doSearch(query), 200);
    return () => clearTimeout(timerId.current);
  }, [query, doSearch]);

  function handleKeyDown(e) {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx(i => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      pick(results[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  function pick(community) {
    setQuery(community.name);
    setOpen(false);
    onSelect(community.id);
  }

  return (
    <div className="search-wrap" role="search">
      <label htmlFor="community-search" className="sr-only">Search communities</label>
      <input
        id="community-search"
        ref={inputRef}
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

      {open && (
        <ul
          id="search-listbox"
          ref={listRef}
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
                  <span className="opt-grade" style={{ color: gradeColor(r.grade) }}>
                    {r.grade}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
