import * as React from 'react'
import { ArrowUpDown, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { sortLabel, type PipelineSortKey, type SortOption } from '@/lib/pipelineSort'

/**
 * The pipeline toolbar's Sort (§19 menu): the button names the order on screen, the
 * chosen option carries the tick, and a second line explains Recommended.
 */
export function PipelineSortMenu({
  value,
  options,
  onChange,
  align = 'start',
}: {
  align?: 'start' | 'end'
  value: PipelineSortKey
  options: SortOption[]
  onChange: (key: PipelineSortKey) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" icon={ArrowUpDown} dropdown>
          Sort: {sortLabel(value)}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} sideOffset={8} className="min-w-[220px]">
        <DropdownMenuLabel>Sort candidates</DropdownMenuLabel>
        {options.map((o) => (
          <React.Fragment key={o.key}>
            {o.divider && <DropdownMenuSeparator />}
            <DropdownMenuItem onSelect={() => onChange(o.key)} className={o.hint ? 'items-start' : undefined}>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.label}</span>
                {o.hint && (
                  <span className="block text-[12px] leading-4 [color:hsl(var(--menu-group-color))]">{o.hint}</span>
                )}
              </span>
              {o.key === value && (
                <span className={o.hint ? 'gio-mrow-check mt-0.5' : 'gio-mrow-check'} aria-hidden>
                  <Check className="h-4 w-4" strokeWidth={2} />
                </span>
              )}
            </DropdownMenuItem>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
