"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Droplets,
  Fuel,
  Gauge,
  Loader2,
  LogOut,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { DriverAuthPanel, type AuthenticatedDriver } from "./DriverAuthPanel";
import { DriverSearchSelect, type DriverOption } from "./DriverSearchSelect";
import { FuelGaugeInput, type FuelLevelOption } from "./FuelGaugeInput";
import { ImageCaptureInput } from "./ImageCaptureInput";
import { MultiImageCaptureInput } from "./MultiImageCaptureInput";
import { OdometerOcrInput } from "./OdometerOcrInput";
import { compressImageForUpload } from "@/lib/image-compress";
import { cn } from "@/lib/utils";

const DRIVER_CACHE_KEY = "vdl_driver_cache";

interface VehicleData {
  _id: string;
  vehicleNumber: string;
  vehicleType: string;
  brand: string;
  model: string;
  fuelType: string;
  tankCapacity: number;
  status: string;
  description?: string;
}

interface ActiveTripData {
  _id: string;
  tripId: string;
  tripDate: string;
  tripStartTimestamp: string;
  tripStartColomboDate: string;
  tripStartColomboTime: string;
  startFuelLevel: FuelLevelOption;
  startFuelPercentage: number;
  startOdometer: number;
  tripStatus: string;
  driver: {
    _id: string;
    fullName: string;
    employeeId: string;
  } | null;
  activeHandover?: {
    handoverId: string;
    receiverName: string;
    isExternal: boolean;
    specialNote: string;
    handedOverAt: string;
    handedOverColomboTime: string;
    handoverOdometer: number | null;
  } | null;
  handoverCount?: number;
}

interface LookupResponse {
  vehicle: VehicleData;
  settings: {
    requireOdometerPhoto: boolean;
    maxImageSizeMb: number;
  };
  serverTime: {
    colomboDate: string;
    colomboTime: string;
    iso: string;
  };
  activeTrip: ActiveTripData | null;
}

type WorkflowStage =
  | "LOADING"
  | "ERROR"
  | "VEHICLE_DETAILS"
  | "SELECT_DRIVER"
  | "NEW_TRIP"
  | "ACTIVE_TRIP_SAME_DRIVER"
  | "HANDOVER_OUT"
  | "HANDOVER_RETURN"
  | "COMPLETE_MY_TRIP"
  | "PREVIOUS_TRIP_UNFINISHED"
  | "PREVIOUS_TRIP_COMPLETED_PROMPT"
  | "TRIP_COMPLETED_SUCCESS";

const CLEANING_OPTIONS = [
  {
    value: "Cleaned" as const,
    label: "Cleaned",
    icon: Sparkles,
    activeBg: "bg-emerald-50 border-emerald-500 text-emerald-700",
    dot: "bg-emerald-500",
  },
  {
    value: "Washed" as const,
    label: "Washed",
    icon: Droplets,
    activeBg: "bg-blue-50 border-blue-500 text-blue-700",
    dot: "bg-blue-500",
  },
  {
    value: "Need to Wash" as const,
    label: "Need Wash",
    icon: AlertTriangle,
    activeBg: "bg-amber-50 border-amber-500 text-amber-700",
    dot: "bg-amber-500",
  },
  {
    value: "Not Cleaned" as const,
    label: "Not Cleaned",
    icon: XCircle,
    activeBg: "bg-red-50 border-red-500 text-red-700",
    dot: "bg-red-500",
  },
];

export function VehicleWorkflowClient({ token }: { token: string }) {
  const [stage, setStage] = useState<WorkflowStage>("LOADING");
  const [errorMsg, setErrorMsg] = useState("");
  const [data, setData] = useState<LookupResponse | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<AuthenticatedDriver | null>(null);

  // Start trip fields
  const [startFuelLevel, setStartFuelLevel] = useState<FuelLevelOption>("1/2");
  const [startFuelPct, setStartFuelPct] = useState(50);
  const [startOdometer, setStartOdometer] = useState("");
  const [startFuelNotes, setStartFuelNotes] = useState("");
  const [startFuelImage, setStartFuelImage] = useState<File | null>(null);
  const [startOdometerImage, setStartOdometerImage] = useState<File | null>(null);
  const [startVehicleCondition, setStartVehicleCondition] = useState<
    "Good" | "Minor Issue" | "Damaged" | "Requires Maintenance"
  >("Good");
  const [startConditionNotes, setStartConditionNotes] = useState("");
  const [startConditionImages, setStartConditionImages] = useState<File[]>([]);

  // Complete trip fields
  const [endFuelLevel, setEndFuelLevel] = useState<FuelLevelOption>("3/4");
  const [endFuelPct, setEndFuelPct] = useState(75);
  const [endOdometer, setEndOdometer] = useState("");
  const [endFuelImage, setEndFuelImage] = useState<File | null>(null);
  const [endOdometerImage, setEndOdometerImage] = useState<File | null>(null);
  const [fuelAdded, setFuelAdded] = useState(false);
  const [fuelQuantity, setFuelQuantity] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [fuelReceiptImage, setFuelReceiptImage] = useState<File | null>(null);
  const [cleaningStatus, setCleaningStatus] = useState<
    "Cleaned" | "Washed" | "Need to Wash" | "Not Cleaned"
  >("Cleaned");
  const [cleaningNotes, setCleaningNotes] = useState("");
  const [cleaningImage, setCleaningImage] = useState<File | null>(null);
  const [vehicleCondition, setVehicleCondition] = useState<
    "Good" | "Minor Issue" | "Damaged" | "Requires Maintenance"
  >("Good");
  const [problemDescription, setProblemDescription] = useState("");
  const [conditionImages, setConditionImages] = useState<File[]>([]);
  const [specialNotes, setSpecialNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [lastCompletedDistance, setLastCompletedDistance] = useState<number | null>(null);
  const [lastCompletedMessage, setLastCompletedMessage] = useState("");

  // Temporary Vehicle Handover state (trip remains ACTIVE under original driver)
  const [handoverMode, setHandoverMode] = useState<"registered" | "external">("registered");
  const [handoverDriver, setHandoverDriver] = useState<DriverOption | null>(null);
  const [handoverExternalName, setHandoverExternalName] = useState("");
  const [handoverSpecialNote, setHandoverSpecialNote] = useState("");
  const [handoverOdometer, setHandoverOdometer] = useState("");
  const [handoverMeterImage, setHandoverMeterImage] = useState<File | null>(null);

  // Return from temporary handover state
  const [returnOdometer, setReturnOdometer] = useState("");
  const [returnMeterImage, setReturnMeterImage] = useState<File | null>(null);
  const [returnDamageNote, setReturnDamageNote] = useState("");
  const [returnDamageImages, setReturnDamageImages] = useState<File[]>([]);

  const routeByDriverAndTrip = useCallback(
    (driver: AuthenticatedDriver, trip: ActiveTripData | null) => {
      if (!trip) {
        setStage("NEW_TRIP");
      } else if (trip.driver && driver._id === trip.driver._id) {
        setStage("ACTIVE_TRIP_SAME_DRIVER");
      } else {
        setStage("PREVIOUS_TRIP_UNFINISHED");
      }
    },
    []
  );

  const loadVehicle = useCallback(
    async (skipDetailsIfNoTrip = false) => {
      setStage("LOADING");
      try {
        const decoded = decodeURIComponent(token);
        const query = decoded.startsWith("manual-")
          ? `vehicleNumber=${encodeURIComponent(decoded.replace(/^manual-/, ""))}`
          : `token=${encodeURIComponent(decoded)}`;

        const [res, meRes] = await Promise.all([
          fetch(`/api/vehicles/lookup?${query}`, { cache: "no-store" }),
          fetch("/api/driver/auth/me", { cache: "no-store" }).catch(() => null),
        ]);
        const json = await res.json();

        if (!res.ok) {
          setErrorMsg(json.error || "Unable to identify vehicle.");
          setStage("ERROR");
          return;
        }

        let activeDriver: AuthenticatedDriver | null = null;
        if (meRes && meRes.ok) {
          const meJson = await meRes.json();
          if (meJson.driver) {
            activeDriver = meJson.driver;
            try {
              localStorage.setItem(DRIVER_CACHE_KEY, JSON.stringify(meJson.driver));
            } catch {}
          } else {
            try {
              localStorage.removeItem(DRIVER_CACHE_KEY);
            } catch {}
          }
        } else {
          // Offline/network hiccup fallback to cached driver profile
          try {
            const raw = localStorage.getItem(DRIVER_CACHE_KEY);
            if (raw) activeDriver = JSON.parse(raw);
          } catch {}
        }

        setSelectedDriver(activeDriver);
        setData(json);
        setFuelType(json.vehicle.fuelType || "Diesel");

        if (skipDetailsIfNoTrip && !json.activeTrip) {
          setStage(activeDriver ? "NEW_TRIP" : "SELECT_DRIVER");
        } else {
          setStage("VEHICLE_DETAILS");
        }
      } catch {
        setErrorMsg("Network error while connecting to server.");
        setStage("ERROR");
      }
    },
    [token]
  );

  const handleDriverLogout = async () => {
    try {
      await fetch("/api/driver/auth/logout", { method: "POST" });
    } catch {}
    try {
      localStorage.removeItem(DRIVER_CACHE_KEY);
    } catch {}
    setSelectedDriver(null);
    toast.success("Logged out. Next driver can now sign in.");
    setStage("SELECT_DRIVER");
  };

  useEffect(() => {
    loadVehicle();
  }, [loadVehicle]);

  const resetCompleteForm = () => {
    setEndFuelLevel("3/4");
    setEndFuelPct(75);
    setEndOdometer("");
    setEndFuelImage(null);
    setEndOdometerImage(null);
    setFuelAdded(false);
    setFuelQuantity("");
    setFuelReceiptImage(null);
    setCleaningStatus("Cleaned");
    setCleaningNotes("");
    setCleaningImage(null);
    setVehicleCondition("Good");
    setProblemDescription("");
    setConditionImages([]);
    setSpecialNotes("");
  };

  const handleStartTrip = async () => {
    if (!data?.vehicle || !selectedDriver) {
      toast.error("Please select your name first.");
      return;
    }
    if (!startFuelImage) {
      toast.error("Starting fuel meter photo is required.");
      return;
    }
    if (!startOdometer || Number(startOdometer) < 0) {
      toast.error("Please enter a valid starting odometer reading.");
      return;
    }
    if (data.settings.requireOdometerPhoto && !startOdometerImage) {
      toast.error("Starting odometer photo is required.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("vehicleId", data.vehicle._id);
      fd.append("driverId", selectedDriver._id);
      fd.append("startFuelLevel", startFuelLevel);
      fd.append("startFuelPercentage", String(startFuelPct));
      fd.append("startOdometer", startOdometer);
      fd.append("startFuelNotes", startFuelNotes);
      fd.append("startVehicleCondition", startVehicleCondition);
      fd.append("startConditionNotes", startConditionNotes);
      fd.append("idempotencyKey", `start-${data.vehicle._id}-${Date.now()}`);
      const compressedStartFuel = await compressImageForUpload(startFuelImage);
      fd.append("startFuelImage", compressedStartFuel);
      // Only send odometer image separately if it is a different file (prevents double payload on Vercel)
      if (startOdometerImage && startOdometerImage !== startFuelImage) {
        const compressedStartOdo = await compressImageForUpload(startOdometerImage);
        fd.append("startOdometerImage", compressedStartOdo);
      }
      for (const preFile of startConditionImages) {
        fd.append("startConditionImages", await compressImageForUpload(preFile));
      }

      const res = await fetch("/api/trips/start", { method: "POST", body: fd });
      const rawText = await res.text();
      let json: { error?: string; code?: string } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        json = {
          error:
            res.status === 413
              ? "Photo is too large for upload. Please try a smaller photo."
              : `Server error (${res.status})`,
        };
      }

      if (!res.ok) {
        toast.error(json.error || "Failed to start trip.");
        if (json.code === "ACTIVE_TRIP_EXISTS") await loadVehicle();
        return;
      }

      toast.success("Vehicle trip started successfully.");
      await loadVehicle();
      setStage("ACTIVE_TRIP_SAME_DRIVER");
    } catch (err) {
      toast.error(
        err instanceof Error ? `Upload error: ${err.message}` : "Upload or network error. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTrip = async (isCrossDriver: boolean) => {
    if (!data?.activeTrip || !selectedDriver) {
      toast.error("Please select your name to complete this trip.");
      return;
    }
    if (!endFuelImage) {
      toast.error("Ending fuel meter / dashboard image is required.");
      return;
    }
    const endOdoNum = Number(endOdometer);
    if (!endOdometer || Number.isNaN(endOdoNum) || endOdoNum < data.activeTrip.startOdometer) {
      toast.error(`Ending odometer must be at least ${data.activeTrip.startOdometer} km.`);
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("tripId", data.activeTrip._id);
      fd.append("completingDriverId", selectedDriver._id);
      fd.append("endFuelLevel", endFuelLevel);
      fd.append("endFuelPercentage", String(endFuelPct));
      fd.append("endOdometer", endOdometer);
      fd.append("fuelAdded", String(fuelAdded));
      if (fuelAdded) {
        fd.append("fuelQuantity", fuelQuantity || "0");
        fd.append("fuelType", fuelType || data.vehicle.fuelType);
      }
      fd.append("cleaningStatus", cleaningStatus);
      fd.append("cleaningNotes", cleaningNotes);
      fd.append("vehicleCondition", vehicleCondition);
      fd.append("problemDescription", problemDescription);
      fd.append("specialNotes", specialNotes);
      fd.append("idempotencyKey", `complete-${data.activeTrip._id}-${Date.now()}`);
      const compressedEndFuel = await compressImageForUpload(endFuelImage);
      fd.append("endFuelImage", compressedEndFuel);
      if (endOdometerImage && endOdometerImage !== endFuelImage) {
        fd.append("endOdometerImage", await compressImageForUpload(endOdometerImage));
      }
      if (fuelReceiptImage) {
        fd.append("fuelReceiptImage", await compressImageForUpload(fuelReceiptImage));
      }
      if (cleaningImage) {
        fd.append("cleaningImage", await compressImageForUpload(cleaningImage));
      }
      for (const cFile of conditionImages) {
        fd.append("conditionImages", await compressImageForUpload(cFile));
      }

      const res = await fetch("/api/trips/complete", { method: "POST", body: fd });
      const rawText = await res.text();
      let json: { error?: string; message?: string } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        json = {
          error:
            res.status === 413
              ? "Photo is too large for upload. Please try a smaller photo."
              : `Server error (${res.status})`,
        };
      }

      if (!res.ok) {
        toast.error(json.error || "Failed to complete trip.");
        return;
      }

      setLastCompletedDistance(endOdoNum - data.activeTrip.startOdometer);
      setLastCompletedMessage(json.message || "Trip completed successfully.");
      toast.success(json.message || "Trip completed successfully.");
      resetCompleteForm();
      setStage(isCrossDriver ? "PREVIOUS_TRIP_COMPLETED_PROMPT" : "TRIP_COMPLETED_SUCCESS");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? `Upload error: ${err.message}`
          : "Failed to upload images or complete trip. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHandoverOut = async () => {
    if (!data?.activeTrip) return;
    if (handoverMode === "registered" && !handoverDriver) {
      toast.error("Please select a driver from the list or switch to 'Not in List'.");
      return;
    }
    if (handoverMode === "external" && !handoverExternalName.trim()) {
      toast.error("Please enter the person's name.");
      return;
    }
    if (!handoverMeterImage) {
      toast.error("Please take a meter photo before handing over the vehicle.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("tripId", data.activeTrip._id);
      if (handoverMode === "registered" && handoverDriver) {
        fd.append("toDriverId", handoverDriver._id);
      } else {
        fd.append("toExternalName", handoverExternalName.trim());
      }
      fd.append("specialNote", handoverSpecialNote.trim());
      if (handoverOdometer) fd.append("handoverOdometer", handoverOdometer);
      fd.append("handoverMeterImage", await compressImageForUpload(handoverMeterImage));

      const res = await fetch("/api/trips/handover", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to record handover.");
        return;
      }

      toast.success(json.message);
      setHandoverDriver(null);
      setHandoverExternalName("");
      setHandoverSpecialNote("");
      setHandoverOdometer("");
      setHandoverMeterImage(null);
      await loadVehicle();
      setStage("ACTIVE_TRIP_SAME_DRIVER");
    } catch {
      toast.error("Upload or network error during handover.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleHandoverReturn = async () => {
    if (!data?.activeTrip?.activeHandover) return;
    if (!returnMeterImage) {
      toast.error("Please take a meter photo to receive the vehicle back.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("tripId", data.activeTrip._id);
      fd.append("handoverId", data.activeTrip.activeHandover.handoverId);
      if (returnOdometer) fd.append("returnOdometer", returnOdometer);
      fd.append("returnDamageNote", returnDamageNote.trim());
      fd.append("returnMeterImage", await compressImageForUpload(returnMeterImage));
      for (const df of returnDamageImages) {
        fd.append("returnDamageImages", await compressImageForUpload(df));
      }

      const res = await fetch("/api/trips/handover/return", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to record vehicle return.");
        return;
      }

      toast.success(json.message);
      setReturnOdometer("");
      setReturnMeterImage(null);
      setReturnDamageNote("");
      setReturnDamageImages([]);
      await loadVehicle();
      setStage("ACTIVE_TRIP_SAME_DRIVER");
    } catch {
      toast.error("Upload or network error while receiving vehicle back.");
    } finally {
      setSubmitting(false);
    }
  };

  if (stage === "LOADING") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f4f7fc] p-6">
        <Loader2 className="h-9 w-9 animate-spin text-[#1565d8]" />
        <p className="text-sm font-semibold text-slate-600">
          Identifying vehicle...
        </p>
      </div>
    );
  }

  if (stage === "ERROR" || !data) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-5 bg-[#f4f7fc]">
        <div className="rounded-3xl bg-white p-6 text-center shadow-sm border border-red-200 space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-[#0b1f3a]">Vehicle Not Found</h2>
          <p className="text-sm text-slate-600">{errorMsg}</p>
          <Link href="/" className="block">
            <Button className="w-full" size="lg">
              Back to Home
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const { vehicle, activeTrip, serverTime, settings } = data;

  const headerTitle: Record<WorkflowStage, string> = {
    LOADING: "",
    ERROR: "",
    VEHICLE_DETAILS: "Vehicle Details",
    SELECT_DRIVER: "Driver Login",
    NEW_TRIP: "Start Trip",
    ACTIVE_TRIP_SAME_DRIVER: "Trip In Progress",
    HANDOVER_OUT: "Vehicle Handover",
    HANDOVER_RETURN: "Receive Vehicle Back",
    COMPLETE_MY_TRIP: "Complete Trip",
    PREVIOUS_TRIP_UNFINISHED: "Previous Trip",
    PREVIOUS_TRIP_COMPLETED_PROMPT: "Success",
    TRIP_COMPLETED_SUCCESS: "Success",
  };

  const handleBack = () => {
    if (stage === "SELECT_DRIVER") setStage("VEHICLE_DETAILS");
    else if (stage === "NEW_TRIP") setStage("VEHICLE_DETAILS");
    else if (stage === "COMPLETE_MY_TRIP") setStage("ACTIVE_TRIP_SAME_DRIVER");
    else if (stage === "HANDOVER_OUT" || stage === "HANDOVER_RETURN")
      setStage("ACTIVE_TRIP_SAME_DRIVER");
    else if (stage === "PREVIOUS_TRIP_UNFINISHED" || stage === "ACTIVE_TRIP_SAME_DRIVER")
      setStage("VEHICLE_DETAILS");
    else window.location.href = "/";
  };

  return (
    <div className="min-h-screen bg-[#f4f7fc] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      {/* Clean White Mobile Top Bar matching reference mockup */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-100">
        <div className="mx-auto flex max-w-md items-center gap-2 px-3 sm:px-4 py-3">
          <button
            type="button"
            onClick={handleBack}
            className="rounded-full p-2 text-[#0b1f3a] hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="flex-1 truncate text-center text-sm sm:text-base font-extrabold text-[#0b1f3a]">
            {headerTitle[stage]}
          </h1>
          {selectedDriver && stage !== "SELECT_DRIVER" ? (
            <button
              type="button"
              onClick={handleDriverLogout}
              title="Logout / Switch Driver"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              Logout
            </button>
          ) : (
            <div className="w-8 shrink-0" />
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md p-3.5 sm:p-4 space-y-4">
        {/* STEP 1: VEHICLE DETAILS */}
        {stage === "VEHICLE_DETAILS" && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Vehicle Identified
              </span>
            </div>

            <div className="overflow-hidden rounded-3xl bg-white shadow-sm border border-slate-200/80">
              <img
                src="/images/truck-hero.jpg"
                alt={vehicle.vehicleNumber}
                className="h-44 w-full object-cover"
              />
              <div className="p-5 space-y-4">
                <div className="text-center">
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#0b1f3a]">
                    {vehicle.vehicleNumber}
                  </h2>
                  {activeTrip && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-0.5 text-[11px] font-bold text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      Active Trip in Progress ({activeTrip.driver?.fullName})
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-100 text-sm">
                  {[
                    { icon: Truck, label: "Vehicle Type", value: vehicle.vehicleType },
                    { icon: Car, label: "Brand", value: vehicle.brand },
                    { icon: Gauge, label: "Model", value: vehicle.model },
                    { icon: Fuel, label: "Fuel Type", value: vehicle.fuelType },
                    { icon: Droplets, label: "Tank Capacity", value: `${vehicle.tankCapacity} L` },
                  ].map((row) => {
                    const Icon = row.icon;
                    return (
                      <div
                        key={row.label}
                        className="flex items-center justify-between py-2.5"
                      >
                        <span className="flex items-center gap-2.5 text-slate-600 font-medium">
                          <Icon className="h-4 w-4 text-[#1565d8]" />
                          {row.label}
                        </span>
                        <span className="font-bold text-[#0b1f3a]">{row.value}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {selectedDriver && (
              <div className="flex items-center justify-between rounded-2xl bg-[#edf4ff] border border-blue-100 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <User className="h-4 w-4 text-[#1565d8] shrink-0" />
                  <span className="truncate font-bold text-[#0b1f3a]">
                    {selectedDriver.fullName}
                    {selectedDriver.username ? ` (@${selectedDriver.username})` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDriverLogout}
                  className="font-bold text-red-600 hover:underline shrink-0 ml-2 cursor-pointer"
                >
                  Switch
                </button>
              </div>
            )}

            <Button
              size="lg"
              className="w-full h-13 text-base"
              onClick={() => {
                if (selectedDriver) {
                  routeByDriverAndTrip(selectedDriver, activeTrip);
                } else {
                  setStage("SELECT_DRIVER");
                }
              }}
            >
              {selectedDriver ? "Continue" : "Login / Register to Continue"}
            </Button>
          </div>
        )}

        {/* STEP 2: DRIVER LOGIN / REGISTER (4-DIGIT PIN + REMEMBERED SESSION) */}
        {stage === "SELECT_DRIVER" && (
          <DriverAuthPanel
            onAuthenticated={(driver) => {
              setSelectedDriver(driver);
              try {
                localStorage.setItem(DRIVER_CACHE_KEY, JSON.stringify(driver));
              } catch {}
              routeByDriverAndTrip(driver, activeTrip);
            }}
          />
        )}

        {/* STEP 3A: START TRIP (NO ACTIVE TRIP) */}
        {stage === "NEW_TRIP" && selectedDriver && (
          <div className="space-y-4">
            {/* Light Blue Trip Information Summary */}
            <div className="rounded-3xl bg-[#edf4ff] border border-blue-100 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1565d8]">
                Trip Information
              </p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-3">
                  <Truck className="h-4 w-4 text-[#1565d8]" />
                  <div>
                    <p className="text-[11px] text-slate-500">Vehicle</p>
                    <p className="font-bold text-[#0b1f3a]">{vehicle.vehicleNumber}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <User className="h-4 w-4 text-[#1565d8]" />
                  <div>
                    <p className="text-[11px] text-slate-500">Driver</p>
                    <p className="font-bold text-[#0b1f3a]">
                      {selectedDriver.fullName}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        ({selectedDriver.employeeId})
                      </span>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-2.5">
                    <Calendar className="h-4 w-4 text-[#1565d8]" />
                    <div>
                      <p className="text-[11px] text-slate-500">Trip Date</p>
                      <p className="font-bold text-xs text-[#0b1f3a]">
                        {serverTime.colomboDate}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 text-[#1565d8]" />
                    <div>
                      <p className="text-[11px] text-slate-500">In-Time</p>
                      <p className="font-bold text-xs text-[#0b1f3a]">
                        {serverTime.colomboTime}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Fuel Arc Gauge + Photo Card */}
            <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-5">
              <FuelGaugeInput
                title="Starting Fuel Level"
                level={startFuelLevel}
                percentage={startFuelPct}
                onLevelChange={setStartFuelLevel}
                onPercentageChange={setStartFuelPct}
              />

              <OdometerOcrInput
                id="startOdo"
                label="Dashboard Photo & Starting Odometer (km)"
                value={startOdometer}
                onChange={setStartOdometer}
                photoFile={startFuelImage}
                onPhotoChange={(file) => {
                  setStartFuelImage(file);
                  setStartOdometerImage(file);
                }}
                requiredPhoto
                placeholder="e.g. 125000"
              />

              <div className="space-y-1.5">
                <Label htmlFor="startNotes">Notes (Optional)</Label>
                <Textarea
                  id="startNotes"
                  placeholder="Any remarks before starting..."
                  value={startFuelNotes}
                  onChange={(e) => setStartFuelNotes(e.target.value)}
                />
              </div>

              {/* Optional Pre-Trip Damage / Condition Evidence (Up to 3 Photos) */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]">
                    <Wrench className="h-4 w-4 text-[#1565d8]" />
                    Pre-Trip Condition / Existing Damage
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Optional
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    ["Good", "Minor Issue", "Damaged", "Requires Maintenance"] as const
                  ).map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setStartVehicleCondition(cond)}
                      className={cn(
                        "rounded-xl border py-1.5 text-[11px] font-bold transition-colors cursor-pointer",
                        startVehicleCondition === cond
                          ? cond === "Good"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-amber-600 text-white border-amber-600"
                          : "bg-white border-slate-200 text-slate-600"
                      )}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
                <Textarea
                  placeholder="Note any existing scratches or bad condition before taking vehicle (optional)..."
                  value={startConditionNotes}
                  onChange={(e) => setStartConditionNotes(e.target.value)}
                  className="bg-white min-h-[64px]"
                />
                <MultiImageCaptureInput
                  label="Existing Damage / Condition Photos"
                  helperText="Add up to 3 photos if the vehicle already had scratches or issues when taken."
                  files={startConditionImages}
                  onChange={setStartConditionImages}
                  maxFiles={3}
                  maxSizeMb={settings.maxImageSizeMb}
                />
              </div>
            </div>

            <Button
              size="lg"
              className="w-full h-13 text-base"
              disabled={submitting || vehicle.status === "MAINTENANCE"}
              onClick={handleStartTrip}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Starting Trip...
                </>
              ) : (
                "Start Trip"
              )}
            </Button>
          </div>
        )}

        {/* STEP 3B: TRIP IN PROGRESS (SAME DRIVER) */}
        {stage === "ACTIVE_TRIP_SAME_DRIVER" && activeTrip && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-3xl bg-white shadow-sm border border-slate-200/80">
              <div className="relative">
                <img
                  src="/images/truck-hero.jpg"
                  alt={vehicle.vehicleNumber}
                  className="h-44 w-full object-cover"
                />
                <div className="absolute top-3 inset-x-0 flex justify-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/95 px-4 py-1 text-xs font-bold text-emerald-700 shadow-sm">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    Trip Active
                  </span>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="text-center">
                  <h2 className="text-2xl font-extrabold text-[#0b1f3a]">
                    {vehicle.vehicleNumber}
                  </h2>
                  <p className="text-sm font-semibold text-slate-600">
                    {activeTrip.driver?.fullName}
                  </p>
                </div>

                <div className="divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <span className="flex items-center gap-2 text-slate-600">
                      <Clock className="h-4 w-4 text-[#1565d8]" />
                      Start Time
                    </span>
                    <span className="font-bold text-[#0b1f3a]">
                      {activeTrip.tripStartColomboTime}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="flex items-center gap-2 text-slate-600">
                      <Fuel className="h-4 w-4 text-[#1565d8]" />
                      Start Fuel
                    </span>
                    <span className="font-bold text-[#0b1f3a]">
                      {activeTrip.startFuelPercentage}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="flex items-center gap-2 text-slate-600">
                      <Gauge className="h-4 w-4 text-[#1565d8]" />
                      Odometer
                    </span>
                    <span className="font-bold text-[#0b1f3a]">
                      {activeTrip.startOdometer.toLocaleString()} km
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {activeTrip.activeHandover ? (
              <>
                <div className="rounded-3xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
                    <ArrowRightLeft className="h-4 w-4 text-amber-600" />
                    Currently Handed Over
                  </div>
                  <p className="text-amber-900">
                    Given to <strong>{activeTrip.activeHandover.receiverName}</strong>
                    {activeTrip.activeHandover.isExternal && " (External)"} at{" "}
                    <strong>{activeTrip.activeHandover.handedOverColomboTime}</strong>.
                  </p>
                  {activeTrip.activeHandover.handoverOdometer !== null && (
                    <p className="font-mono text-amber-800">
                      Handover Odometer:{" "}
                      <strong>
                        {activeTrip.activeHandover.handoverOdometer.toLocaleString()} km
                      </strong>
                    </p>
                  )}
                  {activeTrip.activeHandover.specialNote && (
                    <p className="rounded-xl bg-white/80 p-2 text-slate-700 border border-amber-200">
                      Note: {activeTrip.activeHandover.specialNote}
                    </p>
                  )}
                  <p className="text-[11px] font-semibold text-amber-800">
                    Your trip is still ACTIVE. Tap below once the vehicle is returned.
                  </p>
                </div>

                <Button
                  size="lg"
                  className="w-full h-13 text-base bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => setStage("HANDOVER_RETURN")}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Receive Vehicle Back
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="lg"
                  variant="secondary"
                  className="w-full h-13 text-base border border-blue-200"
                  onClick={() => setStage("HANDOVER_OUT")}
                >
                  <ArrowRightLeft className="h-5 w-5" />
                  Vehicle Handover
                </Button>

                <Button
                  size="lg"
                  className="w-full h-13 text-base"
                  onClick={() => setStage("COMPLETE_MY_TRIP")}
                >
                  Complete Trip
                </Button>
              </>
            )}

            <Link href="/history" className="block">
              <Button variant="outline" size="lg" className="w-full h-12 text-sm">
                View Trip History
              </Button>
            </Link>
          </div>
        )}

        {/* TEMPORARY HANDOVER OUT SCREEN */}
        {stage === "HANDOVER_OUT" && activeTrip && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
              <p className="font-bold">Temporary Handover — Trip Stays Active</p>
              <p className="mt-0.5">
                Hand over <strong>{vehicle.vehicleNumber}</strong> temporarily. Your trip{" "}
                <strong className="font-mono">{activeTrip.tripId}</strong> will{" "}
                <strong>NOT</strong> end and continues when returned.
              </p>
            </div>

            <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setHandoverMode("registered")}
                  className={cn(
                    "rounded-full py-2 text-xs font-bold cursor-pointer transition-all",
                    handoverMode === "registered"
                      ? "bg-[#1565d8] text-white shadow-xs"
                      : "text-slate-600"
                  )}
                >
                  Driver List
                </button>
                <button
                  type="button"
                  onClick={() => setHandoverMode("external")}
                  className={cn(
                    "rounded-full py-2 text-xs font-bold cursor-pointer transition-all",
                    handoverMode === "external"
                      ? "bg-[#1565d8] text-white shadow-xs"
                      : "text-slate-600"
                  )}
                >
                  Not in List
                </button>
              </div>

              {handoverMode === "registered" ? (
                <DriverSearchSelect
                  value={handoverDriver?._id || ""}
                  onSelect={setHandoverDriver}
                  excludeDriverId={activeTrip.driver?._id}
                  label="Hand Over To (Search Driver)"
                  placeholder="Search driver by name or ID..."
                />
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Driver / Person Name *</Label>
                    <Input
                      placeholder="Enter name of person taking vehicle"
                      value={handoverExternalName}
                      onChange={(e) => setHandoverExternalName(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label>Special Note (Optional)</Label>
                <Textarea
                  placeholder="Reason / note for this handover..."
                  value={handoverSpecialNote}
                  onChange={(e) => setHandoverSpecialNote(e.target.value)}
                  className="min-h-[68px]"
                />
              </div>

              <OdometerOcrInput
                id="handoverOdo"
                label="Handover Meter Photo & Odometer (km)"
                value={handoverOdometer}
                onChange={setHandoverOdometer}
                photoFile={handoverMeterImage}
                onPhotoChange={setHandoverMeterImage}
                startOdometer={activeTrip.startOdometer}
                requiredPhoto
                placeholder="Optional reading (photo req.)"
              />
            </div>

            <Button
              size="lg"
              className="w-full h-13 text-base"
              disabled={submitting}
              onClick={handleHandoverOut}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Saving Handover...
                </>
              ) : (
                "Confirm Handover"
              )}
            </Button>
          </div>
        )}

        {/* RECEIVE VEHICLE BACK SCREEN */}
        {stage === "HANDOVER_RETURN" && activeTrip?.activeHandover && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-[#edf4ff] border border-blue-100 p-4 text-xs text-[#0b1f3a]">
              <p className="font-bold">Receiving Vehicle Back</p>
              <p className="mt-0.5 text-slate-600">
                From <strong>{activeTrip.activeHandover.receiverName}</strong> (handed over at{" "}
                {activeTrip.activeHandover.handedOverColomboTime}). Your original trip{" "}
                <strong className="font-mono">{activeTrip.tripId}</strong> will continue.
              </p>
            </div>

            <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-4">
              <OdometerOcrInput
                id="returnOdo"
                label="Return Meter Photo & Odometer (km)"
                value={returnOdometer}
                onChange={setReturnOdometer}
                photoFile={returnMeterImage}
                onPhotoChange={setReturnMeterImage}
                startOdometer={
                  activeTrip.activeHandover.handoverOdometer ?? activeTrip.startOdometer
                }
                requiredPhoto
                placeholder="Optional reading (photo req.)"
              />

              {/* Optional Damage Report if anything happened during handover */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]">
                    <Wrench className="h-4 w-4 text-amber-600" />
                    Any Damage During Handover?
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Optional
                  </span>
                </div>
                <Textarea
                  placeholder="Add note if any scratch or damage happened (optional)..."
                  value={returnDamageNote}
                  onChange={(e) => setReturnDamageNote(e.target.value)}
                  className="bg-white min-h-[64px]"
                />
                <MultiImageCaptureInput
                  label="Damage Photos"
                  helperText="Upload up to 3 photos if the vehicle was damaged (optional)."
                  files={returnDamageImages}
                  onChange={setReturnDamageImages}
                  maxFiles={3}
                  maxSizeMb={settings.maxImageSizeMb}
                />
              </div>
            </div>

            <Button
              size="lg"
              className="w-full h-13 text-base bg-emerald-600 hover:bg-emerald-700"
              disabled={submitting}
              onClick={handleHandoverReturn}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Continuing Trip...
                </>
              ) : (
                "Confirm Return & Continue Trip"
              )}
            </Button>
          </div>
        )}

        {/* STEP 4: COMPLETE TRIP (SAME DRIVER OR CROSS-DRIVER PREVIOUS TRIP CLOSURE) */}
        {(stage === "COMPLETE_MY_TRIP" || stage === "PREVIOUS_TRIP_UNFINISHED") &&
          activeTrip && (
            <div className="space-y-4">
              {stage === "PREVIOUS_TRIP_UNFINISHED" && (
                <div className="rounded-3xl border border-amber-300 bg-amber-50 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
                    <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
                    Previous Trip Not Completed
                  </div>
                  <p className="text-xs font-medium text-amber-900">
                    This vehicle has an unfinished trip. Please complete the previous trip
                    before starting a new one.
                  </p>
                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/80 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">Previous Driver</span>
                      <p className="font-bold text-[#0b1f3a]">
                        {activeTrip.driver?.fullName}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Trip ID</span>
                      <p className="font-mono font-bold text-[#0b1f3a]">
                        {activeTrip.tripId}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Start Time</span>
                      <p className="font-bold text-[#0b1f3a]">
                        {activeTrip.tripStartColomboDate} {activeTrip.tripStartColomboTime}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Start Fuel / Odo</span>
                      <p className="font-bold text-[#0b1f3a]">
                        {activeTrip.startFuelPercentage}% • {activeTrip.startOdometer} km
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-3xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-5">
                <FuelGaugeInput
                  title="Ending Fuel Level"
                  level={endFuelLevel}
                  percentage={endFuelPct}
                  onLevelChange={setEndFuelLevel}
                  onPercentageChange={setEndFuelPct}
                />

                <OdometerOcrInput
                  id="endOdo"
                  label="Dashboard Photo & Ending Odometer (km)"
                  value={endOdometer}
                  onChange={setEndOdometer}
                  photoFile={endFuelImage}
                  onPhotoChange={(file) => {
                    setEndFuelImage(file);
                    setEndOdometerImage(file);
                  }}
                  startOdometer={activeTrip.startOdometer}
                  requiredPhoto
                  placeholder={`>= ${activeTrip.startOdometer}`}
                />

                {/* Fuel Added Radio Row matching mockup */}
                <div className="space-y-2.5 pt-1">
                  <span className="block text-sm font-bold text-[#0b1f3a]">
                    Fuel Added?
                  </span>
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="fuelAdded"
                        checked={fuelAdded}
                        onChange={() => setFuelAdded(true)}
                        className="h-4 w-4 accent-[#1565d8]"
                      />
                      Yes
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="fuelAdded"
                        checked={!fuelAdded}
                        onChange={() => setFuelAdded(false)}
                        className="h-4 w-4 accent-[#1565d8]"
                      />
                      No
                    </label>
                  </div>

                  {fuelAdded && (
                    <div className="space-y-3 rounded-2xl bg-blue-50/60 p-3.5 border border-blue-100">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label>Litres Added (Tank: {vehicle.tankCapacity} L)</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.1"
                            placeholder="e.g. 25"
                            value={fuelQuantity}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setFuelQuantity(raw);
                              const litres = Number(raw);
                              if (
                                raw !== "" &&
                                !Number.isNaN(litres) &&
                                litres > 0 &&
                                vehicle.tankCapacity > 0
                              ) {
                                const addedPct = (litres / vehicle.tankCapacity) * 100;
                                const estimatedTotal = Math.min(
                                  100,
                                  Math.round(activeTrip.startFuelPercentage + addedPct)
                                );
                                setEndFuelPct(estimatedTotal);
                                if (estimatedTotal <= 10) setEndFuelLevel("Empty");
                                else if (estimatedTotal <= 37) setEndFuelLevel("1/4");
                                else if (estimatedTotal <= 62) setEndFuelLevel("1/2");
                                else if (estimatedTotal <= 87) setEndFuelLevel("3/4");
                                else setEndFuelLevel("Full");
                              }
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Fuel Type</Label>
                          <Input
                            value={fuelType}
                            onChange={(e) => setFuelType(e.target.value)}
                          />
                        </div>
                      </div>
                      {Number(fuelQuantity) > 0 && vehicle.tankCapacity > 0 && (
                        <div className="rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs space-y-0.5">
                          <p className="font-bold text-[#1565d8]">
                            +{Number(fuelQuantity)} L ≈ +
                            {Math.round(
                              (Number(fuelQuantity) / vehicle.tankCapacity) * 100
                            )}
                            % of {vehicle.tankCapacity} L tank
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Start {activeTrip.startFuelPercentage}% + Added{" "}
                            {Math.round(
                              (Number(fuelQuantity) / vehicle.tankCapacity) * 100
                            )}
                            % → Gauge updated to{" "}
                            <strong>
                              {Math.min(
                                100,
                                Math.round(
                                  activeTrip.startFuelPercentage +
                                    (Number(fuelQuantity) / vehicle.tankCapacity) * 100
                                )
                              )}
                              %
                            </strong>{" "}
                            (you can adjust manually if needed).
                          </p>
                        </div>
                      )}
                      <ImageCaptureInput
                        compact
                        label="Fuel Receipt (Optional)"
                        file={fuelReceiptImage}
                        onChange={setFuelReceiptImage}
                        maxSizeMb={settings.maxImageSizeMb}
                      />
                    </div>
                  )}
                </div>

                {/* 4-Tile Cleaning Status matching mockup */}
                <div className="space-y-2">
                  <span className="block text-sm font-bold text-[#0b1f3a]">
                    Cleaning Status
                  </span>
                  <div className="grid grid-cols-2 min-[390px]:grid-cols-4 gap-2">
                    {CLEANING_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = cleaningStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setCleaningStatus(opt.value)}
                          className={cn(
                            "flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-1.5 text-[11px] font-bold transition-all cursor-pointer leading-tight text-center",
                            active
                              ? opt.activeBg
                              : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-7 w-7 items-center justify-center rounded-full text-white",
                              opt.dot
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vehicle Condition */}
                <div className="space-y-2">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-[#0b1f3a]">
                    <Wrench className="h-4 w-4 text-[#1565d8]" />
                    Vehicle Condition
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      ["Good", "Minor Issue", "Damaged", "Requires Maintenance"] as const
                    ).map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => setVehicleCondition(cond)}
                        className={cn(
                          "min-h-[42px] rounded-xl border px-2 py-2 text-[11px] sm:text-xs font-bold leading-tight text-center transition-colors cursor-pointer",
                          vehicleCondition === cond
                            ? cond === "Good"
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-red-600 text-white border-red-600"
                            : "bg-white border-slate-200 text-slate-600"
                        )}
                      >
                        {cond}
                      </button>
                    ))}
                  </div>
                  {vehicleCondition !== "Good" && (
                    <div className="space-y-2.5 pt-1">
                      <Textarea
                        placeholder="Describe issue or damage..."
                        value={problemDescription}
                        onChange={(e) => setProblemDescription(e.target.value)}
                      />
                      <MultiImageCaptureInput
                        label="Damage / Condition Photos"
                        helperText="Upload up to 3 photos of any new damage or issue found on the vehicle."
                        files={conditionImages}
                        onChange={setConditionImages}
                        maxFiles={3}
                        maxSizeMb={settings.maxImageSizeMb}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Notes (Optional)</Label>
                  <Textarea
                    placeholder="Additional remarks..."
                    value={specialNotes}
                    onChange={(e) => setSpecialNotes(e.target.value)}
                  />
                </div>
              </div>

              <Button
                size="lg"
                className="w-full h-13 text-base"
                disabled={submitting}
                onClick={() =>
                  handleCompleteTrip(stage === "PREVIOUS_TRIP_UNFINISHED")
                }
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Submitting...
                  </>
                ) : stage === "PREVIOUS_TRIP_UNFINISHED" ? (
                  "Complete Previous Trip"
                ) : (
                  "Submit Trip"
                )}
              </Button>
            </div>
          )}

        {/* STEP 5: SUCCESS SCREEN */}
        {(stage === "TRIP_COMPLETED_SUCCESS" ||
          stage === "PREVIOUS_TRIP_COMPLETED_PROMPT") && (
          <div className="flex flex-col items-center pt-6 space-y-6 text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100 ring-8 ring-emerald-50">
              <CheckCircle2 className="h-14 w-14 text-emerald-600" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold text-[#0b1f3a]">
                Trip Completed!
              </h2>
              <p className="text-sm text-slate-600 max-w-xs">
                {stage === "PREVIOUS_TRIP_COMPLETED_PROMPT"
                  ? "Previous trip completed successfully. You can now start a new vehicle trip."
                  : lastCompletedMessage || "Vehicle log has been saved successfully."}
              </p>
            </div>

            <div className="w-full rounded-3xl bg-[#edf4ff] border border-blue-100 p-5 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Vehicle</span>
                <span className="font-bold text-[#0b1f3a]">{vehicle.vehicleNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Driver</span>
                <span className="font-bold text-[#0b1f3a]">
                  {selectedDriver?.fullName || "—"}
                </span>
              </div>
              {lastCompletedDistance !== null && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Distance</span>
                  <span className="font-bold text-[#0b1f3a]">
                    {lastCompletedDistance} km
                  </span>
                </div>
              )}
            </div>

            {stage === "PREVIOUS_TRIP_COMPLETED_PROMPT" ? (
              <Button
                size="lg"
                className="w-full h-13 text-base"
                onClick={async () => {
                  await loadVehicle(true);
                }}
              >
                START MY NEW TRIP
              </Button>
            ) : (
              <Link href="/" className="w-full block">
                <Button size="lg" className="w-full h-13 text-base">
                  Done
                </Button>
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
