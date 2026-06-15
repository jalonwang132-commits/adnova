import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { compactDate } from "../lib/format";

interface SparklineProps {
  dates: string[];
  values: Array<number | null>;
  color?: string;
  formatter?: (value: number) => string;
}

export function Sparkline({ dates, values, color = "#0f766e", formatter = (value) => String(value) }: SparklineProps) {
  const validCount = values.filter((value) => typeof value === "number" && Number.isFinite(value)).length;
  const data = dates.map((date, index) => ({
    date: compactDate(date),
    value: values[index] ?? null
  }));

  if (validCount < 3) {
    return (
      <div className="flex h-12 w-32 items-center justify-center rounded-md bg-field text-xs font-semibold text-slate-400">
        样本不足
      </div>
    );
  }

  return (
    <div className="h-12 w-32">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 4, right: 6, left: 6, bottom: 4 }}>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Tooltip
            cursor={{ stroke: "#cbd5e1", strokeWidth: 1 }}
            formatter={(value) => [formatter(Number(value)), ""]}
            labelFormatter={(label) => `日期 ${label}`}
            contentStyle={{ borderRadius: 8, borderColor: "#d9e2ec", fontSize: 12 }}
          />
          <Line connectNulls={false} type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
