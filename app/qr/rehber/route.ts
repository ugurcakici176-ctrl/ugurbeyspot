import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { INSTAGRAM_URL } from "@/lib/qr-links";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-static";

// Telefona "Rehbere kaydet" için vCard (iOS ve Android doğrudan açar).
export function GET() {
  const c = DEFAULT_SITE_SETTINGS.contact;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:;Uğurbey Spot;;;",
    "FN:Uğurbey Spot",
    "ORG:Uğurbey Spot",
    "TITLE:İkinci el eşya alım-satım",
    "TEL;TYPE=CELL,VOICE:+905520715689",
    `EMAIL;TYPE=INTERNET:${c.email}`,
    "ADR;TYPE=WORK:;;Erenler Mah. Keçeciler Cd. No: 249;Karatay;Konya;42050;Türkiye",
    `URL:${SITE_URL}`,
    `X-SOCIALPROFILE;TYPE=instagram:${INSTAGRAM_URL}`,
    "NOTE:Konya ikinci el beyaz eşya\\, mobilya ve elektronik. Eşyanızı değerinde alırız.",
    "END:VCARD",
  ];

  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ugurbey-spot.vcf"',
      "Cache-Control": "public, max-age=86400",
    },
  });
}
