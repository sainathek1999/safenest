import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { getMapCommunities } from '../api';
import { gradeColor } from '../gradeColor';
import './MapView.css';

const TALLAHASSEE_CENTER = [30.4518, -84.2807];

const PIN_ICON = L.divIcon({
  className: '',
  html: '<div style="width:14px;height:14px;background:#7c3aed;border:3px solid white;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function FlyTo({ target, communities, selectedId }) {
  const map = useMap();

  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lon], 14, { duration: 1 });
    }
  }, [target, map]);

  useEffect(() => {
    if (!selectedId || !communities.length || target) return;
    const c = communities.find(x => x.id === selectedId);
    if (c) map.flyTo([c.lat, c.lon], 15, { duration: 1 });
  }, [selectedId, communities, target, map]);

  return null;
}

export default function MapView({ selectedId, compareId, onSelect, filters, addressPin }) {
  const [communities, setCommunities] = useState([]);

  useEffect(() => {
    getMapCommunities().then(setCommunities).catch(() => {});
  }, []);

  const visible = communities.filter(c =>
    (!filters || filters.grades.includes(c.grade ?? 'F')) &&
    (!filters || filters.kinds.includes(c.kind))
  );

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
      <FlyTo target={addressPin} communities={communities} selectedId={selectedId} />

      {addressPin && (
        <Marker position={[addressPin.lat, addressPin.lon]} icon={PIN_ICON}>
          <Popup>Searched address</Popup>
        </Marker>
      )}

      {visible.map(c => {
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
              <button style={{ marginTop: 6, fontSize: 12, cursor: 'pointer' }} onClick={() => onSelect(c.id)}>
                View details
              </button>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
