"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRightLeft,
  Loader2,
  ShieldAlert,
  Wrench,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { formatColomboDateTime } from "@/lib/time";

interface TripDetail {
  _id: string;
  tripId: string;
  tripDate: string;
  tripStatus: string;
  tripStartTimestamp: string;
  actualEndTime?: string;
  closureTimestamp?: string;
  startFuelLevel: string;
  startFuelPercentage: number;
  endFuelLevel?: string;
  endFuelPercentage?: number;
  startOdometer: number;
  endOdometer?: number;
  distanceTravelled?: number;
  fuelAdded?: boolean;
  fuelQuantity?: number;
  fuelType?: string;
  cleaningStatus?: string;
  cleaningNotes?: string;
  startVehicleCondition?: string;
  startConditionNotes?: string;
  vehicleCondition?: string;
  problemDescription?: string;
  specialNotes?: string;
  closureMethod?: string;
  closureReason?: string;
  handovers?: Array<{
    handoverId: string;
    status: "HANDED_OVER" | "RETURNED";
    toDriverId?: { fullName: string; employeeId: string; phone?: string } | null;
    toExternalName?: string;
    specialNote?: string;
    handedOverAt: string;
    handoverOdometer?: number;
    handoverImageId?: string;
    returnedAt?: string;
    returnOdometer?: number;
    returnImageId?: string;
    returnDamageNote?: string;
    returnDamageImageIds?: string[];
  }>;
  vehicleId: {
    vehicleNumber: string;
    vehicleType: string;
    brand: string;
    model: string;
    tankCapacity: number;
  };
  driverId: { fullName: string; employeeId: string; phone: string };
  completedBy?: { fullName: string; employeeId?: string; email?: string } | null;
}

interface ImageItem {
  _id: string;
  imageType: string;
  fileName: string;
  uploadedAt: string;
}

interface AuditItem {
  _id: string;
  actorType: string;
  actorName?: string;
  action: string;
  reason?: string;
  timestamp: string;
}

export default function AdminTripDetailPage() {
  const params = useParams<{ id: string }>();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [auditHistory, setAuditHistory] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [endOdo, setEndOdo] = useState("");
  const [endFuelPct, setEndFuelPct] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/trips/${params.id}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setTrip(json.trip);
        setImages(json.images || []);
        setAuditHistory(json.auditHistory || []);
        setEndOdo(json.trip?.endOdometer ? String(json.trip.endOdometer) : "");
        setEndFuelPct(
          json.trip?.endFuelPercentage !== undefined
            ? String(json.trip.endFuelPercentage)
            : ""
        );
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdminAction = async (action: "MANUAL_CLOSE" | "CORRECT_DETAILS") => {
    if (reason.trim().length < 5) {
      toast.error("Please provide a detailed reason (at least 5 characters).");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/trips/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason,
          endOdometer: endOdo ? Number(endOdo) : undefined,
          endFuelPercentage: endFuelPct ? Number(endFuelPct) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to update trip");
        return;
      }
      toast.success(json.message);
      setEditOpen(false);
      setReason("");
      await load();
    } finally {
      setSaving(false);
    }
  };

  if (loading || !trip) {
    return (
      <AdminShell title="Trip Details">
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      </AdminShell>
    );
  }

  const startFuelImg = images.find((i) => i.imageType === "START_FUEL");
  const endFuelImg = images.find((i) => i.imageType === "END_FUEL");
  const preTripImages = images.filter((i) => i.imageType === "PRE_TRIP_CONDITION");
  const otherImages = images.filter(
    (i) =>
      i.imageType !== "START_FUEL" &&
      i.imageType !== "END_FUEL" &&
      i.imageType !== "PRE_TRIP_CONDITION"
  );

  return (
    <AdminShell
      title={`Trip ${trip.tripId}`}
      subtitle={`${trip.vehicleId?.vehicleNumber} • ${trip.tripDate}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/trips">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Trips
          </Button>
        </Link>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
            <Wrench className="h-4 w-4" />
            {trip.tripStatus === "ACTIVE" ? "Manual Close / Edit" : "Correct Trip Details"}
          </Button>
        </div>
      </div>

      {/* Cross-Driver Alert Banner */}
      {trip.closureMethod === "COMPLETED_BY_NEXT_DRIVER" && (
        <div className="flex items-start gap-3 rounded-2xl border border-purple-300 bg-purple-50 p-4 text-sm text-purple-950">
          <ArrowRightLeft className="h-5 w-5 text-purple-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Completed By Next Driver (Cross-Driver Closure)</p>
            <p className="text-xs mt-0.5">
              Original Driver: <strong>{trip.driverId?.fullName}</strong> • Closed By:{" "}
              <strong>{trip.completedBy?.fullName}</strong> at{" "}
              <strong>
                {trip.closureTimestamp ? formatColomboDateTime(trip.closureTimestamp) : "—"}
              </strong>{" "}
              (Actual trip end time was not claimed).
            </p>
          </div>
        </div>
      )}

      {/* Trip Metadata Grid */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Vehicle & Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            <p className="text-lg font-extrabold text-[#0f294a]">
              {trip.vehicleId?.vehicleNumber}
            </p>
            <p className="text-xs text-slate-500">
              {trip.vehicleId?.vehicleType} • {trip.vehicleId?.brand}{" "}
              {trip.vehicleId?.model}
            </p>
            <div className="pt-2 flex gap-2">
              <Badge variant={trip.tripStatus === "ACTIVE" ? "warning" : "success"}>
                {trip.tripStatus}
              </Badge>
              {trip.closureMethod && <Badge variant="info">{trip.closureMethod}</Badge>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Driver Identities & Timestamps</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <p>
              <span className="text-slate-500">Started By:</span>{" "}
              <strong>
                {trip.driverId?.fullName} ({trip.driverId?.employeeId})
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Start Time (SL):</span>{" "}
              <strong>{formatColomboDateTime(trip.tripStartTimestamp)}</strong>
            </p>
            {trip.completedBy && (
              <p>
                <span className="text-slate-500">Completed By:</span>{" "}
                <strong>{trip.completedBy.fullName}</strong>
              </p>
            )}
            {trip.actualEndTime && (
              <p>
                <span className="text-slate-500">Actual End Time:</span>{" "}
                <strong>{formatColomboDateTime(trip.actualEndTime)}</strong>
              </p>
            )}
            {trip.closureTimestamp && (
              <p>
                <span className="text-slate-500">Closure Recorded:</span>{" "}
                <strong>{formatColomboDateTime(trip.closureTimestamp)}</strong>
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Odometer, Cleaning & Condition</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <p>
              <span className="text-slate-500">Start Odometer:</span>{" "}
              <strong className="font-mono">{trip.startOdometer} km</strong>
            </p>
            <p>
              <span className="text-slate-500">End Odometer:</span>{" "}
              <strong className="font-mono">
                {trip.endOdometer !== undefined ? `${trip.endOdometer} km` : "—"}
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Distance Travelled:</span>{" "}
              <strong className="font-mono text-emerald-700">
                {trip.distanceTravelled !== undefined ? `${trip.distanceTravelled} km` : "—"}
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Cleaning:</span>{" "}
              <strong>{trip.cleaningStatus || "—"}</strong>
            </p>
            <p>
              <span className="text-slate-500">Condition:</span>{" "}
              <strong>{trip.vehicleCondition || "—"}</strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Side-by-Side Fuel Comparison */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Side-by-Side Fuel Meter Comparison</CardTitle>
        </CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0f294a]">Starting Fuel</span>
              <Badge variant="info">
                {trip.startFuelLevel} ({trip.startFuelPercentage}%)
              </Badge>
            </div>
            {startFuelImg ? (
              <img
                src={`/api/images/${startFuelImg._id}`}
                alt="Start Fuel Meter"
                className="w-full h-64 object-cover rounded-2xl border border-slate-200 bg-slate-900"
              />
            ) : (
              <div className="h-64 flex items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
                No starting fuel image
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0f294a]">Ending Fuel</span>
              <Badge variant={trip.endFuelLevel ? "success" : "warning"}>
                {trip.endFuelLevel
                  ? `${trip.endFuelLevel} (${trip.endFuelPercentage}%)`
                  : "Pending"}
              </Badge>
            </div>
            {endFuelImg ? (
              <img
                src={`/api/images/${endFuelImg._id}`}
                alt="End Fuel Meter"
                className="w-full h-64 object-cover rounded-2xl border border-slate-200 bg-slate-900"
              />
            ) : (
              <div className="h-64 flex items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
                No ending fuel image yet
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Pre-Trip Condition & Existing Damage Photos */}
      {(preTripImages.length > 0 ||
        (trip.startVehicleCondition && trip.startVehicleCondition !== "Good") ||
        trip.startConditionNotes) && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Pre-Trip Condition / Existing Damage (Before Trip)</span>
              <Badge variant={trip.startVehicleCondition === "Good" ? "success" : "warning"}>
                {trip.startVehicleCondition || "Noted"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {trip.startConditionNotes && (
              <p className="text-xs text-slate-700 bg-white rounded-xl p-3 border border-amber-200">
                {trip.startConditionNotes}
              </p>
            )}
            {preTripImages.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {preTripImages.map((img) => (
                  <div key={img._id} className="space-y-1.5">
                    <Badge variant="warning">PRE_TRIP_CONDITION</Badge>
                    <img
                      src={`/api/images/${img._id}`}
                      alt="Pre-trip condition"
                      className="w-full h-48 object-cover rounded-xl border border-amber-200"
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Temporary Handovers Timeline */}
      {trip.handovers && trip.handovers.length > 0 && (
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowRightLeft className="h-4 w-4 text-[#1565d8]" />
              Temporary Vehicle Handovers ({trip.handovers.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {trip.handovers.map((h) => {
              const receiver =
                h.toDriverId?.fullName || h.toExternalName || "External Person";
              return (
                <div
                  key={h.handoverId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#0b1f3a]">
                        {h.handoverId} • Handed to: {receiver}
                        {!h.toDriverId && (
                          <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Not in List
                          </span>
                        )}
                      </p>
                      <p className="text-slate-500">
                        Out: {formatColomboDateTime(h.handedOverAt)}
                        {h.returnedAt && ` • Returned: ${formatColomboDateTime(h.returnedAt)}`}
                      </p>
                    </div>
                    <Badge variant={h.status === "RETURNED" ? "success" : "warning"}>
                      {h.status === "RETURNED" ? "RETURNED" : "HANDED OVER"}
                    </Badge>
                  </div>

                  {h.specialNote && (
                    <p className="rounded-xl bg-slate-50 p-2.5 text-slate-700 border border-slate-100">
                      <strong>Special Note:</strong> {h.specialNote}
                    </p>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3">
                    {h.handoverImageId && (
                      <div className="space-y-1">
                        <p className="font-bold text-slate-700">
                          Handover Meter{" "}
                          {h.handoverOdometer !== undefined
                            ? `(${h.handoverOdometer} km)`
                            : ""}
                        </p>
                        <img
                          src={`/api/images/${h.handoverImageId}`}
                          alt="Handover meter"
                          className="w-full h-44 object-cover rounded-xl border border-slate-200"
                        />
                      </div>
                    )}
                    {h.returnImageId && (
                      <div className="space-y-1">
                        <p className="font-bold text-slate-700">
                          Return Meter{" "}
                          {h.returnOdometer !== undefined
                            ? `(${h.returnOdometer} km)`
                            : ""}
                        </p>
                        <img
                          src={`/api/images/${h.returnImageId}`}
                          alt="Return meter"
                          className="w-full h-44 object-cover rounded-xl border border-slate-200"
                        />
                      </div>
                    )}
                  </div>

                  {(h.returnDamageNote ||
                    (h.returnDamageImageIds && h.returnDamageImageIds.length > 0)) && (
                    <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-2">
                      <p className="font-bold text-red-800">
                        Damage Reported on Return
                      </p>
                      {h.returnDamageNote && (
                        <p className="text-red-900">{h.returnDamageNote}</p>
                      )}
                      {h.returnDamageImageIds && h.returnDamageImageIds.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {h.returnDamageImageIds.map((imgId) => (
                            <img
                              key={imgId}
                              src={`/api/images/${imgId}`}
                              alt="Handover damage"
                              className="w-full h-28 object-cover rounded-lg border border-red-200"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Other Uploaded Images */}
      {otherImages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Additional Evidence (Receipts / Odometer / Condition / Cleaning)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {otherImages.map((img) => (
              <div key={img._id} className="space-y-1.5">
                <Badge variant="outline">{img.imageType}</Badge>
                <img
                  src={`/api/images/${img._id}`}
                  alt={img.imageType}
                  className="w-full h-44 object-cover rounded-xl border border-slate-200"
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Audit History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-[#0f294a]" />
            Trip Audit History
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {auditHistory.map((a) => (
            <div
              key={a._id}
              className="flex flex-col sm:flex-row sm:items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
            >
              <div>
                <p className="font-bold text-[#0f294a]">{a.action}</p>
                <p className="text-slate-600">
                  Actor: {a.actorName || a.actorType}
                  {a.reason ? ` • Reason: ${a.reason}` : ""}
                </p>
              </div>
              <span className="font-mono text-slate-500">
                {formatColomboDateTime(a.timestamp)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Admin Manual Close / Correction Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                {trip.tripStatus === "ACTIVE" ? "Manual Trip Closure" : "Correct Trip Details"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="space-y-1">
                <Label>End Odometer (km)</Label>
                <Input
                  type="number"
                  value={endOdo}
                  onChange={(e) => setEndOdo(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>End Fuel Percentage (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={endFuelPct}
                  onChange={(e) => setEndFuelPct(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Audit Reason (Required) *</Label>
                <Textarea
                  required
                  placeholder="Explain why this manual closure or correction is needed..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditOpen(false)}>
                  Cancel
                </Button>
                {trip.tripStatus === "ACTIVE" ? (
                  <Button
                    disabled={saving}
                    onClick={() => handleAdminAction("MANUAL_CLOSE")}
                  >
                    {saving ? "Saving..." : "Manually Close Trip"}
                  </Button>
                ) : (
                  <Button
                    disabled={saving}
                    onClick={() => handleAdminAction("CORRECT_DETAILS")}
                  >
                    {saving ? "Saving..." : "Save Correction"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AdminShell>
  );
}

