"use client"

import * as React from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

export const description = "An interactive bar chart"

export interface FraudChartPoint {
  date: string
  fraud: number
  legitimate: number
}

const chartConfig = {
  views: {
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

export function ChartBarInteractive({
  chartData = [],
}: {
  chartData?: FraudChartPoint[]
}) {
  const total = React.useMemo(
    () => ({
      fraud: chartData.reduce((acc, curr) => acc + curr.fraud, 0),
      legitimate: chartData.reduce((acc, curr) => acc + curr.legitimate, 0),
    }),
    [chartData]
  )

  return (
    <Card className="flex flex-col py-0 h-full">
      <CardHeader className="flex flex-col items-stretch border-b p-0! sm:flex-row">
        <div className="flex flex-1 flex-col justify-center gap-1 px-4 pt-4 pb-3 sm:px-6 sm:py-0!">
          <CardTitle>Transaction Predictions</CardTitle>
          <CardDescription>
            Showing Fraud Predicted and Legitimate Predicted transactions
          </CardDescription>
        </div>
        <div className="grid grid-cols-2 sm:flex">
          {(["fraud", "legitimate"] as const).map((chart) => (
            <div
              key={chart}
              className="relative z-30 flex flex-1 flex-col justify-center gap-1 border-t px-4 py-3 text-left even:border-l sm:border-t-0 sm:border-l sm:px-6 sm:py-5"
            >
              <span className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted-foreground">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: chartConfig[chart].color }}
                />
                {chartConfig[chart].label}
              </span>
              <span className="text-xl leading-none font-bold sm:text-3xl">
                {total[chart].toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </CardHeader>
      <CardContent className="flex-1 px-2 sm:p-6">
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-[250px] w-full"
        >
          <BarChart
            accessibilityLayer
            data={chartData}
            barGap={8}
            margin={{
              left: 12,
              right: 12,
            }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={(value) => {
                const date = new Date(`${value}T00:00:00`)
                return isNaN(date.getTime())
                  ? value
                  : date.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
              }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  className="w-[180px]"
                  nameKey="views"
                  labelFormatter={(value) => {
                    const date = new Date(`${value}T00:00:00`)
                    return isNaN(date.getTime())
                      ? String(value)
                      : date.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                  }}
                />
              }
            />
            <Bar
              dataKey="fraud"
              fill="var(--color-fraud)"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
            <Bar
              dataKey="legitimate"
              fill="var(--color-legitimate)"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
