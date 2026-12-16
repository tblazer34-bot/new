import { useEffect, useRef } from "react";

/** Draws a scannable Code 128 barcode. Always black on white so scanners can read it. */
export function BarcodeImage({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let alive = true;
    void import("jsbarcode").then(({ default: JsBarcode }) => {
      if (!alive || !ref.current) return;
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height: 56,
        width: 2,
        fontSize: 14,
        margin: 6,
        background: "#ffffff",
        lineColor: "#000000",
      });
    });
    return () => {
      alive = false;
    };
  }, [value]);

  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} className="max-w-full" />;
}
