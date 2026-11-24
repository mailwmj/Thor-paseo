// THOR(pair-deep-link): in dual-screen builds redirect `/pair` deep links to `/` so Expo Router
// lands on home instead of Unmatched Route while OfferLinkListener processes the original URL; in
// single-screen builds export `undefined` so Expo Router skips `await redirectSystemPath(...)` in
// `link/linking.js` and preserves synchronous single-screen deep-link delivery.
import { redirectThorSystemPath } from "@/dual-native-intent";

export const redirectSystemPath = redirectThorSystemPath;
