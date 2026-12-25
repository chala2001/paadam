import { NavLink } from 'react-router'
import { APP_NAME } from '../config'
import LogoMark from './LogoMark'
import { text } from '../text'
import { linkFocus, navItems } from './navItems'

export default function SideNav() {
  return (
    <nav
      aria-label={text.nav.main}
      className="hidden w-[220px] shrink-0 flex-col gap-4 border-r border-line bg-white p-4 lg:flex"
    >
      <p className="flex items-center gap-2 font-heading text-2xl font-bold text-ink">
        <LogoMark size={32} />
        {APP_NAME}
      </p>
      <ul className="flex flex-col gap-1">
        {navItems.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 font-semibold motion-safe:transition-colors ${linkFocus} ${
                  isActive ? 'bg-nav text-ink' : 'text-muted hover:bg-pale'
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
