import googleMeetIcon from '@/assets/google-meet-icon.png';
import { cn } from '@/lib/utils';

interface GoogleMeetLogoProps {
  className?: string;
  size?: number;
  /** "" when the words beside it already say Google Meet or Video call. */
  alt?: string;
}

/** Google's own icon file. Never redraw or recolour it; it keeps its proportions inside the square. */
export function GoogleMeetLogo({ className, size = 20, alt = 'Google Meet' }: GoogleMeetLogoProps) {
  return (
    <img
      src={googleMeetIcon}
      alt={alt}
      width={size}
      height={size}
      className={cn('shrink-0 object-contain', className)}
    />
  );
}
