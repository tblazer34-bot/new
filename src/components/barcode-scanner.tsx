import { tNow, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";

/** Live camera barcode reader. Calls onDetected with the first code it reads. */
export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const callback = useRef(onDetected);
  callback.current = onDetected;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let controls: { stop: () => void } | undefined;
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const video = videoRef.current;
        if (!video || cancelled) return;
        const started = await new BrowserMultiFormatReader().decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video,
          (result) => {
            if (result) callback.current(result.getText());
          },
        );
        if (cancelled) started.stop();
        else controls = started;
      } catch {
        setError(
          tNow("The camera couldn't be opened. Allow camera access, or type the barcode in the box instead."),
        );
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  if (error) {
    return (
      <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
        {error}
      </p>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-md border bg-primary">
      <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-signal" />
      <p className="absolute inset-x-0 bottom-2 text-center font-mono text-xs text-primary-foreground">
        {t("Point the camera at a barcode")}
      </p>
    </div>
  );
}
