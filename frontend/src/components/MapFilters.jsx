import { gradeColor } from '../gradeColor';
import './MapFilters.css';

const GRADES = ['A', 'B', 'C', 'D', 'F'];
const KINDS = ['apartment', 'neighborhood'];

export default function MapFilters({ filters, onChange }) {
  function toggleGrade(g) {
    const next = filters.grades.includes(g)
      ? filters.grades.filter(x => x !== g)
      : [...filters.grades, g];
    onChange({ ...filters, grades: next });
  }

  function toggleKind(k) {
    const next = filters.kinds.includes(k)
      ? filters.kinds.filter(x => x !== k)
      : [...filters.kinds, k];
    onChange({ ...filters, kinds: next });
  }

  function reset() {
    onChange({ grades: [...GRADES], kinds: [...KINDS] });
  }

  const isDefault =
    filters.grades.length === GRADES.length && filters.kinds.length === KINDS.length;

  return (
    <div className="map-filters" role="group" aria-label="Map filters">
      <div className="filter-row">
        <span className="filter-label">Grade</span>
        {GRADES.map(g => (
          <button
            key={g}
            className={`grade-chip${filters.grades.includes(g) ? ' on' : ''}`}
            style={filters.grades.includes(g) ? { background: gradeColor(g), borderColor: gradeColor(g) } : {}}
            onClick={() => toggleGrade(g)}
            aria-pressed={filters.grades.includes(g)}
            aria-label={`Grade ${g}`}
          >
            {g}
          </button>
        ))}
      </div>

      <div className="filter-row">
        <span className="filter-label">Type</span>
        {KINDS.map(k => (
          <button
            key={k}
            className={`kind-chip${filters.kinds.includes(k) ? ' on' : ''}`}
            onClick={() => toggleKind(k)}
            aria-pressed={filters.kinds.includes(k)}
          >
            {k === 'apartment' ? 'Apartments' : 'Neighborhoods'}
          </button>
        ))}
        {!isDefault && (
          <button className="reset-chip" onClick={reset} aria-label="Reset filters">
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

export const DEFAULT_FILTERS = { grades: [...GRADES], kinds: [...KINDS] };
