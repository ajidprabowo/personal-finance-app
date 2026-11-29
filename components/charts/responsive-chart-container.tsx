'use client';

import React from 'react';
import { ResponsiveContainer as RechartsResponsiveContainer } from 'recharts';

type Props = React.ComponentProps<typeof RechartsResponsiveContainer>;

/** Shared sizing boundary for charts. Keep a measurable, shrinkable host in grid/flex cards. */
export function ResponsiveChartContainer({
  children,
  initialDimension = { width: 320, height: 240 },
  onResize,
  style,
  ...props
}: Props) {
  const handleResize: NonNullable<Props['onResize']> = (width, height) => {
    if (process.env.NODE_ENV !== 'production' && (width <= 0 || height <= 0)) {
      console.warn('[chart-layout] Responsive chart measured a non-positive size', { width, height });
    }
    onResize?.(width, height);
  };

  return (
    <RechartsResponsiveContainer
      {...props}
      width="100%"
      height="100%"
      minWidth={1}
      initialDimension={initialDimension}
      onResize={handleResize}
      style={{ minWidth: 1, minHeight: 1, ...style }}
    >
      {children}
    </RechartsResponsiveContainer>
  );
}
