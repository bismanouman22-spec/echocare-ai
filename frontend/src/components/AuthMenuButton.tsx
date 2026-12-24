import { Menu } from 'lucide-react'
import { useState } from 'react'
import { MenuDrawer } from './MenuDrawer'

export function AuthMenuButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`menu-toggle shrink-0 ${open ? 'is-active' : ''}`}
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="site-menu-drawer"
        title="Menu"
      >
        <Menu size={19} />
      </button>
      <MenuDrawer open={open} onClose={() => setOpen(false)} variant="public" />
    </>
  )
}
