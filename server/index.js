import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { query } from './db.js'
import { requireAdmin, requireRoot } from './auth.js'
import { listAdmins, addAdmin, removeAdmin } from './admins.js'

import { getSettings, updateSettings, receiveLogo, uploadLogo } from './settings.js'
 
const app = express()
const PORT = process.env.PORT || 3001

app.use(cors({ origin: 'http://localhost:5173', methods: ['GET', 'POST', 'PUT', 'DELETE'] }))
app.use(express.json())

// Test 1: is the server alive?
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'SSAS server is running' })
})

// Test 2: can the server reach the database?
app.get('/api/db-check', async (req, res) => {
  try {
    const result = await query('select school_name from school_settings limit 1')
    res.json({
      status: 'ok',
      database: 'connected',
      schoolName: result.rows[0]?.school_name ?? null,
    })
  } catch (error) {
    console.error('Database check failed:', error.message)
    res.status(500).json({ status: 'error', message: 'Could not connect to the database' })
  }
})

// Who am I? (protected: needs a Google login on the admin list)
app.get('/api/auth/me', requireAdmin, (req, res) => {
  res.json({ email: req.admin.email, role: req.admin.role })
})

// Admin management (root admin only)
app.get('/api/admins', requireAdmin, requireRoot, listAdmins)
app.post('/api/admins', requireAdmin, requireRoot, addAdmin)
app.delete('/api/admins/:id', requireAdmin, requireRoot, removeAdmin)

// School settings: reading is public (the login screen needs it), changing is root only
app.get('/api/settings', getSettings)
app.put('/api/settings', requireAdmin, requireRoot, updateSettings)
app.post('/api/settings/logo', requireAdmin, requireRoot, receiveLogo, uploadLogo)


app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})