export function gradeColor(grade) {
  const map = { A: '#059669', B: '#16A34A', C: '#D97706', D: '#EA580C', F: '#DC2626' };
  return map[grade] ?? '#94A3B8';
}
