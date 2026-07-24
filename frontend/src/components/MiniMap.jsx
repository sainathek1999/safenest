import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet'
import { gradeColor } from '../gradeColor'
import './MiniMap.css'

export default function MiniMap({ lat, lon, grade }) {
  const color = gradeColor(grade)
  return (
    <div className="mini-map-wrap" aria-label="Community location map">
      <MapContainer
        center={[lat, lon]}
        zoom={14}
        className="mini-map"
        zoomControl={false}
        scrollWheelZoom={false}
        dragging={false}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <CircleMarker
          center={[lat, lon]}
          radius={10}
          pathOptions={{ fillColor: color, fillOpacity: 0.9, color: '#fff', weight: 2 }}
        />
      </MapContainer>
    </div>
  )
}
