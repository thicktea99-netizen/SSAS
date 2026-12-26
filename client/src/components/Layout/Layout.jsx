import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import styles from './Layout.module.css'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'
import { useBranding } from '../../lib/BrandingContext'
import Footer from '../Footer/Footer'
import WelcomeTour, { tourSeen } from '../WelcomeTour/WelcomeTour'

// Initials for the avatar, taken from the email address
function initialsOf(email) {
  const local = String(email ?? '').split('@')[0]
  const parts = local.split(/[._-]+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return local.slice(0, 2).toUpperCase() || '?'
}

const TOP_LEVEL = {
  supervisors: 'Supervisors',
  activity: 'Activity',
  admins: 'Admins',
  settings: 'Settings',
}

const BATCH_SECTIONS = {
  students: 'Students',
  draw: 'Draw',
  results: 'Results',
}

// Works out the page title (and the breadcrumb) from the address
function describePath(pathname) {
  const parts = pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const [first, second, third] = parts

  if (!first) return { crumbs: [], title: 'Home' }

  if (first === 'batches') {
    if (!second) return { crumbs: [], title: 'Batches' }
    const title = third ? BATCH_SECTIONS[third] ?? 'Batch' : 'Supervisors'
    return { crumbs: [{ label: 'Batches', to: '/admin/batches' }], title }
  }

  return { crumbs: [], title: TOP_LEVEL[first] ?? 'SSAS' }
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2.2-2.5 3.8" />
      <path d="M12 17.2h.01" />
    </svg>
  )
}

function Layout() {
  const { admin, isRoot, signOut } = useAuth()
  const { logo, schoolName } = useBranding()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false) // the phone menu (drawer)
  const [menuOpen, setMenuOpen] = useState(false) // the avatar menu
  const [scrolled, setScrolled] = useState(false)
  const [activeBatch, setActiveBatch] = useState(undefined) // undefined = unknown, null = none
  const [tourOpen, setTourOpen] = useState(() => !tourSeen()) // opens by itself on the first visit
  const accountRef = useRef(null)

  const close = () => setOpen(false)
  const { crumbs, title } = describePath(pathname)

  const openTour = () => {
    setOpen(false)
    setTourOpen(true)
  }

  const closeTour = (goToBatches) => {
    setTourOpen(false)
    if (goToBatches) navigate('/admin/batches')
  }

  // Close the avatar menu whenever the page changes
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  // Esc closes whichever menu is open
  useEffect(() => {
    if (!open && !menuOpen) return
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        setMenuOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, menuOpen])

  // A click or tap anywhere else closes the avatar menu
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (event) => {
      if (accountRef.current && !accountRef.current.contains(event.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
    }
  }, [menuOpen])

  // The header gets a soft shadow once the page has scrolled
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // The active batch chip, refreshed whenever you move to another page
  useEffect(() => {
    let cancelled = false
    api('/api/batches/active')
      .then((batch) => {
        if (!cancelled) setActiveBatch(batch)
      })
      .catch(() => {
        if (!cancelled) setActiveBatch(undefined)
      })
    return () => {
      cancelled = true
    }
  }, [pathname])

  const linkClass = ({ isActive }) =>
    isActive ? `${styles.link} ${styles.active}` : styles.link

  return (
    <div className={styles.shell}>
      {/* Phones: dimmed area behind the open menu */}
      {open && <div className={styles.overlay} onClick={close} />}

      <aside className={open ? `${styles.sidebar} ${styles.sidebarOpen}` : styles.sidebar}>
        <button type="button" className={styles.closeButton} onClick={close} aria-label="Close menu">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className={styles.brand}>
          <span className={styles.logoBadge}>
            <img className={styles.logo} src={logo} alt="SSAS logo" />
          </span>
          <span className={styles.brandName}>SSAS</span>
        </div>

        <nav className={styles.nav}>
          <NavLink to="/admin" end className={linkClass} onClick={close}>Home</NavLink>
          <NavLink to="/admin/supervisors" className={linkClass} onClick={close}>Supervisors</NavLink>
          <NavLink to="/admin/batches" className={linkClass} onClick={close}>Batches</NavLink>
          <NavLink to="/admin/activity" className={linkClass} onClick={close}>Activity</NavLink>
          {isRoot && (
            <>
              <NavLink to="/admin/admins" className={linkClass} onClick={close}>Admins</NavLink>
              <NavLink to="/admin/settings" className={linkClass} onClick={close}>Settings</NavLink>
            </>
          )}
        </nav>

        <div className={styles.sidebarFooter}>
          <button type="button" className={styles.tourItem} onClick={openTour}>
            <HelpIcon />
            <span>Tour guide</span>
          </button>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={scrolled ? `${styles.header} ${styles.headerScrolled}` : styles.header}>
          {/* Phones only */}
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className={styles.phoneBrand}>
            <span className={styles.logoBadge}>
              <img className={styles.logo} src={logo} alt="" />
            </span>
            <span className={styles.phoneName}>{schoolName}</span>
          </div>

          {/* Desktop: where you are */}
          <div className={styles.titleBlock}>
            <p className={styles.schoolTitle}>{schoolName}</p>
            <nav className={styles.crumbs} aria-label="Breadcrumb">
              {crumbs.map((crumb) => (
                <span key={crumb.to}>
                  <Link className={styles.crumbLink} to={crumb.to}>{crumb.label}</Link>
                  <span className={styles.crumbSlash}>/</span>
                </span>
              ))}
              <span className={styles.current}>{title}</span>
            </nav>
          </div>

          <div className={styles.spacer} />

          {/* Desktop: the active batch */}
          {activeBatch !== undefined && (
            <Link to="/admin/batches" className={activeBatch ? styles.chip : styles.chipEmpty}>
              <span className={styles.chipDot} aria-hidden="true" />
              {activeBatch ? (
                <>
                  <span className={styles.chipName}>{activeBatch.name}</span>
                  <span className={styles.chipStatus}>{activeBatch.status}</span>
                </>
              ) : (
                <span>No active batch</span>
              )}
            </Link>
          )}

          <div className={styles.account} ref={accountRef}>
            <button
              type="button"
              className={styles.avatar}
              onClick={() => setMenuOpen((value) => !value)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Account menu"
            >
              {initialsOf(admin.email)}
            </button>

            {menuOpen && (
              <div className={styles.menu} role="menu">
                <span className={styles.menuLabel}>Signed in as</span>
                <span className={styles.menuEmail}>{admin.email}</span>
                <span className={styles.menuRole}>{admin.role}</span>
                <button type="button" className={styles.menuSignOut} role="menuitem" onClick={signOut}>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className={styles.content}>
          <div className={styles.pageBody}>
            <Outlet context={{ openTour }} />
          </div>
          <Footer />
        </main>
      </div>

      {tourOpen && <WelcomeTour onClose={closeTour} />}
    </div>
  )
}

export default Layout