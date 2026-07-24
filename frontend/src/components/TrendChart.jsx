import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

export default function TrendChart({ trend }) {
  if (!trend || trend.length === 0) {
    return <p style={{ color: 'var(--muted)', fontSize: 13 }}>No trend data available.</p>;
  }

  const data = trend.map(t => ({ ...t, month: t.month.slice(0, 7) }));

  return (
    <div style={{ width: '100%', height: 200 }} role="img" aria-label="12-month incident trend">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} />
          <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ fontSize: 13, borderRadius: 6 }}
            formatter={(v) => [v, 'Incidents']}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke="#2563eb"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
