import { useState } from 'react'
import { Ban } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '../auth/AuthContext'
import { blockUser, unblockUser } from '../data/blocks'
import { Button } from './ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import './Report.css'

/**
 * "Block" / "Unblock" next to Report (KAN-59). Blocking asks first;
 * unblocking doesn't. The parent keeps the state (see useBlock), so a chat
 * can swap its message box for a note.
 *   <BlockButton otherId={id} name="Maya" blocked={blocked} onChange={setBlocked} />
 */
function BlockButton({ otherId, name, blocked, onChange, className = '' }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleBlock() {
    setBusy(true)
    try {
      await blockUser(user.id, otherId)
      onChange(true)
      setOpen(false)
      toast(`You blocked ${name}.`)
    } catch (error) {
      console.error(error.cause ?? error)
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUnblock() {
    setBusy(true)
    try {
      await unblockUser(user.id, otherId)
      onChange(false)
      toast(`You unblocked ${name}.`)
    } catch (error) {
      console.error(error.cause ?? error)
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  // Still checking: nothing to show yet.
  if (blocked === null) return null

  if (blocked) {
    return (
      <button
        className={`report-button ${className}`.trim()}
        type="button"
        disabled={busy}
        onClick={handleUnblock}
      >
        <Ban aria-hidden="true" />
        Unblock {name}
      </button>
    )
  }

  return (
    <>
      <button className={`report-button ${className}`.trim()} type="button" onClick={() => setOpen(true)}>
        <Ban aria-hidden="true" />
        Block {name}
      </button>

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block {name}?</DialogTitle>
            <DialogDescription>
              Neither of you will be able to message the other or send trade offers. Your past
              messages stay, and {name} isn’t told. You can unblock them any time from your profile.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" loading={busy} onClick={handleBlock}>
              Block
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default BlockButton
