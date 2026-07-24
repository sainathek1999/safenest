import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer,
} from 'recharts';

const COLORS = { Violent: '#dc2626', Property: '#ea580c', 'Quality of life': '#ca8a04' };

export default function BreakdownChart({ breakdown }) {
  if (!breakdown) return null;

  const data = [
    { name: 'Violent', value: breakdown.violent },
    { name: 'Property', value: breakdown.property },
    { name: 'Quality of life', value: breakdown.qol },
  ];

  return (
    <div style={{ width: '100%', height: 180 }} role="img" aria-label="Incident category breakdown">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} tickLine={false} />
          <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ fontSize: 13, borderRadius: 6 }}
            formatter={(v) => [v, 'Incidents']}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.name} fill={COLORS[d.name]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
