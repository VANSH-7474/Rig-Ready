const API_URL = 'http://10.0.2.2:8000'

export async function testBackend() {
  const response = await fetch(`${API_URL}/health`)

  if (!response.ok) {
    throw new Error('Backend request failed')
  }

  return response.json()
}
