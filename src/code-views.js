// Standalone views for the offline report. All user-provided labels are text nodes.
function codeView(tab, activity, commits, branches, onCommit) {
  const node = (tag, cls, ...children) => {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    el.append(...children)
    return el
  }
  const div = (cls, ...items) => node('div', cls, ...items)
  const line = (text) => node('p', '', text)
  const heading = (text) => node('h3', '', text)
  const path = (text) => node('bdi', 'cv-path', text)
  const button = (cls, action, ...children) => {
    const el = node('button', cls, ...children)
    el.type = 'button'
    el.addEventListener('click', action)
    return el
  }
  const picker = (name, entries, choose) => {
    const select = node('select')
    select.setAttribute('aria-label', name)
    for (const [key, value] of entries) select.add(new Option(value, key))
    select.onchange = () => choose(select.value)
    return select
  }
  const title = {canvas:'Codebase canvas', dependencies:'Dependency map', patterns:'Change patterns'}[tab]
  const root = node('section', 'card code-view')
  root.setAttribute('aria-label', title)
  const tools = div('cv-tools')
  const content = div('cv-body')
  root.append(div('cv-head', node('h2', '', title), tools), content)
  const tip = (text) => content.append(line(text))
  const commitKey = c => c.id.slice(0, 7)
  const lookup = new Map(commits.map(c => [c.id, c]))
  const commitButton = c => button('cv-item', () => onCommit(c), path(commitKey(c)),
    div('', node('bdi', '', c.subject), line(c.author + ' · ' + new Date(c.time).toLocaleDateString('en-US', {timeZone:'UTC'}))))
  const pullList = pulls => {
    const list = div('cv-list')
    if (!activity.pulls.length) list.append(line('Run again with --activity to link pull requests by commit ID.'))
    else if (!pulls.length) list.append(line('No matching pull requests in this snapshot.'))
    for (const pr of pulls) {
      const summary = node('summary', 'cv-item', node('strong', '', '#' + pr.number), node('bdi', '', pr.title), node('small', '', pr.state))
      const info = div('cv-info')
      const detail = node('details', '', summary, info)
      detail.ontoggle = () => {
        if (!detail.open || info.childElementCount) return
        const matches = pr.commits.map(id => lookup.get(id)).filter(Boolean)
        const review = pr.review === 'changes' ? 'changes requested' : pr.review
        info.append(path(pr.branch), line('Review ' + review + ' · ' + matches.length + ' commits in this snapshot'))
        for (const c of matches) info.append(commitButton(c))
      }
      list.append(detail)
    }
    return list
  }
  // Both graph views show one hop around the selected node. Neighbors are
  // buttons, so even a long chain can be explored in a small viewport.
  const lane = (text, children, empty) => div('cv-lane', heading(text),
    div('cv-stack', ...(children.length ? children : [line(empty)])))
  const graph = (...lanes) => div('cv-graph', ...lanes)
  const card = (action, ...children) => button('cv-node', action, ...children)

  function canvas() {
    const tips = new Map()
    for (const b of branches) {
      if (!tips.has(b.id)) tips.set(b.id, [])
      tips.get(b.id).push(b.name)
    }
    const branch = picker('Choose a branch tip', [['', 'Branch tips'], ...branches.map((b, i) => [i, b.name])],
      index => { if (index !== '') select(branches[index].id) })
    branch.options[0].disabled = true
    const commit = picker('Choose a commit', commits.map(c => [c.id, commitKey(c) + ' · ' + c.subject.slice(0, 85)]), select)
    tools.append(branch, commit)
    function select(id, moveFocus = false) {
      const current = lookup.get(id)
      if (!current) return
      const index = branches.findIndex(b => b.id === id)
      if (branches[branch.value]?.id !== id) branch.value = index < 0 ? '' : String(index)
      commit.value = id
      const tile = c => {
        const center = c.id === id
        const action = center ? () => onCommit(c) : () => select(c.id, true)
        const el = card(action, path(commitKey(c)), node('bdi', '', c.subject))
        if (tips.has(c.id)) el.prepend(node('small', '', tips.get(c.id).join(' · ')))
        if (center) el.append(node('span', 'cv-action', 'Inspect commit'))
        return el
      }
      const selected = tile(current)
      const parents = current.parents.map(key => lookup.has(key)
        ? tile(lookup.get(key)) : div('cv-node', path(key.slice(0, 7)), 'Outside snapshot'))
      const children = commits.filter(c => c.parents.includes(id)).map(tile)
      content.replaceChildren(graph(
        lane('Parents', parents, 'First commit'),
        lane('Selected commit', [selected]),
        lane('Next commits', children, 'No later commits here'),
      ), heading('Linked pull requests'), pullList(activity.pulls.filter(p => p.commits.includes(id))))
      if (moveFocus) selected.focus({preventScroll:true})
    }
    select(branches.find(b => b.current)?.id ?? commits[0]?.id)
  }

  function dependencies() {
    if (!activity.dependencies.length) {
      tip('Add file imports to your --activity JSON to see which parts of the project depend on each other.')
      content.append(node('code', 'cv-sample', '{"dependencies":[{"from":"app.ts","to":"search.ts"}]}'))
      return
    }
    const imports = new Map(), users = new Map()
    for (const {from, to} of activity.dependencies) {
      if (!imports.has(from)) imports.set(from, new Set())
      if (!users.has(to)) users.set(to, new Set())
      imports.get(from).add(to)
      users.get(to).add(from)
    }
    const files = [...new Set([...imports.keys(), ...users.keys()])].sort()
    const file = picker('Choose a file', files.map(f => [f, f]), show)
    let simulate = false
    const toggle = button('cv-toggle', () => { simulate = !simulate; show(file.value) })
    tools.append(file, toggle)
    function show(name, moveFocus = false) {
      file.value = name
      toggle.textContent = simulate ? 'End simulation' : 'Simulate failure'
      toggle.setAttribute('aria-pressed', String(simulate))
      root.classList.toggle('cv-failure', simulate)
      const links = map => Array.from(map.get(name) ?? [], f => card(() => show(f, true), path(f)))
      const selected = div('cv-node', path(name))
      content.replaceChildren(graph(
        lane('Imports', links(imports), 'No imports listed'),
        lane(simulate ? 'Simulated failure' : 'Selected file', [selected]),
        lane('Used by', links(users), 'No users listed'),
      ))
      if (moveFocus) file.focus({preventScroll:true})
      if (!simulate) return tip('Pick a file to follow its imports. Simulate a failure to trace possible effects on other files.')

      // Breadth-first search gives the shortest distance even with cycles.
      const distance = new Map([[name, 0]])
      for (const [source, depth] of distance) {
        for (const dependent of users.get(source) ?? []) {
          if (!distance.has(dependent)) distance.set(dependent, depth + 1)
        }
      }
      distance.delete(name)
      const list = div('cv-list')
      for (const [f, depth] of distance) {
        list.append(div('cv-item', path(f), node('span', '', depth === 1 ? 'Direct' : depth + ' steps away')))
      }
      content.append(heading('Files at risk · ' + distance.size), list)
      tip('This simulation follows the imported links only. No files or services were changed.')
    }
    const busiest = [...users].sort((a, b) => b[1].size - a[1].size)[0]
    show(busiest[0])
  }

  function patterns() {
    // Index files once, then compute co-changes on demand for a single target.
    // Skip whole bulk changes rather than counting arbitrary subsets of them.
    const touches = new Map()
    let skipped = 0
    for (const c of commits) {
      if (c.files.length > 250 || touches.size + c.files.filter(f => !touches.has(f.path)).length > 5000) {
        skipped++
        continue
      }
      for (const f of c.files) {
        if (!touches.has(f.path)) touches.set(f.path, [])
        touches.get(f.path).push(c)
      }
    }
    const files = [...touches.keys()].filter(f => touches.get(f).some(c => c.files.length > 1))
    if (!files.length) tip('No commits in this selection change two files together.')
    if (skipped) root.append(line('Commits omitted · ' + skipped + '. The comparison covers up to 250 files per commit and 5,000 paths.'))
    if (!files.length) return
    files.sort((a, b) => touches.get(b).length - touches.get(a).length)
    const select = picker('Choose a file to compare', files.map((f, index) => [index, f]), show)
    tools.append(select)
    function show(index) {
      const file = files[index]
      const related = new Map()
      for (const c of touches.get(file)) {
        for (const f of c.files) {
          if (file === f.path) continue
          if (!related.has(f.path)) related.set(f.path, [])
          related.get(f.path).push(c)
        }
      }
      const pairs = [...related.entries()].sort((a,b) => b[1].length - a[1].length)
      const options = div('cv-list'), detail = div('cv-detail')
      content.replaceChildren(div('cv-pair', div('', heading('Changed with'), path(file), options), detail))
      let selected
      function compare(other, shared, button) {
        selected?.setAttribute('aria-pressed', 'false')
        selected = button
        selected.setAttribute('aria-pressed', 'true')
        // A PR can touch the two files in different commits.
        const left = new Set(touches.get(file).map(c => c.id))
        const right = new Set(touches.get(other).map(c => c.id))
        const pulls = activity.pulls.filter(p => p.commits.some(id => left.has(id)) && p.commits.some(id => right.has(id)))
        detail.replaceChildren(heading('Changed together · ' + shared.length + ' of ' + touches.get(file).length + ' commits'),
          path(other), div('cv-list', ...shared.map(commitButton)), heading('Pull requests touching both files'), pullList(pulls))
      }
      for (const [other, shared] of pairs) {
        const item = button('cv-item', () => compare(other, shared, item), path(other), node('strong', '', String(shared.length)))
        item.setAttribute('aria-pressed', 'false')
        item.style.setProperty('--share', (100 * shared.length / touches.get(file).length) + '%')
        options.append(item)
        if (!selected) compare(other, shared, item)
      }
    }
    show(0)
  }
  if (tab === 'canvas') canvas()
  if (tab === 'dependencies') dependencies()
  if (tab === 'patterns') patterns()
  return root
}
