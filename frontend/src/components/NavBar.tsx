import { NavLink } from 'react-router'
import { text } from '../text'
import { linkFocus, navItems } from './navItems'

export default function NavBar() {
  return (
    <nav
      aria-label={text.nav.main}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-[640px]">
        {navItems.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 px-1 py-2 text-xs font-semibold motion-safe:transition-colors ${linkFocus} ${
                  isActive ? 'bg-nav text-ink' : 'text-muted'
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
