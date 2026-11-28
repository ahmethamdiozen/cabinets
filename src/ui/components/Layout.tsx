import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Dolap Hesap
        </Link>
        <span className="spacer" />
        <Link to="/kesim-listesi" className="navlink">
          Kesim listesi
        </Link>
        <Link to="/ayarlar" className="navlink">
          Ayarlar
        </Link>
      </header>
      <main>{children}</main>
    </>
  )
}
