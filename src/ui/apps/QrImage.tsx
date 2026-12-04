// A QR code for any text, drawn as one SVG path (black on white, level M, with its quiet zone).
// The qrcode library loads on first use, so it stays out of the first download.
import { useEffect, useState } from 'react';

export function QrImage({ text, label, size = 220 }: { text: string; label: string; size?: number }) {
  const [drawn, setDrawn] = useState<{ text: string; side: number; path: string } | null>(null);
  useEffect(() => {
    let alive = true;
    void import('../../core/carriers/qrdraw.ts').then(({ qrMatrix, qrPath, QUIET_ZONE }) => {
      const matrix = qrMatrix(text);
      if (alive) setDrawn({ text, side: matrix.size + 2 * QUIET_ZONE, path: qrPath(matrix) });
    });
    return () => {
      alive = false;
    };
  }, [text]);
  if (!drawn || drawn.text !== text) {
    return (
      <div className="gs-qr gs-qr--wait" style={{ width: size, height: size }}>
        Drawing the code…
      </div>
    );
  }
  return (
    <svg className="gs-qr" width={size} height={size} viewBox={`0 0 ${drawn.side} ${drawn.side}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width={drawn.side} height={drawn.side} fill="#ffffff" />
      <path d={drawn.path} fill="#000000" />
    </svg>
  );
}
