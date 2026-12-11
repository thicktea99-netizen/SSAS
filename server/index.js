import 'dotenv/config'
import express from 'express'
import cors from 'cors'

const app = express()
const PORT = process.env.PORT || 3001

// Allow our React app (port 5173) to talk to this server
app.use(cors({ origin: 'http://localhost:5173' }))

// Let the server read JSON sent in requests
app.use(express.json())

// A simple test address to check the server is alive
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'SSAS is running' })
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})