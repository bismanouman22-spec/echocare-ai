import { Outlet, useLocation } from 'react-router-dom'
import { useRevealOnScroll } from '../hooks/useReveal'
import { Ambient } from './Ambient'
import { ScrollProgress } from './ScrollProgress'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

export function PublicLayout() {
  const location = useLocation()
  useRevealOnScroll('.public-shell', location.pathname)

  return (
    <div className="public-shell relative flex min-h-screen flex-col overflow-x-hidden bg-app text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <SiteHeader />

      <main id="main-content" className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div key={location.pathname} className="animate-page-in">
          <Outlet />
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
