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
  return result
}
