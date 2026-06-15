import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { PerformanceRecord } from "../types";
import { compactDate } from "../lib/format";

export function TrendChart({ data }: { data: PerformanceRecord[] }) {
  const chartData = data.map((item) => ({
    date: compactDate(item.date),
    CTR: typeof item.ctr === "number" ? Number((item.ctr * 100).toFixed(2)) : null,
    CVR: typeof item.cvr === "number" ? Number((item.cvr * 100).toFixed(2)) : null,
    CPA: item.cpa,
    cost: item.cost
  }));

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 12, right: 18, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis yAxisId="rate" tick={{ fontSize: 12 }} />
          <YAxis yAxisId="cost" orientation="right" tick={{ fontSize: 12 }} />
          <Tooltip formatter={(value, name) => (name === "CPA" ? [`¥${value}`, name] : [`${value}%`, name])} />
          <Legend />
          <Line connectNulls={false} yAxisId="rate" type="monotone" dataKey="CTR" stroke="#0f766e" strokeWidth={2} dot={false} />
          <Line connectNulls={false} yAxisId="rate" type="monotone" dataKey="CVR" stroke="#2563eb" strokeWidth={2} dot={false} />
          <Line connectNulls={false} yAxisId="cost" type="monotone" dataKey="CPA" stroke="#b45309" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
