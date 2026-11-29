"use client"

import * as React from "react"
import { Label, Pie, PieChart } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

export const description = "A donut chart with text"

export interface FraudPieSlice {
  category: "fraud" | "legitimate"
  count: number
  fill: string
}

const chartConfig = {
  count: {
    label: "Transactions",
  },
  fraud: {
    label: "Fraud Predicted",
    color: "#2563EB",
  },
  legitimate: {
    label: "Legitimate Predicted",
    color: "#93C5FD",
  },
} satisfies ChartConfig

export function ChartPieDonutText({
  fraudCount = 0,
  legitimateCount = 0,
}: {
  fraudCount?: number
  legitimateCount?: number
}) {
  const chartData = React.useMemo<FraudPieSlice[]>(
    () => [
      { category: "fraud", count: fraudCount, fill: "var(--color-fraud)" },
      {
        category: "legitimate",
        count: legitimateCount,
        fill: "var(--color-legitimate)",
      },
    ],
    [fraudCount, legitimateCount]
  )

  const totalTransactions = React.useMemo(
    () => fraudCount + legitimateCount,
    [fraudCount, legitimateCount]
  )

  const fraudRate =
    totalTransactions > 0
      ? ((fraudCount / totalTransactions) * 100).toFixed(2)
      : "0.00"

  return (
    <Card className="flex flex-col py-0 h-full">
      <CardHeader className="flex flex-col items-stretch border-b p-0! sm:flex-row">
        <div className="flex flex-1 flex-col justify-center gap-1 px-4 pt-4 pb-3 sm:px-6 sm:py-0!">
          <CardTitle>Transaction Distribution</CardTitle>
          <CardDescription>
            Fraud Predicted vs Legitimate Predicted share
          </CardDescription>
        </div>
        <div className="grid grid-cols-2 sm:flex">
          {(["fraud", "legitimate"] as const).map((key) => {
            const val = key === "fraud" ? fraudCount : legitimateCount
            return (
              <div
                key={key}
                className="relative z-30 flex flex-1 flex-col justify-center gap-1 border-t px-4 py-3 text-left even:border-l sm:border-t-0 sm:border-l sm:px-6 sm:py-5"
              >
                <span className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted-foreground">
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: chartConfig[key].color }}
                  />
                  {chartConfig[key].label}
                </span>
                <span className="text-xl leading-none font-bold sm:text-3xl">
                  {val.toLocaleString()}
                </span>
              </div>
            )
          })}
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex items-center justify-center px-2 sm:p-6 pb-0">
        <ChartContainer
          config={chartConfig}
          className="mx-auto aspect-square h-[250px] w-full max-h-[250px]"
        >
          <PieChart>
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent hideLabel />}
            />
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="category"
              innerRadius={60}
              strokeWidth={5}
            >
              <Label
                content={({ viewBox }) => {
                  if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                    return (
                      <text
                        x={viewBox.cx}
                        y={viewBox.cy}
                        textAnchor="middle"
                        dominantBaseline="middle"
                      >
                        <tspan
                          x={viewBox.cx}
                          y={viewBox.cy}
                          className="fill-foreground text-3xl font-bold"
                        >
                          {totalTransactions.toLocaleString()}
                        </tspan>
                        <tspan
                          x={viewBox.cx}
                          y={(viewBox.cy || 0) + 24}
                          className="fill-muted-foreground"
                        >
                          Transactions
                        </tspan>
                      </text>
                    )
                  }
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
      </CardContent>
      <CardFooter className="flex-col gap-1.5 pb-5 text-sm text-center">
        <div className="leading-none font-medium">
          {fraudRate}% Fraud Predicted across {totalTransactions.toLocaleString()} transactions
        </div>
        <div className="leading-none text-muted-foreground">
          Live breakdown from backend predictions
        </div>
      </CardFooter>
    </Card>
  )
}
