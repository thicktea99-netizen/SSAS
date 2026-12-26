import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/AuthContext'
import LoginScreen from './components/LoginScreen/LoginScreen'

import Layout from './components/Layout/Layout'
import AdminHome from './components/AdminHome/AdminHome'
import AccessDenied from './components/AccessDenied/AccessDenied'
import AdminsPage from './components/AdminsPage/AdminsPage'
import SettingsPage from './components/SettingsPage/SettingsPage'
import SupervisorsPage from './components/SupervisorsPage/SupervisorsPage'
import BatchesPage from './components/BatchesPage/BatchesPage'
import BatchDetailPage from './components/BatchDetailPage/BatchDetailPage'
import StudentsPage from './components/StudentsPage/StudentsPage'
import DrawPage from './components/DrawPage/DrawPage'
import PickPage from './components/PickPage/PickPage'
import ResultsPage from './components/ResultsPage/ResultsPage'

import ActivityPage from './components/ActivityPage/ActivityPage'


// The address "/": login screen, or on to the admin area if already allowed
function Entry() {
  const { session, sessionLoaded, status, signIn, signOut } = useAuth()

  if (!sessionLoaded) return null
  if (!session) return <LoginScreen onSignIn={signIn} />
  if (status === 'admin') return <Navigate to="/admin" replace />
  if (status === 'denied') return <AccessDenied email={session.user?.email} onSignOut={signOut} />
  if (status === 'error') return <AccessDenied serverError onSignOut={signOut} />
  return null
}

// Wraps every admin page: only a signed-in person on the admin list gets through
function RequireAdmin({ children }) {
  const { session, sessionLoaded, status, signOut } = useAuth()

  if (!sessionLoaded) return null
  if (!session) return <Navigate to="/" replace />
  if (status === 'denied') return <AccessDenied email={session.user?.email} onSignOut={signOut} />
  if (status === 'error') return <AccessDenied serverError onSignOut={signOut} />
  if (status !== 'admin') return null
  return children
}


// Extra gate for pages only the root admin may open
function RequireRoot({ children }) {
  const { isRoot } = useAuth()
  if (!isRoot) return <Navigate to="/admin" replace />
  return children
}


function App() {
  return (
    <Routes>

      <Route path="/" element={<Entry />} />

        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <Layout />
            </RequireAdmin>
          }
        >
          <Route 
            index element={<AdminHome />} 
           />

          <Route path="supervisors" element={<SupervisorsPage />} 
          />

          <Route path="batches" element={<BatchesPage />} 
          />

          <Route path="batches/:id" element={<BatchDetailPage />} 
          />

          <Route path="batches/:id/students" element={<StudentsPage />} 
          />

          <Route path="batches/:id/draw" element={<DrawPage />} 
          />

          <Route path="batches/:id/results" element={<ResultsPage />} 
          />

          <Route path="activity" element={<ActivityPage />} 
          />

          <Route
            path="admins"
            element={
              <RequireRoot>
                <AdminsPage />
              </RequireRoot>
            }
          />

          <Route
            path="settings"
            element={
              <RequireRoot>
                <SettingsPage />
              </RequireRoot>
            }
          />


        </Route>

        <Route path="/pick/:token" element={<PickPage />} 
        />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App