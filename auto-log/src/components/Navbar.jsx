
import { Link, useLocation } from 'react-router-dom'
import { useState } from 'react'
import { supabase } from '../supabaseClient'

function Navbar({ session }) {
  const location = useLocation()
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const navItems = [
    { label: 'Dashboard', path: '/dashboard' },
    { label: 'Vehicles', path: '/vehicles' },
    { label: 'Fuel Logs', path: '/FuelLogs' },
    { label: 'Service Logs', path: '/ServiceLogs' },
    { label: 'Maintenance', path: '/maintenance' },
    { label: 'Trip Planner', path: '/TripPlanner' },
  ]

  const isActive = (path) => location.pathname === path

  const closeMenu = () => setIsMenuOpen(false)

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut()

    if (error) {
      console.error('Error logging out:', error)
    } else {
      closeMenu()
    }
  }

  return (
    <nav className="sticky top-0 z-50 border-b border-neutral-800 bg-neutral-950 text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link
          to={session ? '/dashboard' : '/login'}
          onClick={closeMenu}
          className="py-4 text-xl font-bold tracking-tight"
        >
          Rig<span className="text-amber-400">Ready</span>
        </Link>

        {session && (
          <div className="hidden items-center gap-5 lg:flex">
            {navItems.map(({ label, path }) => (
              <Link
                key={path}
                to={path}
                className={`border-b-2 py-5 text-sm transition-colors ${
                  isActive(path)
                    ? 'border-amber-400 text-amber-400'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
        )}

        <div className="hidden items-center gap-4 lg:flex">
          {session ? (
            <>
              <span className="max-w-48 truncate text-sm text-neutral-400">
                {session.user.email}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                className="text-sm text-neutral-300 transition-colors hover:text-amber-400"
              >
                Log out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="text-sm font-medium text-amber-400 hover:text-amber-300"
            >
              Log in →
            </Link>
          )}
        </div>

        <button
          type="button"
          aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen((open) => !open)}
          className="py-3 text-2xl text-neutral-200 lg:hidden"
        >
          {isMenuOpen ? '×' : '☰'}
        </button>
      </div>

      {isMenuOpen && (
        <div className="border-t border-neutral-800 px-5 py-3 lg:hidden">
          {session ? (
            <>
              {navItems.map(({ label, path }) => (
                <Link
                  key={path}
                  to={path}
                  onClick={closeMenu}
                  className={`block border-b border-neutral-900 py-3 text-sm ${
                    isActive(path)
                      ? 'text-amber-400'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {label}
                </Link>
              ))}

              <p className="truncate pt-4 text-xs text-neutral-500">
                {session.user.email}
              </p>

              <button
                type="button"
                onClick={handleLogout}
                className="py-3 text-sm text-neutral-300 hover:text-amber-400"
              >
                Log out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              onClick={closeMenu}
              className="block py-3 text-sm text-amber-400"
            >
              Log in →
            </Link>
          )}
        </div>
      )}
    </nav>
  )
}

export default Navbar
