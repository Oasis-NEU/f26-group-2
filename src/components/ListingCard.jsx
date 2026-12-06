import { Link } from 'react-router'
import { Heart } from 'lucide-react'

import { useAuth } from '@/auth/AuthContext'
import { useSavedListings } from '@/hooks/useSavedListings'
import { cn } from '@/lib/utils'
import { isPastEvent } from '@/utils/eventDate'

function formatPrice(cents) {
  if (cents === 0) return 'Free'
  // Trade-only listings have no price (null), which would otherwise show "$0".
  if (cents == null) return 'Trade only'
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

/**
 * Listing card — photo (4:3), price, title (2 lines max), condition, area, time ago.
 * States: default, hover (border + photo zoom), sold (`status: 'sold'` → greyed, "Sold" label).
 * Signed-in members also get a save heart on the photo's top-right corner (KAN-58), except on
 * their own listings. Pass `showSave={false}` to leave it out.
 */
function ListingCard({ listing, className, showSave = true }) {
  const { session, user } = useAuth()
  const saved = useSavedListings()
  const sold = listing.status === 'sold'
  // Past-event tickets are only left on the Saved page (KAN-62).
  const pastEvent = !sold && isPastEvent(listing.event_date)
  const faded = sold || pastEvent
  const tradeOk = !faded && listing.payment_methods?.includes('Open to trade')
  const canSave = showSave && Boolean(session) && listing.seller_id !== user?.id
  const isSaved = canSave && saved.isSaved(listing.id)

  // Details are members-only, so logged-out visitors go to log in instead.
  // The heart is a sibling of the link (a button can't go inside a link),
  // laid over the photo.
  return (
    <div className={cn('relative flex min-w-0 flex-col', className)}>
      <Link
        to={session ? `/listings/${listing.id}` : '/login'}
        state={session ? undefined : { from: `/listings/${listing.id}` }}
        aria-label={sold ? `${listing.title} (sold)` : pastEvent ? `${listing.title} (event passed)` : undefined}
        className={cn(
          'group flex min-w-0 flex-col gap-2 rounded-card border border-transparent bg-card p-2 text-foreground transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          faded ? 'opacity-60' : 'hover:border-border-strong',
        )}
      >
        <div className="relative aspect-[4/3] overflow-hidden rounded-control bg-muted">
          {listing.image_url ? (
            <img
              src={listing.image_url}
              alt=""
              loading="lazy"
              className={cn(
                'block size-full object-cover transition-transform duration-300',
                faded ? 'grayscale' : 'group-hover:scale-[1.03]',
              )}
            />
          ) : (
            <span className="flex size-full items-center justify-center text-small text-muted-foreground">
              {listing.category}
            </span>
          )}

          {sold && (
            <span className="absolute top-2 left-2 rounded-full bg-success px-2 py-1 text-small text-white">
              Sold
            </span>
          )}
          {pastEvent && (
            <span className="absolute top-2 left-2 rounded-full bg-foreground px-2 py-1 text-small text-background">
              Event passed
            </span>
          )}
          {tradeOk && (
            <span className="absolute right-2 bottom-2 rounded-full bg-foreground px-2 py-1 text-small text-background">
              Trade OK
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1 px-1 pb-1 [overflow-wrap:anywhere]">
          <p className={cn('text-price', sold && 'text-muted-foreground line-through')}>
            {formatPrice(listing.price_cents)}
          </p>
          <p className="line-clamp-2 text-sm leading-5">{listing.title}</p>
          <p className="truncate text-small text-muted-foreground">
            {[listing.condition, listing.location_label, listing.posted_ago]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </Link>
      {canSave && (
        <button
          type="button"
          aria-label={`Save ${listing.title}`}
          aria-pressed={isSaved}
          onClick={() => saved.toggleSave(listing)}
          className={cn(
            'group/save absolute top-2 right-2 m-0 flex size-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0',
            'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ring',
          )}
        >
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm transition-colors group-hover/save:bg-black/75',
              isSaved ? 'text-primary' : 'text-white',
            )}
          >
            <Heart className="size-[18px]" fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  )
}

export default ListingCard
