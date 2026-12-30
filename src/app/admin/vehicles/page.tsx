"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, Truck, Ban, QrCode, Loader2, Edit } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface VehicleItem {
  _id: string;
  vehicleNumber: string;
  vehicleType: string;
  brand: string;
  model: string;
  fuelType: "Diesel" | "Petrol" | "Electric" | "Hybrid" | "CNG";
  tankCapacity: number;
  vendor?: string;
  description?: string;
  notes?: string;
  status: "AVAILABLE" | "IN_USE" | "MAINTENANCE" | "INACTIVE";
  sentForMaintenanceAt?: string | null;
  maintenanceNote?: string;
}

export default function AdminVehiclesPage() {
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>([
    "Prime Mover",
    "Car",
    "Van",
    "Bus",
    "Truck",
    "Other",
  ]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    vehicleNumber: "",
    vehicleType: "Truck",
    brand: "",
    model: "",
    fuelType: "Diesel" as VehicleItem["fuelType"],
    tankCapacity: "100",
    vendor: "",
    description: "",
    notes: "",
    status: "AVAILABLE" as VehicleItem["status"],
    sentForMaintenanceAt: "",
    maintenanceNote: "",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [vRes, sRes] = await Promise.all([
        fetch(`/api/admin/vehicles?q=${encodeURIComponent(q)}`),
        fetch("/api/admin/settings"),
      ]);
      if (vRes.ok) {
        const vJson = await vRes.json();
        setVehicles(vJson.vehicles || []);
      }
      if (sRes.ok) {
        const sJson = await sRes.json();
        if (sJson.setting?.vehicleTypes?.length) {
          setVehicleTypes(sJson.setting.vehicleTypes);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [q]);

  const openCreate = () => {
    setEditingId(null);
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
      status: "AVAILABLE",
      sentForMaintenanceAt: "",
      maintenanceNote: "",
    });
    setModalOpen(true);
  };

  const openEdit = (v: VehicleItem) => {
    setEditingId(v._id);
    setForm({
      vehicleNumber: v.vehicleNumber,
      vehicleType: v.vehicleType,
      brand: v.brand,
      model: v.model,
      fuelType: v.fuelType,
      tankCapacity: String(v.tankCapacity),
      vendor: v.vendor || "",
      description: v.description || "",
      notes: v.notes || "",
      status: v.status,
      sentForMaintenanceAt: v.sentForMaintenanceAt
        ? new Date(v.sentForMaintenanceAt).toISOString().slice(0, 10)
        : "",
      maintenanceNote: v.maintenanceNote || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/admin/vehicles/${editingId}` : "/api/admin/vehicles";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to save vehicle");
        return;
      }
      toast.success(editingId ? "Vehicle updated." : "Vehicle registered & QR generated!");
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (v: VehicleItem) => {
    if (!confirm(`Deactivate vehicle ${v.vehicleNumber}? Historical trips will be preserved.`))
      return;
    const res = await fetch(`/api/admin/vehicles/${v._id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Failed to deactivate");
      return;
    }
    toast.success(json.message);
    loadData();
  };

  return (
    <AdminShell title="Vehicle Management" subtitle="Register, edit, and manage fleet vehicles">
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search registration, brand, type..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Register Vehicle
        </Button>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <Card key={v._id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-sky-100 p-2.5 text-[#0f294a]">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{v.vehicleNumber}</CardTitle>
                    <p className="text-xs text-slate-500">
                      {v.vehicleType} • {v.brand} {v.model}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={
                    v.status === "AVAILABLE"
                      ? "success"
                      : v.status === "IN_USE"
                      ? "warning"
                      : "danger"
                  }
                >
                  {v.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Fuel: <strong>{v.fuelType}</strong></span>
                  <span>Tank: <strong>{v.tankCapacity} L</strong></span>
                </div>
                {v.vendor && (
                  <p className="text-slate-600">
                    Vendor: <strong>{v.vendor}</strong>
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <Button variant="outline" size="sm" onClick={() => openEdit(v)}>
                    <Edit className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Link href="/admin/qr-codes">
                    <Button variant="secondary" size="sm">
                      <QrCode className="h-3.5 w-3.5" />
                      QR Code
                    </Button>
                  </Link>
                  {v.status !== "INACTIVE" && v.status !== "IN_USE" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => handleDeactivate(v)}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Deactivate
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle>{editingId ? "Edit Vehicle" : "Register New Vehicle"}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Registration Number *</Label>
                    <Input
                      required
                      disabled={Boolean(editingId)}
                      placeholder="WP ABC-1234"
                      value={form.vehicleNumber}
                      onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Vehicle Type *</Label>
                    <select
                      value={form.vehicleType}
                      onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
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
                      placeholder="e.g. Isuzu"
                      value={form.brand}
                      onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Model *</Label>
                    <Input
                      required
                      placeholder="e.g. NPR"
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
                        setForm({ ...form, fuelType: e.target.value as VehicleItem["fuelType"] })
                      }
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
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
                      onChange={(e) => setForm({ ...form, tankCapacity: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Vendor / Supplier (Optional)</Label>
                  <Input
                    placeholder="e.g. Toyota Lanka / ABC Rentals / Company Owned"
                    value={form.vendor}
                    onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Description</Label>
                  <Input
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Additional Notes</Label>
                  <Textarea
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>

                {editingId && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="space-y-1">
                      <Label>Vehicle Status</Label>
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            status: e.target.value as VehicleItem["status"],
                          })
                        }
                        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="MAINTENANCE">MAINTENANCE (Breakdown)</option>
                        <option value="INACTIVE">INACTIVE</option>
                      </select>
                    </div>
                    {form.status === "MAINTENANCE" && (
                      <>
                        <div className="space-y-1">
                          <Label>Date Sent for Repair</Label>
                          <Input
                            type="date"
                            value={form.sentForMaintenanceAt}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                sentForMaintenanceAt: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Breakdown Reason / Workshop Details</Label>
                          <Textarea
                            placeholder="e.g. Engine issue — sent to Lanka Motors workshop"
                            value={form.maintenanceNote}
                            onChange={(e) =>
                              setForm({ ...form, maintenanceNote: e.target.value })
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : editingId ? "Update Vehicle" : "Register & Generate QR"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </AdminShell>
  );
}

