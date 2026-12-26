import styles from './Footer.module.css'
import { useBranding } from '../../lib/BrandingContext'

// variant "light" is for the admin pages, "dark" for the green gradient pages
function Footer({ variant = 'light' }) {
  const { schoolName } = useBranding()
  const year = new Date().getFullYear()

  return (
    <footer className={variant === 'dark' ? `${styles.footer} ${styles.dark}` : styles.footer}>
      <div className={styles.inner}>
        <p className={styles.copyright}>
          © {year} {schoolName}. All rights reserved.
        </p>
        <p className={styles.system}>Student's Supervisor Allocation System (SSAS)</p>
        <p className={styles.author}>Developed by <span style={{color: 'darkblue', fontWeight: 'bold', opacity:'0.7'}}>ThickteaDev</span></p>
        
        
      </div>
    </footer>
  )
}

export default Footer