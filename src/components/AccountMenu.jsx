import { Link, useNavigate } from 'react-router'
import { LogOut, UserPen } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'

import { useAuth } from '../auth/AuthContext'
import { getUserInitials } from '../utils/initials'
import './AccountMenu.css'

/**
 * The avatar in the signed-in nav. Clicking it opens a small menu:
 * "Edit profile" (the /profile page) and "Log out". Radix handles keyboard
 * use (Enter/Space to open, arrows to move, Esc to close) and focus.
 */
function AccountMenu() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Your account'
  const avatarUrl = user?.user_metadata?.avatar_url

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="nav__avatar account-menu__trigger" aria-label={`Account menu for ${name}`}>
        {avatarUrl ? <img src={avatarUrl} alt="" /> : getUserInitials(user)}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content className="account-menu" align="end" sideOffset={8}>
          <div className="account-menu__who">
            <p className="account-menu__name">{name}</p>
            {user?.email && <p className="account-menu__email">{user.email}</p>}
          </div>

          <DropdownMenu.Separator className="account-menu__separator" />

          <DropdownMenu.Item asChild className="account-menu__item">
            <Link to="/profile">
              <UserPen aria-hidden="true" />
              Edit profile
            </Link>
          </DropdownMenu.Item>

          {/* /logout signs out and goes to the home page. */}
          <DropdownMenu.Item className="account-menu__item" onSelect={() => navigate('/logout')}>
            <LogOut aria-hidden="true" />
            Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export default AccountMenu
