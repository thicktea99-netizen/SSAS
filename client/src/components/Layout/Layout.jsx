import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import styles from './Layout.module.css'
import { useBranding } from '../../lib/BrandingContext'
import { useAuth } from '../../lib/AuthContext'

function Layout() {
  const { admin, isRoot, signOut } = useAuth()
  const { logo } = useBranding()
  const [open, setOpen] = useState(false) // is the phone menu open?

  const close = () => setOpen(false)

  // Close the menu when the Esc key is pressed
  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const linkClass = ({ isActive }) =>
    isActive ? `${styles.link} ${styles.active}` : styles.link

  return (
    <div className={styles.shell}>
      {/* Phones: slim top bar with the hamburger button */}
      <header className={styles.topbar}>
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
        <span className={styles.logoBadge}>
          <img className={styles.logo} src={logo} alt="" />
        </span>
        <span className={styles.brandName}>SSAS</span>
      </header>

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

          <NavLink to="/admin/supervisors" className={linkClass} onClick={close}
          >
            Supervisors
          </NavLink>

          <NavLink to="/admin/batches" className={linkClass} onClick={close}
          >
            Batches
          </NavLink>




            {isRoot && (
            <>
              <NavLink to="/admin/admins" className={linkClass} onClick={close}>Admins</NavLink>
              <NavLink to="/admin/settings" className={linkClass} onClick={close}>Settings</NavLink>
            </>
          )}
        </nav>

        <div className={styles.user}>
          <span className={styles.email}>{admin.email}</span>
          <span className={styles.role}>{admin.role}</span>
          <button type="button" className={styles.signOut} onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className={styles.content}>
        <Outlet />
      </main>
    </div>
  )
}

export default Layout