"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Flashlight, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Detector = { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string; format: string }>> };

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];

/** Native BarcodeDetector where available (Android Chrome), zxing-wasm ponyfill elsewhere. */
async function createDetector(): Promise<Detector> {
  const g = globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector & { constructor: { getSupportedFormats?: () => Promise<string[]> } } };
  if (g.BarcodeDetector) {
    try {
      const NativeBD = g.BarcodeDetector as unknown as { getSupportedFormats?: () => Promise<string[]> };
      const supported = (await NativeBD.getSupportedFormats?.()) ?? [];
      const formats = FORMATS.filter((f) => supported.includes(f));
      if (formats.includes("ean_13")) return new g.BarcodeDetector({ formats });
    } catch {
      // fall through to ponyfill
    }
  }
  const mod = await import("barcode-detector/ponyfill");
  mod.setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/vendor/zxing_reader.wasm" : prefix + path),
  });
  return new mod.BarcodeDetector({ formats: FORMATS as never });
}

export function beep(): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 1500;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    osc.onended = () => void ctx.close();
  } catch {
    /* ignore */
  }
  navigator.vibrate?.(60);
}

/**
 * Camera barcode scanner in a dialog.
 * `continuous` keeps the camera open for scanning many items (same code is ignored for 2.5 s).
 */
export function BarcodeScannerDialog({
  open,
  onOpenChange,
  onDetected,
  continuous = false,
  title = "Scan barcode",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (code: string) => void;
  continuous?: boolean;
  title?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [error, setError] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      setError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorchAvailable(Boolean(caps.torch));
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        const detector = await createDetector();

        const tick = async () => {
          if (cancelled) return;
          if (video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const code = codes[0]?.rawValue?.trim();
              if (code) {
                const now = Date.now();
                const dup = code === lastRef.current.code && now - lastRef.current.at < 2500;
                if (!dup) {
                  lastRef.current = { code, at: now };
                  beep();
                  setLastCode(code);
                  onDetectedRef.current(code);
                  if (!continuous) {
                    onOpenChange(false);
                    return;
                  }
                }
              }
            } catch {
              /* frame not ready */
            }
          }
          timer = setTimeout(tick, 180);
        };
        void tick();
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access in the browser settings, or use a handheld scanner / type the code."
            : name === "NotFoundError"
              ? "No camera found on this device. Use a handheld barcode scanner or type the code."
              : "Could not start the camera. The page must be opened over HTTPS (or localhost).",
        );
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stop();
      setTorch(false);
      setLastCode(null);
    };
  }, [open, continuous, onOpenChange, stop]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorchAvailable(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanBarcode className="size-5 text-brand" /> {title}
          </DialogTitle>
          <DialogDescription>Point the camera at the barcode. Hold steady about 10–15 cm away.</DialogDescription>
        </DialogHeader>
        {error ? (
          <div className="flex flex-col items-center gap-2 rounded-lg bg-muted p-6 text-center text-sm">
            <CameraOff className="size-6 text-muted-foreground" />
            {error}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
              <div className="absolute inset-x-2 top-1/2 h-0.5 animate-pulse bg-red-500" />
            </div>
            {lastCode ? (
              <div className="absolute inset-x-0 bottom-0 bg-black/70 px-3 py-2 text-center font-mono text-sm text-white">
                ✓ {lastCode}
              </div>
            ) : null}
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Camera className="size-3.5" /> {continuous ? "Continuous mode — keep scanning" : "Closes after one scan"}
          </span>
          {torchAvailable ? (
            <Button variant="outline" size="sm" onClick={toggleTorch}>
              <Flashlight /> {torch ? "Light off" : "Light on"}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Handheld USB/Bluetooth scanners "type" the code very fast and press Enter.
 * This listens globally (outside text fields) and reports a scanned code.
 */
export function useKeyboardScanner(onScan: (code: string) => void, enabled = true): void {
  const cb = useRef(onScan);
  useEffect(() => {
    cb.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) &&
        !target.dataset.scannerTarget;
      if (inField) return;
      const now = performance.now();
      if (now - last > 60) buffer = "";
      last = now;
      if (e.key === "Enter") {
        if (buffer.length >= 6) {
          e.preventDefault();
          cb.current(buffer);
        }
        buffer = "";
        return;
      }
      if (e.key.length === 1 && /[0-9A-Za-z\-.]/.test(e.key)) buffer += e.key;
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);
}

/** EAN-13 / EAN-8 / UPC-A check-digit validation (other formats pass through). */
export function isValidRetailBarcode(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13].includes(code.length)) return true;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}
