/** The app's own address. QR links (#p= pages, #inv= page lists) open Ghost Signal itself. */
export function appOrigin(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}
