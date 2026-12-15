import { ArrowUpRight, GraduationCap } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { academyMeUrl, academyPeopleUrl } from '@/lib/academyProfile'
import { ProfileCard } from './ProfileParts'

/**
 * Stands where Personal, Shipping address and Tax address stood (2026-12-15) once the
 * person is in Gio Academy: those details are kept there now. On My profile the button
 * opens their Academy profile; on someone else's profile it opens Academy's People, since
 * the ATS has no Academy id for them.
 */
export function AcademyProfileCard({ self, name }: { self: boolean; name?: string }) {
  const first = name || 'They'
  return (
    <ProfileCard id="card-personal" title="Personal details" icon={GraduationCap} tone="purple">
      <p className="font-inter text-[13px] leading-[1.5] text-[#1F2230]">
        {self ? 'Your' : `${first}’s`} personal details, birthday, shipping address and tax address are kept in Gio Academy.
      </p>
      <p className="mt-1 font-inter text-[11.5px] text-[#6B7080]">
        {self
          ? 'Your bank details and tax IDs stay here for now.'
          : `${first}’s bank details and tax IDs stay here for now.`}
      </p>
      <Button variant="secondary" size="sm" icon={ArrowUpRight} asChild className="mt-4">
        <a href={self ? academyMeUrl() : academyPeopleUrl()} target="_blank" rel="noopener noreferrer">
          Open in Gio Academy
        </a>
      </Button>
    </ProfileCard>
  )
}
