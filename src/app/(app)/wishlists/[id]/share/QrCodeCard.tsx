import { QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

interface QrCodeCardProps {
  publicUrl: string;
  isPublic: boolean;
  archived: boolean;
}

/**
 * QR card for the public list link. It only renders while the list is live, so
 * a private or archived list never shows a scannable code.
 *
 * The SVG is generated on the server from the same link the copy button uses.
 * It sits on white because dark-on-dark codes often fail to scan.
 */
export async function QrCodeCard({ publicUrl, isPublic, archived }: QrCodeCardProps) {
  if (!isPublic || archived) return null;

  let svg: string;
  try {
    svg = await QRCode.toString(publicUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      errorCorrectionLevel: 'M',
      color: { dark: '#08060f', light: '#ffffff' },
    });
  } catch {
    return null;
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <QrCode className="text-accent h-4 w-4" aria-hidden />
          Scan to open
        </CardTitle>
        <CardDescription>
          Point a phone camera at the code to open this list. No account is needed to read it.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div
          role="img"
          aria-label={`QR code for ${publicUrl}`}
          className="w-40 shrink-0 self-center rounded-xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div className="min-w-0">
          <p className="text-foreground text-sm font-medium">Scan to open the public list.</p>
          <p className="text-muted-foreground mt-1 font-mono text-[11px] break-all">{publicUrl}</p>
          <p className="text-muted-foreground mt-2 text-xs">
            The code works while the list stays public and not archived.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
