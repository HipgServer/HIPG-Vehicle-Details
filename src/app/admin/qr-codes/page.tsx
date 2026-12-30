"use client";

import { useEffect, useState, useMemo } from "react";
import QRCode from "qrcode";
import {
  Download,
  Printer,
  RefreshCw,
  Loader2,
  ExternalLink,
  Plus,
  QrCode as QrCodeIcon,
  Copy,
  CheckCircle2,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";

interface VehicleQrItem {
  _id: string;
  vehicleNumber: string;
  vehicleType: string;
  brand: string;
  model: string;
  fuelType?: string;
  tankCapacity?: number;
  status: string;
  qrRawToken: string | null;
}

const DEFAULT_TYPES = ["Prime Mover", "Car", "Van", "Bus", "Truck", "Other"];

export default function AdminQrCodesPage() {
  const [vehicles, setVehicles] = useState<VehicleQrItem[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(DEFAULT_TYPES);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Generate QR modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    vehicle: VehicleQrItem;
    qrDataUrl: string;
    scanUrl: string;
  } | null>(null);

  const [form, setForm] = useState({
    vehicleNumber: "",
    vehicleType: "Truck",
    brand: "",
    model: "",
    fuelType: "Diesel" as "Diesel" | "Petrol" | "Electric" | "Hybrid" | "CNG",
    tankCapacity: "100",
    vendor: "",
    description: "",
    notes: "",
  });

  const generateImages = async (list: VehicleQrItem[]) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const imgs: Record<string, string> = {};
    for (const v of list) {
      if (v.qrRawToken) {
        const url = `${origin}/vehicle/${v.qrRawToken}`;
        imgs[v._id] = await QRCode.toDataURL(url, {
          width: 400,
          margin: 2,
          color: { dark: "#0b1f3a", light: "#ffffff" },
        });
      }
    }
    setQrImages(imgs);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [vRes, sRes] = await Promise.all([
        fetch("/api/admin/vehicles"),
        fetch("/api/admin/settings"),
      ]);
      if (vRes.ok) {
        const json = await vRes.json();
        const list = json.vehicles || [];
        setVehicles(list);
        await generateImages(list);
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        if (sJson.setting?.vehicleTypes?.length) {
          setVehicleTypes(sJson.setting.vehicleTypes);
          setForm((prev) => ({
            ...prev,
            vehicleType: sJson.setting.vehicleTypes.includes(prev.vehicleType)
              ? prev.vehicleType
              : sJson.setting.vehicleTypes[0],
          }));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.vehicleNumber.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q)
    );
  }, [vehicles, searchQuery]);

  const openGenerateModal = () => {
    setCreatedResult(null);
    setForm({
      vehicleNumber: "",
      vehicleType: vehicleTypes[0] || "Truck",
      brand: "",
      model: "",
      fuelType: "Diesel",
      tankCapacity: "100",
      vendor: "",
      description: "",
      notes: "",
    });
    setModalOpen(true);
  };

  const handleGenerateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to generate QR code.");
        return;
      }

      const created: VehicleQrItem = json.vehicle;
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const scanUrl = `${origin}/vehicle/${created.qrRawToken}`;
      const qrDataUrl = await QRCode.toDataURL(scanUrl, {
        width: 480,
        margin: 2,
        color: { dark: "#0b1f3a", light: "#ffffff" },
      });

      setCreatedResult({ vehicle: created, qrDataUrl, scanUrl });
      toast.success(`QR code generated for ${created.vehicleNumber}!`);
      await load();
    } catch {
      toast.error("Network error while generating QR code.");
    } finally {
      setGenerating(false);
    }
  };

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

  const handleDownload = (vehicleNumber: string, dataUrl?: string) => {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `QR-${vehicleNumber.replace(/\s+/g, "_")}.png`;
    a.click();
  };

  const handleCopyLink = async (rawToken: string | null) => {
    if (!rawToken) return;
    const url = `${window.location.origin}/vehicle/${rawToken}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Scan URL copied to clipboard!");
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const handlePrintSingle = (v: VehicleQrItem, dataUrl?: string) => {
    if (!dataUrl) return;
    const win = window.open("", "_blank", "width=460,height=600");
    if (!win) {
      toast.error("Popup blocked. Allow popups to print label.");
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>QR Label - ${v.vehicleNumber}</title>
          <style>
            body { font-family: Arial, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #fff; }
            .label { border: 3px solid #0b1f3a; border-radius: 18px; padding: 24px 28px; text-align: center; width: 320px; }
            .brand { font-size: 13px; font-weight: bold; color: #1565d8; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 6px; }
            .plate { font-size: 26px; font-weight: 800; color: #0b1f3a; margin: 0; }
            .meta { font-size: 13px; color: #475569; margin: 4px 0 16px; }
            img { width: 220px; height: 220px; display: block; margin: 0 auto 14px; }
            .footer { font-size: 12px; color: #0b1f3a; font-weight: 600; }
          </style>
        </head>
        <body>
          <div class="label">
            <div class="brand">Vehicle Daily Log</div>
            <p class="plate">${v.vehicleNumber}</p>
            <p class="meta">${v.vehicleType} • ${v.brand} ${v.model}</p>
            <img src="${dataUrl}" alt="QR Code" />
            <div class="footer">Scan to start or complete trip</div>
          </div>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <AdminShell
      title="QR Code Management"
      subtitle="Generate new vehicle QR codes, download, print labels, or regenerate compromised tokens"
    >
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center no-print">
        <div className="relative max-w-sm w-full">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search vehicle number, type, brand..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 rounded-full"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={openGenerateModal}>
            <Plus className="h-4 w-4" />
            Generate QR Code
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print All Labels
          </Button>
        </div>
      </div>

      {/* Existing QR Codes Grid */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#1565d8]" />
        </div>
      ) : filteredVehicles.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#1565d8]">
            <QrCodeIcon className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-[#0b1f3a]">No matching QR codes found</p>
          <p className="text-xs text-slate-500">
            Click &ldquo;Generate QR Code&rdquo; to register a vehicle and create its QR sticker.
          </p>
          <div>
            <Button onClick={openGenerateModal}>
              <Plus className="h-4 w-4" />
              Generate QR Code
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredVehicles.map((v) => (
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
                  <div className="rounded-2xl border-2 border-[#0b1f3a]/15 bg-white p-3 shadow-xs">
                    <img
                      src={qrImages[v._id]}
                      alt={`QR for ${v.vehicleNumber}`}
                      className="h-44 w-44"
                    />
                  </div>
                ) : (
                  <div className="h-44 w-44 flex items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
                    No QR token
                  </div>
                )}

                <p className="text-[11px] font-semibold text-slate-500 text-center">
                  Scan to start or complete vehicle trip
                </p>

                <div className="flex flex-wrap justify-center gap-1.5 w-full no-print">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownload(v.vehicleNumber, qrImages[v._id])}
                    disabled={!qrImages[v._id]}
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePrintSingle(v, qrImages[v._id])}
                    disabled={!qrImages[v._id]}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopyLink(v.qrRawToken)}
                    disabled={!v.qrRawToken}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </Button>
                  {v.qrRawToken && (
                    <a
                      href={`/vehicle/${v.qrRawToken}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button variant="secondary" size="sm">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Test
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

      {/* Generate New QR Code Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 no-print">
          <Card className="w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <QrCodeIcon className="h-5 w-5 text-[#1565d8]" />
                {createdResult ? "QR Code Generated!" : "Generate Vehicle QR Code"}
              </CardTitle>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>

            <CardContent>
              {createdResult ? (
                <div className="flex flex-col items-center text-center space-y-4 py-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Vehicle Registered & QR Ready
                  </span>

                  <div className="rounded-3xl border-2 border-[#0b1f3a]/15 bg-white p-5 shadow-md space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#1565d8]">
                      Vehicle Daily Log
                    </p>
                    <p className="text-2xl font-extrabold text-[#0b1f3a]">
                      {createdResult.vehicle.vehicleNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      {createdResult.vehicle.vehicleType} • {createdResult.vehicle.brand}{" "}
                      {createdResult.vehicle.model}
                    </p>
                    <img
                      src={createdResult.qrDataUrl}
                      alt={`QR for ${createdResult.vehicle.vehicleNumber}`}
                      className="mx-auto h-52 w-52 rounded-xl"
                    />
                    <p className="text-[11px] font-semibold text-slate-500">
                      Scan to start or complete vehicle trip
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2 w-full">
                    <Button
                      onClick={() =>
                        handleDownload(
                          createdResult.vehicle.vehicleNumber,
                          createdResult.qrDataUrl
                        )
                      }
                    >
                      <Download className="h-4 w-4" />
                      Download PNG
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        handlePrintSingle(createdResult.vehicle, createdResult.qrDataUrl)
                      }
                    >
                      <Printer className="h-4 w-4" />
                      Print Label
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleCopyLink(createdResult.vehicle.qrRawToken)}
                    >
                      <Copy className="h-4 w-4" />
                      Copy Link
                    </Button>
                    <a
                      href={createdResult.scanUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button variant="secondary">
                        <ExternalLink className="h-4 w-4" />
                        Test Link
                      </Button>
                    </a>
                  </div>

                  <div className="flex gap-2 w-full pt-2 border-t border-slate-100">
                    <Button
                      variant="ghost"
                      className="flex-1"
                      onClick={() => openGenerateModal()}
                    >
                      + Generate Another
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setModalOpen(false)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleGenerateQr} className="space-y-3.5 pt-2">
                  <p className="text-xs text-slate-500">
                    Enter vehicle details below. A secure, unique QR token will be created and
                    stored in MongoDB. Sensitive details are never encoded inside the QR image.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Vehicle Number *</Label>
                      <Input
                        required
                        placeholder="WP ABC-1234"
                        value={form.vehicleNumber}
                        onChange={(e) =>
                          setForm({ ...form, vehicleNumber: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Vehicle Type *</Label>
                      <select
                        value={form.vehicleType}
                        onChange={(e) =>
                          setForm({ ...form, vehicleType: e.target.value })
                        }
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#1565d8] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      >
                        {vehicleTypes.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Brand *</Label>
                      <Input
                        required
                        placeholder="e.g. Isuzu / Toyota"
                        value={form.brand}
                        onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Model *</Label>
                      <Input
                        required
                        placeholder="e.g. NPR / Hino"
                        value={form.model}
                        onChange={(e) => setForm({ ...form, model: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Fuel Type *</Label>
                      <select
                        value={form.fuelType}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            fuelType: e.target.value as typeof form.fuelType,
                          })
                        }
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-[#1565d8] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      >
                        {["Diesel", "Petrol", "Electric", "Hybrid", "CNG"].map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Tank Capacity (L) *</Label>
                      <Input
                        required
                        type="number"
                        min={1}
                        value={form.tankCapacity}
                        onChange={(e) =>
                          setForm({ ...form, tankCapacity: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label>Vendor / Supplier (Optional)</Label>
                    <Input
                      placeholder="e.g. Toyota Lanka / ABC Rentals / Company Owned"
                      value={form.vendor}
                      onChange={(e) =>
                        setForm({ ...form, vendor: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Description (Optional)</Label>
                    <Input
                      placeholder="e.g. Primary cargo truck"
                      value={form.description}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Additional Notes (Optional)</Label>
                    <Textarea
                      placeholder="Any special notes..."
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setModalOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={generating}>
                      {generating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <QrCodeIcon className="h-4 w-4" />
                          Generate QR Code
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AdminShell>
  );
}
