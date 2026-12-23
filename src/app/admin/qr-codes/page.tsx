"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, RefreshCw, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface VehicleQrItem {
  _id: string;
  vehicleNumber: string;
  vehicleType: string;
  brand: string;
  model: string;
  status: string;
  qrRawToken: string | null;
}

export default function AdminQrCodesPage() {
  const [vehicles, setVehicles] = useState<VehicleQrItem[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const generateImages = async (list: VehicleQrItem[]) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const imgs: Record<string, string> = {};
    for (const v of list) {
      if (v.qrRawToken) {
        const url = `${origin}/vehicle/${v.qrRawToken}`;
        imgs[v._id] = await QRCode.toDataURL(url, {
          width: 320,
          margin: 2,
          color: { dark: "#0f294a", light: "#ffffff" },
        });
      }
    }
    setQrImages(imgs);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/vehicles");
      if (res.ok) {
        const json = await res.json();
        const list = json.vehicles || [];
        setVehicles(list);
        await generateImages(list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRegenerate = async (v: VehicleQrItem) => {
    if (
      !confirm(
        `Regenerate QR code for ${v.vehicleNumber}? The old printed QR sticker will stop working immediately.`
      )
    )
      return;

    const res = await fetch(`/api/admin/vehicles/${v._id}/regenerate-qr`, {
      method: "POST",
    });
    if (!res.ok) {
      toast.error("Failed to regenerate QR code.");
      return;
    }
    toast.success(`New QR code generated for ${v.vehicleNumber}`);
    await load();
  };

  const handleDownload = (v: VehicleQrItem) => {
    const dataUrl = qrImages[v._id];
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `QR-${v.vehicleNumber.replace(/\s+/g, "_")}.png`;
    a.click();
  };

  return (
    <AdminShell
      title="QR Code Management"
      subtitle="Download, print vehicle labels, or regenerate compromised QR codes"
    >
      <div className="flex justify-end no-print">
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print All QR Labels
        </Button>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <Card key={v._id} className="break-inside-avoid">
              <CardHeader className="pb-2 text-center">
                <div className="flex items-center justify-between">
                  <Badge variant="info">{v.vehicleType}</Badge>
                  <Badge variant={v.status === "INACTIVE" ? "danger" : "outline"}>
                    {v.status}
                  </Badge>
                </div>
                <CardTitle className="text-xl pt-2">{v.vehicleNumber}</CardTitle>
                <p className="text-xs text-slate-500">
                  {v.brand} {v.model}
                </p>
              </CardHeader>
              <CardContent className="flex flex-col items-center space-y-4">
                {qrImages[v._id] ? (
                  <div className="rounded-2xl border-2 border-[#0f294a]/20 bg-white p-3 shadow-sm">
                    <img
                      src={qrImages[v._id]}
                      alt={`QR for ${v.vehicleNumber}`}
                      className="h-48 w-48"
                    />
                  </div>
                ) : (
                  <div className="h-48 w-48 flex items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
                    No QR token
                  </div>
                )}

                <p className="text-[11px] font-semibold text-slate-500 text-center">
                  Scan to start or complete vehicle trip
                </p>

                <div className="flex flex-wrap justify-center gap-2 w-full no-print">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(v)}
                    disabled={!qrImages[v._id]}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  {v.qrRawToken && (
                    <a
                      href={`/vehicle/${v.qrRawToken}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button variant="secondary" size="sm">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Test Link
                      </Button>
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-amber-700 hover:bg-amber-50"
                    onClick={() => handleRegenerate(v)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

