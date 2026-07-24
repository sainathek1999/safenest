import { useState } from 'react';
import MapView from './components/MapView';
import SearchBar from './components/SearchBar';
import CommunityDetail from './components/CommunityDetail';
import MapFilters, { DEFAULT_FILTERS } from './components/MapFilters';
import NearbyPanel from './components/NearbyPanel';
import './App.css';

export default function App() {
  const [selectedId, setSelectedId] = useState(null);
  const [compareId, setCompareId] = useState(null);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [addressPin, setAddressPin] = useState(null);
  const [nearbyResults, setNearbyResults] = useState(null);

  function handleSelect(id) {
    setSelectedId(id);
    if (compareId === id) setCompareId(null);
    setNearbyResults(null);
  }

  function handleCompare(id) {
    setCompareId(id === compareId ? null : id);
  }

  function closeMain() {
    setSelectedId(null);
    setCompareId(null);
  }

  function handleAddressSearch({ lat, lon, results }) {
    setAddressPin({ lat, lon });
    setNearbyResults(results);
    setSelectedId(null);
    setCompareId(null);
  }

  function clearAddress() {
    setAddressPin(null);
    setNearbyResults(null);
  }

  const showCompare = selectedId && compareId && selectedId !== compareId;

  return (
    <div className="app">
      <header className="app-header" role="banner">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-icon" aria-hidden="true">🏘</span>
            <span className="brand-name">SafeNest</span>
            <span className="brand-sub">Tallahassee</span>
          </div>
          <SearchBar onSelect={handleSelect} onAddressSearch={handleAddressSearch} />
          {showCompare && (
            <div className="compare-badge" aria-live="polite">
              Comparing 2 communities
              <button className="compare-clear" onClick={() => setCompareId(null)} aria-label="Stop comparing">✕</button>
            </div>
          )}
        </div>
      </header>

      <main className="app-main" role="main">
        <div className={`map-area${selectedId ? ' with-panel' : ''}${showCompare ? ' with-compare' : ''}`}>
          <MapView
            selectedId={selectedId}
            compareId={compareId}
            onSelect={handleSelect}
            filters={filters}
            addressPin={addressPin}
          />
          <MapFilters filters={filters} onChange={setFilters} />
          {nearbyResults && (
            <NearbyPanel
              results={nearbyResults}
              onSelect={handleSelect}
              onClose={clearAddress}
            />
          )}
        </div>

        {selectedId && (
          <div className={`panels${showCompare ? ' dual' : ''}`}>
            <CommunityDetail
              communityId={selectedId}
              onClose={closeMain}
              onCompare={handleCompare}
              comparingId={compareId}
            />
            {showCompare && (
              <CommunityDetail
                communityId={compareId}
                onClose={() => setCompareId(null)}
                comparingId={compareId}
              />
            )}
          </div>
        )}
      </main>

      <footer className="app-footer" role="contentinfo">
        <p>
          Data: City of Tallahassee / Leon County CAD calls for service via{' '}
          <a href="https://cotinter.leoncountyfl.gov/cotinter/rest/services/Vector/COT_InterTOPS_D_WM/MapServer/2"
            target="_blank" rel="noopener noreferrer">CDA TOPS</a>. Not official crime statistics.
        </p>
      </footer>
    </div>
  );
}
