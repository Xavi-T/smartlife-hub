"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import type { PatientGroup } from "@/types/nutrition";
import { formatDateVN } from "@/lib/nutritionHelpers";

export interface GrowthPoint {
  id: string;
  visit_date: string;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  age_months?: number | null;
}

interface NutritionGrowthChartProps {
  visits: GrowthPoint[];
  patientGroup: PatientGroup;
  compact?: boolean;
}

export function NutritionGrowthChart({
  visits,
  patientGroup,
  compact = false,
}: NutritionGrowthChartProps) {
  const sorted = [...visits]
    .sort(
      (a, b) =>
        new Date(a.visit_date).getTime() - new Date(b.visit_date).getTime(),
    )
    .filter((v) => v.weight_kg !== null || v.height_cm !== null);

  if (sorted.length < 2) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-5 text-center text-sm text-gray-500">
        Cần ít nhất 2 lần khám có chỉ số cân nặng/chiều cao để vẽ biểu đồ diễn
        tiến.
      </div>
    );
  }

  const chartData = sorted.map((v, idx) => ({
    label: formatDateVN(v.visit_date),
    visitIndex: `Lần ${idx + 1}`,
    weight: v.weight_kg !== null ? Number(v.weight_kg) : null,
    height: v.height_cm !== null ? Number(v.height_cm) : null,
    bmi: v.bmi !== null ? Number(v.bmi) : null,
  }));

  const isChild = patientGroup === "child";
  const hasHeight = chartData.some((d) => d.height !== null);
  const hasBmi = chartData.some((d) => d.bmi !== null);
  const chartHeight = compact ? 220 : 270;

  return (
    <div className="w-full" style={{ height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#4b5563" }}
            tickMargin={8}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 12, fill: "#059669" }}
            width={44}
            domain={["auto", "auto"]}
            unit=" kg"
          />
          {(isChild ? hasHeight : hasBmi) && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 12, fill: "#2563eb" }}
              width={48}
              domain={["auto", "auto"]}
              unit={isChild ? " cm" : ""}
            />
          )}
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #e5e7eb",
              boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
              fontSize: 13,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="weight"
            name="Cân nặng (kg)"
            stroke="#059669"
            strokeWidth={2.5}
            dot={{ r: 4, fill: "#059669" }}
            activeDot={{ r: 6 }}
            connectNulls
          />
          {isChild && hasHeight && (
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="height"
              name="Chiều cao (cm)"
              stroke="#2563eb"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#2563eb" }}
              activeDot={{ r: 6 }}
              connectNulls
            />
          )}
          {!isChild && hasBmi && (
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="bmi"
              name="BMI"
              stroke="#2563eb"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#2563eb" }}
              activeDot={{ r: 6 }}
              connectNulls
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
