"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export default function AdminSettingsPage() {
  const [companyName, setCompanyName] = useState("FleetLog QR");
  const [vehicleTypesStr, setVehicleTypesStr] = useState(
    "Prime Mover, Car, Van, Bus, Truck, Other"
  );
  const [requireOdometerPhoto, setRequireOdometerPhoto] = useState(false);
  const [maxImageSizeMb, setMaxImageSizeMb] = useState("10");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((json) => {
        if (json.setting) {
          setCompanyName(json.setting.companyName || "FleetLog QR");
          setVehicleTypesStr((json.setting.vehicleTypes || []).join(", "));
          setRequireOdometerPhoto(Boolean(json.setting.requireOdometerPhoto));
          setMaxImageSizeMb(String(json.setting.maxImageSizeMb || 10));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const vehicleTypes = vehicleTypesStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          vehicleTypes,
          requireOdometerPhoto,
          maxImageSizeMb: Number(maxImageSizeMb),
        }),
      });
      if (!res.ok) {
        toast.error("Failed to update settings");
        return;
      }
      toast.success("System settings saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell title="Settings" subtitle="Configure vehicle types and capture policies">
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>System Configuration</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Application / Company Name</Label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Configurable Vehicle Types (comma-separated)</Label>
                <Input
                  value={vehicleTypesStr}
                  onChange={(e) => setVehicleTypesStr(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Max Upload Image Size (MB)</Label>
                <Input
                  type="number"
                  min={1}
                  max={25}
                  value={maxImageSizeMb}
                  onChange={(e) => setMaxImageSizeMb(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="text-sm font-bold text-[#0f294a]">
                    Require Odometer Photo
                  </p>
                  <p className="text-xs text-slate-500">
                    When enabled, drivers must upload a photo of the odometer at trip start.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={requireOdometerPhoto}
                  onChange={(e) => setRequireOdometerPhoto(e.target.checked)}
                  className="h-5 w-5 accent-[#0f294a]"
                />
              </div>

              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Settings"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </AdminShell>
  );
}

