const sessions = new Map<string,string>()
export async function api<T>(path: string, body?: object): Promise<T> {
  const options = body
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-GameGod': '1' },
        body: JSON.stringify(body),
      }
    : {}
  const response = await fetch('/api/' + path, options).catch(() => {
    throw Error('本地服务已断开，请重新启动 GameGod。')
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  // Record a confirmed game session once, never a click or a pending launch.
  // Launch-only plans don't publish heartbeats. Their endpoint waits for spawn.
  const workshop = /^(\d+)\/workshop$/.exec(path)?.[1]
  if (workshop && body && 'action' in body && result.spawned &&
      (body.action === 'launch' || body.action === 'achievements' || body.action === 'collection' || body.action === 'practice')) {
    window.dispatchEvent(new CustomEvent('gamegod:playing', {detail:workshop}))
  }
  const id = /^(\d+)\/status$/.exec(path)?.[1]
  if (id) {
    const run = result.run || (result.online && result.key)
    if (!run) sessions.delete(id)
    else if (run !== sessions.get(id)) {
      sessions.set(id, run)
      window.dispatchEvent(new CustomEvent('gamegod:playing', {detail:id}))
    }
  }
  return result
}
