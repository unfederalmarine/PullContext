// This file is embedded in the offline report. Treat all activity strings as text.
function activityView(tab, activity, commits) {
  'use strict'
  const { runs, pulls, releases } = activity
  const pullById = new Map(pulls.map(pr => [pr.number, pr]))
  const prName = id => '#' + id + (pullById.has(id) ? ' · ' + pullById.get(id).title : '')
  const root = element('div', 'activity-views')
  const dates = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const date = time => time == null ? 'Date unavailable' : dates.format(time) + ' UTC'
  const hour = h => String(h).padStart(2, '0') + ':00'

  function element(tag, className, ...children) {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...children)
    return node
  }
  const div = (name, ...children) => element('div', name, ...children)
  const note = text => element('p', 'av-note', text)
  const badge = (text, state) => element('span', 'av-badge av-' + state, text)

  function duration(ms) {
    if (ms < 1000) return ms === 0 ? '0s' : 'under 1s'
    const seconds = Math.floor(ms / 1000)
    if (seconds < 60) return seconds + 's'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return minutes + 'm ' + seconds % 60 + 's'
    const hours = Math.floor(minutes / 60)
    return hours < 24 ? hours + 'h ' + minutes % 60 + 'm' : Math.floor(hours / 24) + 'd ' + hours % 24 + 'h'
  }

  function section(title, description, highlight = false) {
    const panel = element('section', 'card av-panel' + (highlight ? ' av-highlight' : ''),
      element('h2', '', title), note(description))
    root.append(panel)
    return panel
  }

  function chooser(label, names, change) {
    const input = element('select')
    input.setAttribute('aria-label', label)
    for (const name of names) input.append(element('option', '', name))
    input.addEventListener('change', () => change(input.selectedIndex))
    return input
  }

  // Keep navigation local to this panel and avoid rendering large imports at once.
  function history(title, filters, itemView) {
    const list = div('av-list')
    const count = element('span', 'av-count')
    count.setAttribute('role', 'status')
    const more = element('button', 'av-more', 'Show more')
    more.type = 'button'
    let rows, next
    function showBatch() {
      const end = Math.min(next + 10, rows.length)
      while (next < end) list.append(itemView(rows[next++]))
      count.textContent = rows.length ? next + ' of ' + rows.length : 'No matching records'
      more.hidden = next === rows.length
    }
    more.addEventListener('click', showBatch)
    function choose(index) {
      list.replaceChildren()
      rows = filters[index][1]
      next = 0
      showBatch()
    }
    const filter = chooser('Filter ' + title.toLowerCase(), filters.map(f => f[0]), choose)
    root.append(element('section', 'card av-panel',
      div('av-line', element('h2', '', title), div('av-controls', count, filter)), list, more))
    choose(0)
  }

  function checks(items, steps = false) {
    if (!items.length) return note(steps ? 'No steps recorded' : 'No checks recorded')
    const list = element('ol', 'av-checks')
    items.forEach(({ name, status }, index) => {
      const label = status[0].toUpperCase() + status.slice(1)
      list.append(element('li', '', (steps ? index + 1 + '. ' : '') + name, badge(label, status)))
    })
    return list
  }

  function agents() {
    const panel = section('Agent workload', 'Run starts by hour across the snapshot, in UTC. Darker squares mean more starts.', true)
    const groups = new Map()
    const latest = [...runs].sort((a, b) => b.startedAt - a.startedAt)
    for (const run of latest) {
      if (!groups.has(run.agent)) groups.set(run.agent, [])
      groups.get(run.agent).push(run)
    }
    const ranked = [...groups].sort((a, b) => b[1].length - a[1].length)
    const bins = ranked.map(([, records]) => {
      const starts = Array(24).fill(0)
      for (const run of records) starts[new Date(run.startedAt).getUTCHours()]++
      return starts
    })
    const max = bins.reduce((n, starts) => Math.max(n, ...starts), 1)
    ranked.forEach(([agent, records], index) => {
      const starts = bins[index]
      const peak = Math.max(...starts)
      const busy = starts.flatMap((n, h) => n === peak ? [hour(h)] : [])
      const waits = records.filter(r => r.queuedAt != null).map(r => r.startedAt - r.queuedAt)
      const wait = waits.length ? duration(waits.reduce((sum, n) => sum + n, 0) / waits.length) : 'Unknown'
      const chart = div('av-hours')
      starts.forEach((n, h) => {
        const cell = element('span')
        cell.title = hour(h) + ' UTC · ' + n + (n === 1 ? ' start' : ' starts')
        cell.style.opacity = n ? .24 + .76 * n / max : .07
        chart.append(cell)
      })
      chart.setAttribute('role', 'img')
      chart.setAttribute('aria-label', [...chart.children].filter((_, h) => starts[h]).map(c => c.title).join(', '))
      panel.append(div('av-agent', div('', element('strong', '', agent),
        note(records.length + (records.length === 1 ? ' run' : ' runs'))),
        div('', chart, note('Peak ' + busy[0] + (busy.length > 1 ? ' · ' + busy.length + ' hours tied' : ''))),
        div('av-wait', 'Average wait', element('strong', '', wait))))
    })
    history('Agent runs', [['All agents', latest], ...ranked],
      run => element('article', '', element('strong', '', run.agent),
        note(date(run.startedAt) + (run.queuedAt == null ? '' : ' · Waited ' + duration(run.startedAt - run.queuedAt))),
        run.pr == null ? '' : note(prName(run.pr)), checks(run.steps, true)))
  }

  function reviews() {
    const byId = new Map(commits.map(c => [c.id, c.subject]))
    const open = pulls.filter(p => p.state === 'open').sort((a, b) => a.openedAt - b.openedAt)
    const ready = p => p.review === 'approved' && p.checks.length > 0 && p.checks.every(c => c.status === 'passed')
    const approved = open.filter(ready)
    const waiting = open.filter(p => !ready(p))
    const reviewed = pulls.filter(p => p.reviewedAt != null)
    const total = reviewed.reduce((sum, p) => sum + (p.reviewedAt - p.openedAt), 0)
    const panel = section('Merge queue',
      'Ready means approved with all recorded checks passing. This snapshot can’t merge code or verify branch rules.', true)
    const stats = div('av-stats')
    for (const [label, value] of [['Ready', approved.length], ['Needs attention', waiting.length],
      ['Average time to first review', reviewed.length ? duration(total / reviewed.length) : 'Unknown']]) {
      stats.append(div('', label, element('strong', '', String(value))))
    }
    panel.append(stats)
    const all = [...open, ...pulls.filter(p => p.state !== 'open').sort((a, b) => b.openedAt - a.openedAt)]
    history('Reviews and checks', [['All pull requests', all], ['Ready', approved], ['Needs attention', waiting],
      ['Drafts', all.filter(p => p.state === 'draft')], ['Merged', all.filter(p => p.state === 'merged')],
      ['Closed', all.filter(p => p.state === 'closed')]], p => {
      const status = p.state === 'open' ? (ready(p) ? 'Ready' : 'Needs attention') : p.state[0].toUpperCase() + p.state.slice(1)
      const review = { approved: 'Approved', waiting: 'Awaiting review', changes: 'Changes requested' }[p.review]
      const elapsed = p.reviewedAt == null ? 'First review time unavailable' : 'First review in ' + duration(p.reviewedAt - p.openedAt)
      const row = element('article', '',
        div('av-line', element('strong', '', prName(p.number)), badge(status, p.state === 'open' ? (ready(p) ? 'passed' : 'pending') : 'past')),
        note(p.branch + ' · Opened ' + date(p.openedAt)), note(review + ' · ' + elapsed), checks(p.checks))
      if (p.commits.length) {
        const details = element('details', '', element('summary', '', p.commits.length + (p.commits.length === 1 ? ' commit' : ' commits')))
        for (const id of p.commits) details.append(note(id.slice(0, 7) + ' · ' + (byId.get(id) ?? 'Outside this snapshot')))
        row.append(details)
      }
      return row
    })
  }

  function releaseView() {
    const sorted = [...releases].sort((a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity))
    const staging = sorted.filter(r => r.stage === 'staging')
    const production = sorted.filter(r => r.stage === 'production')
    const panel = section('Staging and production', 'Compare the pull requests listed in two releases.', true)
    const result = div('av-diff')
    result.setAttribute('aria-live', 'polite')
    const selected = [staging[0], production[0]]
    function compare() {
      result.replaceChildren()
      if (selected.some(r => !r)) {
        result.append(note('Include a release from each environment to compare them.'))
        return
      }
      const [stage, prod] = selected.map(r => new Set(r.prs))
      for (const [name, ids] of [
        ['Only in staging', [...stage].filter(id => !prod.has(id))],
        ['In both', [...stage].filter(id => prod.has(id))],
        ['Only in production', [...prod].filter(id => !stage.has(id))],
      ]) {
        const group = div('', element('strong', '', name + ' · ' + ids.length))
        for (const id of ids) group.append(note(prName(id)))
        result.append(group)
      }
    }
    for (const [index, items] of [staging, production].entries()) {
      const name = index === 0 ? 'Staging' : 'Production'
      const pick = items.length ? chooser(name + ' release', items.map(r => r.name + ' · ' + date(r.time)), i => {
        selected[index] = items[i]
        compare()
      }) : note('No releases imported')
      panel.append(div('av-line av-environment', element('strong', '', name), pick))
    }
    panel.append(result)
    compare()
    history('Release history', [['All releases', sorted], ['Staging', staging], ['Production', production]], r => {
      const row = element('article', '', div('av-line', element('strong', '', r.name),
        badge(r.stage === 'staging' ? 'Staging' : 'Production', r.stage)), note(date(r.time)), checks(r.checks))
      for (const id of r.prs) row.append(note(prName(id)))
      return row
    })
  }

  const [source, records, render] = {
    agents: ['agent runs', runs, agents],
    reviews: ['pull requests', pulls, reviews],
    releases: ['releases', releases, releaseView],
  }[tab]
  if (records.length) render()
  else {
    const panel = section('No ' + source + ' imported', 'Git history alone doesn’t show ' + source + '. To include them, rebuild this report with your local activity file.', true)
    panel.append(element('code', 'av-command command', 'node cli.mjs "/path/to/repository" --activity activity.json --open'))
  }
  return root
}
