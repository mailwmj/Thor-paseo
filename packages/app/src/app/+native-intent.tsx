// THOR(pair-deep-link): redirect `/pair` deep links to `/` in dual-screen builds so Expo Router
// lands on home instead of Unmatched Route while OfferLinkListener processes the original URL.
import { redirectThorSystemPath, type ThorSystemPathEvent } from "@/dual-native-intent";

export function redirectSystemPath(event: ThorSystemPathEvent): string {
  return redirectThorSystemPath(event);
}
