import { useEffect, useState } from 'react'

function App() {
  const [message, setMessage] = useState('Connecting to server...')
  const [error, setError] = useState(false)

  useEffect(() => {
    fetch('http://localhost:3001/api/health')
      .then((response) => response.json())
      .then((data) => setMessage(data.message))
      .catch(() => {
        setError(true)
        setMessage('Cannot reach the server. Is it running?')
      })
  }, [])

  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>Student Supervisor Allocation System (SSAS)</h1>
      <p style={{ color: error ? 'red' : 'green' }}>{message}</p>
    </div>
  )
}

export default App