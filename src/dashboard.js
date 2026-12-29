(() => {
  'use strict'
  const data = JSON.parse(document.getElementById('history').textContent)
  const app = document.getElementById('app')
  const modal = document.getElementById('inspect')
  const { commits, branches } = data
  const activity = data.activity ?? { pulls: [], runs: [], releases: [], dependencies: [] }
  const views = new Map([
    ['timeline', 'Timeline'], ['canvas', 'Canvas'], ['agents', 'Agents'],
    ['dependencies', 'Dependencies'], ['patterns', 'Patterns'],
    ['reviews', 'Reviews'], ['releases', 'Releases'],
  ])
  const byId = new Map(commits.map(c => [c.id, c]))
  const tone = i => 'tone-' + (i % 5)
  const e = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  const num = n => n.toLocaleString('en-US')
  const day = 86400000
  const dayOf = c => Math.floor(c.time / day)
  const dates = commits.map(dayOf)
  const first = Math.min(...dates), last = Math.max(...dates)
  const short = (time, year = false) => new Date(time).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', ...(year && { year: 'numeric' }),
  })
  const yearOf = date => new Date(date * day).getUTCFullYear()
  const span = (from, to) => from === to ? short(from * day, true)
    : `${short(from * day, yearOf(from) !== yearOf(to))} – ${short(to * day, true)}`
  const icons = {
    branch: '<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 8v8m12-8q0 6-10 6"/>',
    commit: '<circle cx="12" cy="12" r="5"/><path d="M2 12h5m10 0h5"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6"/>',
    file: '<path d="M5 3h9l5 5v13H5zM14 3v6h5m-10 4h6m-6 4h4"/>',
    code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
    next: '<path d="m9 6 6 6-6 6"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
    search: '<circle cx="10" cy="10" r="6.5"/><path d="m16 16 5 5"/>',
  }
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[key]}</svg>`
  const tally = files => files.reduce((s, f) => ({ a: s.a + f.added, d: s.d + f.removed }), {a: 0, d: 0})
  const delta = s => `<span class="delta"><b>+${num(s.a)}</b> <b>−${num(s.d)}</b></span>`
  // Only traverse edges present in the snapshot. Shared ancestors belong to
  // more than one branch but contribute once to the all-branches total.
  const histories = branches.map(b => {
    const seen = new Set(), stack = [b.id]
    while (stack.length) {
      const id = stack.pop()
      if (seen.has(id) || !byId.has(id)) continue
      seen.add(id)
      stack.push(...byId.get(id).parents)
    }
    return commits.filter(c => seen.has(c.id))
  })
  let selected = -1, range, expanded = false, query = '', limit = 6, fileLimit = 6
  let visible = [], hotspots = []
  document.title = data.name + ' · PullContext Local'
  app.innerHTML = `
    <header><div class="frame">
      <div class="brand">PullContext <small>Local</small></div>
      <button id="about" aria-label="About this offline snapshot" aria-haspopup="dialog">${icon('lock')}<span>Offline snapshot</span></button>
      <button id="guide" aria-haspopup="dialog">${data.demo ? 'Use your repo' : 'New snapshot'}</button>
    </div></header>
    <main class="frame">
      <div class="heading">
        <div class="project">
          <div class="title"><h1 dir="auto">${e(data.name)}</h1>${data.demo ? '<small>Example data</small>' : ''}</div>
          <p id="source"></p>
        </div>
        <div class="plane" aria-hidden="true"><svg viewBox="0 0 154 52"><path d="M2 41C60 53 106 4 74 4C45 4 70 75 152 24"/></svg></div>
      </div>
      <nav class="views" aria-label="Report views">
        ${Array.from(views, ([key, title]) => `<a href="#${key}">${title}</a>`).join('')}
      </nav>
      <div id="git-activity">
      <section class="card overview" aria-label="Repository activity">
        <div id="stats" aria-live="polite"></div>
        <div class="bar">
          <div><h2>Branch activity</h2><span id="bucket"></span></div>
          <label id="branch-filter">${icon('branch')}<select id="branch" aria-label="Filter by branch">
          <option value="-1">All branches (${branches.length})</option>
          ${branches.map((b, i) => `<option value="${i}">${e(b.name)}${b.current ? ' · HEAD' : ''}</option>`).join('')}
          </select></label>
        </div>
        <div id="plot"></div>
        <div id="caption"></div>
      </section>
      <div class="columns">
        <section class="card panel">
          <div class="bar"><h2>Commit history</h2>
          <label>${icon('search')}<input id="search" type="search" placeholder="Search commits" aria-label="Search by commit, author or path"></label></div>
          <div id="commits"></div>
        </section>
        <section class="card panel">
          <div class="bar"><h2>File hotspots</h2><span>Commits</span></div>
          <div id="hotspots"></div>
        </section>
      </div>
      </div>
      <div id="extra-activity" hidden></div>
      <footer>Generated ${short(data.created, true)} · Times in UTC · ${commits.length} commits loaded${data.excluded ? ' · ' + data.excluded + ' branch tips outside this snapshot' : ''}</footer>
    </main>`
  const $ = id => document.getElementById(id)
  const media = matchMedia('(max-width: 640px)')

  function drawPlot() {
    const columns = media.matches ? (innerWidth < 385 ? 5 : 7) : Math.min(28, Math.floor((innerWidth - 240) / 30))
    const width = Math.ceil((last - first + 1) / columns)
    const count = Math.ceil((last - first + 1) / width)
    const buckets = Array.from({ length: count }, (_, index) => first + index * width)
    const axis = `<div class="plot-row axis"><span></span><div>${buckets.map((start, i) =>
      `<span>${i === 0 || i === count - 1 || (i % 5 === 0 && count - i > 4 && !media.matches) ? short((i === count - 1 ? last : start) * day) : ''}</span>`
    ).join('')}</div></div>`
    $('bucket').textContent = width === 1 ? 'Daily commits' : 'Commits per ' + width + ' days'
    const rows = branches.map((b, i) => {
      if (!expanded && i >= 5 && i !== selected) return ''
      const history = histories[i]
      const cells = buckets.map(start => history.filter(c => dayOf(c) >= start && dayOf(c) < start + width).length)
      const start = cells.findIndex(Boolean), end = cells.findLastIndex(Boolean)
      return `<div class="plot-row ${tone(i)} ${selected !== -1 && selected !== i ? 'dim' : ''}">
        <button class="branch" data-branch="${i}" aria-pressed="${selected === i}" title="${e(b.name)}">${icon('branch')}<span>${e(b.name)}</span>${b.current ? '<em>HEAD</em>' : ''}</button>
        <div>${cells.map((n, j) => {
          const from = buckets[j], to = Math.min(last, from + width - 1)
          const label = e(b.name) + ' · ' + span(from, to) + ' · ' + n + (n === 1 ? ' commit' : ' commits')
          const active = i === selected && range && range[0] <= to && range[1] >= from
          const mark = j < start || j > end ? '' : j === start && j === end ? '' : j === start ? 'first' : j === end ? 'last' : 'line'
          return `<div class="cell ${mark}">${n ? `<button data-from="${from}" data-to="${to}" data-lane="${i}" aria-pressed="${Boolean(active)}" title="${label}" aria-label="${label}" data-size="${Math.min(28, 12 + 6 * Math.log2(n))}"><i>${n > 1 ? n : ''}</i></button>` : ''}</div>`
        }).join('')}</div></div>`
    }).join('')
    $('plot').innerHTML = axis + rows
    for (const dot of $('plot').querySelectorAll('[data-size]')) {
      dot.style.setProperty('--size', dot.dataset.size + 'px')
    }
    $('caption').innerHTML = `<span>${selected === -1 ? 'Select a branch or dot to filter. Shared commits appear on each branch.' :
      e(branches[selected].name) + ' · ' + (range ? span(...range) : 'All loaded dates')}</span>
      ${selected !== -1 ? '<button data-reset>Clear filter</button>' : ''}
      ${branches.length > 5 ? `<button data-expand>${expanded ? 'Show fewer' : 'Show all ' + branches.length}</button>` : ''}`
  }

  function refresh() {
    $('branch').value = selected
    const history = selected < 0 ? commits : histories[selected]
    visible = range ? history.filter(c => dayOf(c) >= range[0] && dayOf(c) <= range[1]) : history
    const files = new Map()
    for (const c of visible) for (const f of c.files) {
      if (!files.has(f.path)) files.set(f.path, { path: f.path, commits: [], a: 0, d: 0 })
      const entry = files.get(f.path)
      entry.commits.push(c)
      entry.a += f.added
      entry.d += f.removed
    }
    hotspots = [...files.values()].sort((a, b) => b.commits.length - a.commits.length || b.a + b.d - a.a - a.d)
    const totals = tally(visible.flatMap(c => c.files))
    const stats = [
      ['commit', 'Commits', visible.length], ['people', 'Authors', new Set(visible.map(c => c.author)).size],
      ['file', 'Files changed', hotspots.length], ['code', 'Lines changed', totals.a + totals.d],
    ]
    $('stats').innerHTML = stats.map(([key, name, value]) =>
      `<div><span>${icon(key)}${name}</span><strong>${num(value)}</strong>${key === 'code' ? delta(totals) : ''}</div>`
    ).join('')
    drawPlot()
    drawCommits()
    drawFiles()
  }

  function commitRow(c) {
    const initials = c.author.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
    return `<button class="commit" data-id="${c.id}"><span class="avatar ${tone(c.author.codePointAt(0) ?? 0)}">${e(initials)}</span>
      <span><strong dir="auto">${e(c.subject)}</strong><span class="meta">${e(c.author)} · <code>${c.id.slice(0, 7)}</code> · ${short(c.time)}</span></span>
      ${c.parents.length > 1 ? '<span class="merge">Merge</span>' : delta(tally(c.files))}${icon('next')}</button>`
  }

  function drawCommits() {
    const match = visible.filter(c => !query || [c.subject, c.author, c.id, ...c.files.map(f => f.path)].some(s => s.toLowerCase().includes(query)))
    $('commits').innerHTML = match.slice(0, limit).map(commitRow).join('') +
      (!match.length ? '<p class="empty">No matching commits. Try another name or path.</p>' :
        match.length > limit ? `<button class="more" data-more>Show more commits (${match.length - limit})</button>` : '')
  }

  function drawFiles() {
    $('hotspots').innerHTML = hotspots.slice(0, fileLimit).map((file, i) =>
      `<button class="hot" data-file="${i}"><span><bdi>${e(file.path)}</bdi><b>${file.commits.length}</b></span>
        <span class="track"><i data-width="${100 * file.commits.length / hotspots[0].commits.length}"></i></span></button>`
    ).join('') + (!hotspots.length ? '<p class="empty">No file changes recorded in this selection.</p>' :
      hotspots.length > fileLimit ? `<button class="more" data-files>Show more files (${hotspots.length - fileLimit})</button>` : '')
    for (const bar of $('hotspots').querySelectorAll('[data-width]')) {
      bar.style.width = bar.dataset.width + '%'
    }
  }

  function inspect(title, body) {
    modal.innerHTML = `<div class="bar"><h2 id="dialog-title" dir="auto">${e(title)}</h2><button aria-label="Close" data-close>${icon('close')}</button></div>${body}`
    if (!modal.open) modal.showModal()
    modal.scrollTop = 0
    modal.querySelector('button').focus()
  }

  function inspectCommit(c) {
    inspect(c.subject, `<p>${e(c.author)} · ${short(c.time, true)}</p>
      <p><code>${c.id}</code></p>
      <div class="summary">${c.files.length} files changed ${delta(tally(c.files))}</div>
      ${c.parents.length > 1 ? '<p>Merge commit. File changes are counted on the original commits.</p>' : ''}
      ${c.files.map(f => `<div class="change"><bdi>${e(f.path)}</bdi>${f.binary ? 'Binary' : delta(tally([f]))}</div>`).join('')}
      ${c.parents.length ? '<p>Parents in Git</p>' : ''}
      ${c.parents.map(id => byId.has(id) ? commitRow(byId.get(id)) : `<p><code>${e(id.slice(0, 7))}</code> · Outside snapshot</p>`).join('')}`)
  }

  function filter(index, dates) {
    selected = index
    range = dates
    limit = fileLimit = 6
    $('search').value = query = ''
    refresh()
  }
  $('branch').onchange = event => filter(Number(event.target.value))
  $('search').oninput = event => { query = event.target.value.trim().toLowerCase(); limit = 6; drawCommits() }
  $('guide').onclick = () => inspect(data.demo ? 'Explore your own repo' : 'Create a new snapshot', `
    <div class="guide">
      <p>In the folder containing <code>cli.mjs</code>, run this command with the path to a trusted Git checkout on your computer.</p>
      <code class="command">node cli.mjs "/path/to/repository" <span>--open</span></code>
      <p>Each run creates a new report. If it doesn’t open, paste the printed file URL into your browser. Run the command again to refresh.</p>
      <h3>Want to see more than Git history?</h3>
      <p>For pull requests, reviews, agent runs, dependencies and releases, add a local activity file. See examples/activity.json for the format.</p>
      <code class="command">node cli.mjs "/path/to/repository" <span>--activity</span> activity.json <span>--open</span></code>
      <p class="privacy">${icon('lock')} <span>Keep the HTML file private. It contains names, commit details, file paths and any activity you import.</span></p>
    </div>`)
  $('about').onclick = () => {
    inspect('About this snapshot', `
      <p>${data.demo ? 'My-App is a fictional project. All commits and activity here are examples.' :
        'This report shows committed Git history from your computer. Run the same command again to see new commits.'}</p>
      <p>The timeline includes up to 240 commits across 64 local branch tips. Shared commits count once in the totals. Authors are grouped by exact display name.</p>
      <p>File hotspots rank paths by commit count. Line totals include additions and deletions, excluding merge diffs, submodules and binary files. A rename counts as a deletion and an addition.</p>
      <p>Agent runs, pull requests, reviews, releases and dependencies come from an optional activity file.</p>
      <p>PullContext Local works offline. Keep reports private. They include names, commit subjects, IDs, paths and any imported activity.</p>`)
    modal.append($('licenses').content.cloneNode(true))
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const d = button.dataset
    if ('branch' in d) filter(selected === +d.branch && !range ? -1 : +d.branch)
    if ('lane' in d) filter(+d.lane, [+d.from, +d.to])
    if ('expand' in d) { expanded = !expanded; drawPlot() }
    if ('reset' in d) filter(-1)
    if ('more' in d) { limit += 10; drawCommits() }
    if ('files' in d) { fileLimit += 10; drawFiles() }
    if ('id' in d) inspectCommit(byId.get(d.id))
    if ('file' in d) {
      const f = hotspots[d.file]
      inspect(f.path, `<div class="summary">${f.commits.length} commits touching this path ${delta(f)}</div>${f.commits.map(commitRow).join('')}`)
    }
    if ('close' in d) modal.close()
    // Keep keyboard navigation on the same control when the plot is redrawn.
    if ('branch' in d || 'lane' in d || 'expand' in d || 'reset' in d) {
      const next = 'branch' in d ? document.querySelector(`[data-branch="${d.branch}"]`)
        : 'lane' in d ? document.querySelector(`[data-lane="${d.lane}"][data-from="${d.from}"]`)
        : 'expand' in d ? document.querySelector('[data-expand]') : $('branch')
      next?.focus({ preventScroll: true })
    }
  })
  function switchView() {
    const hash = location.hash.slice(1)
    const tab = views.has(hash) ? hash : 'timeline'
    const timeline = tab === 'timeline'
    const imported = {
      dependencies: activity.dependencies, reviews: activity.pulls,
      releases: activity.releases, agents: activity.runs,
    }[tab]
    const historyLabel = data.demo ? 'Sample Git' : 'Local Git'
    const activityLabel = data.demo ? 'Sample activity' : 'Imported activity'
    if (imported) $('source').textContent = imported.length ? activityLabel : 'Optional activity file'
    else if (!timeline && activity.pulls.length) $('source').textContent = data.demo
      ? 'Sample Git and pull requests' : 'Git and imported pull requests'
    else $('source').textContent = historyLabel + ' · ' + span(first, last)
    if (modal.open) modal.close()
    for (const link of document.querySelectorAll('.views a')) {
      if (link.hash.slice(1) === tab) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    $('git-activity').hidden = !timeline
    const panel = $('extra-activity')
    panel.hidden = timeline
    if (timeline) panel.replaceChildren()
    else {
      const view = ['canvas', 'dependencies', 'patterns'].includes(tab)
        ? codeView(tab, activity, commits, branches, inspectCommit)
        : activityView(tab, activity, commits)
      panel.replaceChildren(view)
    }
  }
  window.addEventListener('hashchange', switchView)
  let resizeTimer
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(drawPlot, 120)
  })
  refresh()
  switchView()
})()
