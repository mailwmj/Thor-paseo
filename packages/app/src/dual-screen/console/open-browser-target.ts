// THOR(files-browser): one place to send an address to. P2-15 swaps the system browser for the
// upper screen's browser tab; until then a service address opens outside the app.
import { openServiceUrl } from "@/utils/open-service-url";

export async function openBrowserTarget(url: string): Promise<void> {
  await openServiceUrl(url);
}
