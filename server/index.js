import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { query } from './db.js'
import { requireAdmin, requireRoot } from './auth.js'
import { listAdmins, addAdmin, removeAdmin } from './admins.js'

import { getSettings, updateSettings, receiveLogo, uploadLogo } from './settings.js'

// Supervisors
import {
  listSupervisors,
  addSupervisor,
  updateSupervisor,
  archiveSupervisor,
  restoreSupervisor,
} from './supervisors.js'

// Batches
import {
  listBatches,
  createBatch,
  renameBatch,
  activateBatch,
  closeBatch,
  reopenBatch,
  deleteBatch,
  getActiveBatch
} from './batches.js'

import { getBatchSupervisors, setBatchSupervisor, splitEvenly } from './batchSupervisors.js'

import { listStudents, addStudent, updateStudent, removeStudent } from './students.js'

import { receiveImportFile, previewImport, confirmImport } from './studentImport.js'

import { getDraw, runShuffle, resetShuffle } from './draw.js'

import { getLink, enableLink, disableLink, regenerateLink } from './studentLink.js'

import { checkLink, studentLogin, requireStudent, getMyView, studentLogout } from './studentAuth.js'

import { pickNumber } from './studentPick.js'

import { getResults } from './results.js'

import { exportResults } from './exportResults.js'

import { listActivity } from './activityLog.js'

 
const app = express()
const PORT = process.env.PORT || 3001

app.use(
  cors({
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    exposedHeaders: ['Content-Disposition'],
  })
)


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

// Supervisors: every signed-in admin can manage them
app.get('/api/supervisors', requireAdmin, listSupervisors)
app.post('/api/supervisors', requireAdmin, addSupervisor)
app.put('/api/supervisors/:id', requireAdmin, updateSupervisor)
app.post('/api/supervisors/:id/archive', requireAdmin, archiveSupervisor)
app.post('/api/supervisors/:id/restore', requireAdmin, restoreSupervisor)

// Batches: every signed-in admin can manage them (reopening is root only)
app.get('/api/batches', requireAdmin, listBatches)
app.get('/api/batches/active', requireAdmin, getActiveBatch)
app.post('/api/batches', requireAdmin, createBatch)
app.put('/api/batches/:id', requireAdmin, renameBatch)
app.post('/api/batches/:id/activate', requireAdmin, activateBatch)
app.post('/api/batches/:id/close', requireAdmin, closeBatch)
app.post('/api/batches/:id/reopen', requireAdmin, requireRoot, reopenBatch)
app.delete('/api/batches/:id', requireAdmin, deleteBatch)

// Which supervisors take part in a batch, and their capacities
app.get('/api/batches/:id/supervisors', requireAdmin, getBatchSupervisors)
app.put('/api/batches/:id/supervisors/:supervisorId', requireAdmin, setBatchSupervisor)
app.post('/api/batches/:id/split-evenly', requireAdmin, splitEvenly)

// Students in a batch
app.get('/api/batches/:id/students', requireAdmin, listStudents)
app.post('/api/batches/:id/students', requireAdmin, addStudent)
app.put('/api/students/:id', requireAdmin, updateStudent)
app.delete('/api/students/:id', requireAdmin, removeStudent)

// Importing students from a spreadsheet: preview first, then confirm
app.post('/api/batches/:id/students/import', requireAdmin, receiveImportFile, previewImport)
app.post('/api/batches/:id/students/import/confirm', requireAdmin, receiveImportFile, confirmImport)

// The draw: checklist, the one-time shuffle, and reset
app.get('/api/batches/:id/draw', requireAdmin, getDraw)
app.post('/api/batches/:id/shuffle', requireAdmin, runShuffle)
app.post('/api/batches/:id/reset-shuffle', requireAdmin, resetShuffle)

app.get('/api/batches/:id/results', requireAdmin, getResults)

app.get('/api/batches/:id/export', requireAdmin, exportResults)

// The activity log: every signed-in admin can read it, nobody can change it
app.get('/api/activity', requireAdmin, listActivity)

// The secret student link for the active batch
app.get('/api/batches/:id/link', requireAdmin, getLink)
app.post('/api/batches/:id/link/enable', requireAdmin, enableLink)
app.post('/api/batches/:id/link/disable', requireAdmin, disableLink)
app.post('/api/batches/:id/link/regenerate', requireAdmin, regenerateLink)
// The student side (public: protected by the secret link and the student's session)
app.get('/api/pick/:token', checkLink)
app.post('/api/pick/:token/login', studentLogin)
app.get('/api/pick/:token/me', requireStudent, getMyView)
app.post('/api/pick/:token/pick', requireStudent, pickNumber)
app.post('/api/pick/:token/logout', studentLogout)




app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})