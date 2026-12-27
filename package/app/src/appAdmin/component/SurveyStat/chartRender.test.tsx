import React from 'react'
import { render, waitFor } from '@testing-library/react'

import { DistributionBarChart, PieGridChart } from './chartComponents'

// jsdom has no layout, so give the chart a fixed size to make it draw
jest.mock('recharts', () => ({
  ...jest.requireActual('recharts'),
  ResponsiveContainer: ({
    children,
  }: {
    children: React.ReactElement<{ width: number; height: number }>
  }) => React.cloneElement(children, { width: 600, height: 300 }),
}))

const slices = [
  { name: 'Yes', value: 3, fill: '#111111' },
  { name: 'No', value: 1, fill: '#222222' },
]

describe('stats charts rendering', () => {
  it('draws a bar per datum in its own colour', async () => {
    const { container } = render(
      <DistributionBarChart
        data={slices}
        dataKey="value"
        config={{}}
        valueMode="count"
      />,
    )

    await waitFor(() =>
      expect(
        Array.from(container.querySelectorAll('.recharts-rectangle')).map(
          (bar) => bar.getAttribute('fill'),
        ),
      ).toEqual(['#111111', '#222222']),
    )
  })

  it('draws a pie slice per datum in its own colour', async () => {
    const { container } = render(
      <PieGridChart cells={[{ key: 'a', caption: 'A', slices }]} />,
    )

    await waitFor(() =>
      expect(
        Array.from(container.querySelectorAll('.recharts-sector')).map(
          (sector) => sector.getAttribute('fill'),
        ),
      ).toEqual(['#111111', '#222222']),
    )
  })
})
