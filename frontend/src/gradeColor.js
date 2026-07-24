export function gradeColor(grade) {
  const map = { A: '#16a34a', B: '#65a30d', C: '#ca8a04', D: '#ea580c', F: '#dc2626' };
  return map[grade] ?? '#94a3b8';
}
