import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { getMapCommunities } from '../api';
import { gradeColor } from '../gradeColor';
import './MapView.css';

const TALLAHASSEE_CENTER = [30.4518, -84.2807];

function FlyTo({ communityId, communities }) {
  const map = useMap();
  useEffect(() => {
    if (!communityId || !communities.length) return;
    const c = communities.find(x => x.id === communityId);
    if (c) map.flyTo([c.lat, c.lon], 15, { duration: 1 });
  }, [communityId, communities, map]);
  return null;
}

export default function MapView({ selectedId, compareId, onSelect }) {
  const [communities, setCommunities] = useState([]);

  useEffect(() => {
    getMapCommunities().then(setCommunities).catch(() => {});
  }, []);

  return (
    <MapContainer
      center={TALLAHASSEE_CENTER}
      zoom={12}
      className="map-container"
      aria-label="Tallahassee community safety map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FlyTo communityId={selectedId} communities={communities} />

      {communities.map(c => {
        const color = gradeColor(c.grade);
        const isSelected = c.id === selectedId;
        const isCompare = c.id === compareId;
        const highlighted = isSelected || isCompare;
        return (
          <CircleMarker
            key={c.id}
            center={[c.lat, c.lon]}
            radius={highlighted ? 12 : 8}
            pathOptions={{
              fillColor: color,
              fillOpacity: 0.85,
              color: isSelected ? '#0f172a' : isCompare ? '#7c3aed' : '#ffffff',
              weight: highlighted ? 2.5 : 1.5,
            }}
            eventHandlers={{ click: () => onSelect(c.id) }}
            aria-label={`${c.name} grade ${c.grade ?? 'N/A'}`}
          >
            <Popup>
              <strong>{c.name}</strong><br />
              Grade: <span style={{ color, fontWeight: 700 }}>{c.grade ?? '–'}</span>
              {c.score != null && ` (${c.score.toFixed(0)})`}
              <br />
              <button
                style={{ marginTop: 6, fontSize: 12, cursor: 'pointer' }}
                onClick={() => onSelect(c.id)}
              >
                View details
              </button>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
