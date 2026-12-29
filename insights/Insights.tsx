import { Agents, Workload } from './Agents'
import { Analytics } from './Analytics'
import { Reports } from './Reports'
import type { ViewProps } from './model'
import './insights.css'

const views = { agents: Agents, workload: Workload, analytics: Analytics, reports: Reports }

export function Insights({ mode, query, ...props }: ViewProps & { mode: keyof typeof views }) {
  const View = views[mode]
  return (
    <div className={'pcx pcx-' + mode} key={mode}>
      <View {...props} query={query.trim().toLowerCase()} />
    </div>
  )
}
