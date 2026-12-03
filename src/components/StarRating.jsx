import { Star } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Read-only rating: "★ 4.8 (12 reviews)", or "No ratings yet".
 *   <StarRating value={4.8} count={12} />
 */
export function StarRating({ value, count = 0, label = 'review', className }) {
  if (!count || value == null) {
    return <span className={cn('text-small text-muted-foreground', className)}>No ratings yet</span>
  }
  return (
    <span className={cn('inline-flex items-center gap-1 text-small text-muted-foreground', className)}>
      <Star className="size-3.5 fill-warning text-warning" aria-hidden="true" />
      <span className="text-foreground">{value.toFixed(1)}</span>
      <span className="visually-hidden"> out of 5,</span>
      <span>
        ({count} {count === 1 ? label : `${label}s`})
      </span>
    </span>
  )
}

/** Five small stars for one review, filled up to `value`. */
export function Stars({ value, className }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn('size-3.5', n <= value ? 'fill-warning text-warning' : 'text-control')}
        />
      ))}
    </span>
  )
}

const STAR_WORDS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Great']

/**
 * Pick 1-5 stars. Real radio buttons under the stars, so arrow keys and
 * screen readers work.
 */
export function StarInput({ value, onChange, name, legend, describedBy }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" aria-describedby={describedBy}>
      <legend className="p-0 text-sm font-semibold">{legend}</legend>
      <div className="flex items-center gap-3">
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="group relative flex size-11 cursor-pointer items-center justify-center rounded-control has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                name={name}
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                className="visually-hidden"
              />
              <Star
                aria-hidden="true"
                className={cn(
                  'size-7 transition-colors',
                  n <= value ? 'fill-warning text-warning' : 'text-control group-hover:text-muted-foreground',
                )}
              />
              <span className="visually-hidden">
                {n} {n === 1 ? 'star' : 'stars'}, {STAR_WORDS[n]}
              </span>
            </label>
          ))}
        </div>
        <span className="text-small text-muted-foreground" aria-hidden="true">
          {STAR_WORDS[value] ?? ''}
        </span>
      </div>
    </fieldset>
  )
}
