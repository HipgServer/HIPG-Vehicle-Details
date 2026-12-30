import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type FuelLevel = "Empty" | "1/4" | "1/2" | "3/4" | "Full";
export type TripStatus = "ACTIVE" | "COMPLETED" | "CANCELLED";
export type CleaningStatus = "Cleaned" | "Washed" | "Need to Wash" | "Not Cleaned";
export type VehicleCondition = "Good" | "Minor Issue" | "Damaged" | "Requires Maintenance";
export type ClosureMethod = "NORMAL" | "COMPLETED_BY_NEXT_DRIVER" | "ADMIN_MANUAL";

export interface IHandoverRecord {
  handoverId: string;
  status: "HANDED_OVER" | "RETURNED";
  toDriverId?: Types.ObjectId | null;
  toExternalName?: string;
  specialNote?: string;
  handedOverAt: Date;
  handoverOdometer?: number;
  handoverImageId?: Types.ObjectId | null;
  returnedAt?: Date;
  returnOdometer?: number;
  returnImageId?: Types.ObjectId | null;
  returnDamageNote?: string;
  returnDamageImageIds?: Types.ObjectId[];
}

export interface ITrip extends Document {
  tripId: string;
  vehicleId: Types.ObjectId;
  driverId: Types.ObjectId;
  tripDate: string;
  tripStatus: TripStatus;

  tripStartTimestamp: Date;
  actualEndTime?: Date;
  closureTimestamp?: Date;

  startFuelLevel: FuelLevel;
  startFuelPercentage: number;
  startFuelNotes?: string;
  startVehicleCondition?: VehicleCondition;
  startConditionNotes?: string;

  endFuelLevel?: FuelLevel;
  endFuelPercentage?: number;

  startOdometer: number;
  endOdometer?: number;
  distanceTravelled?: number;
  odometerSuppliedBy?: Types.ObjectId;

  fuelAdded?: boolean;
  fuelQuantity?: number;
  fuelType?: string;

  cleaningStatus?: CleaningStatus;
  cleaningNotes?: string;

  vehicleCondition?: VehicleCondition;
  problemDescription?: string;
  specialNotes?: string;
  additionalRemarks?: string;

  completedBy?: Types.ObjectId;
  completedByModel?: "Driver" | "AdminUser";
  closureMethod?: ClosureMethod;
  closureReason?: string;

  handovers?: IHandoverRecord[];

  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TripSchema = new Schema<ITrip>(
  {
    tripId: { type: String, required: true, unique: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true, index: true },
    driverId: { type: Schema.Types.ObjectId, ref: "Driver", required: true, index: true },
    tripDate: { type: String, required: true, index: true },
    tripStatus: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "CANCELLED"],
      default: "ACTIVE",
      required: true,
      index: true,
    },

    tripStartTimestamp: { type: Date, required: true, default: Date.now },
    actualEndTime: { type: Date },
    closureTimestamp: { type: Date },

    startFuelLevel: {
      type: String,
      enum: ["Empty", "1/4", "1/2", "3/4", "Full"],
      required: true,
    },
    startFuelPercentage: { type: Number, required: true, min: 0, max: 100 },
    startFuelNotes: { type: String, trim: true, default: "" },
    startVehicleCondition: {
      type: String,
      enum: ["Good", "Minor Issue", "Damaged", "Requires Maintenance"],
      default: "Good",
    },
    startConditionNotes: { type: String, trim: true, default: "" },

    endFuelLevel: {
      type: String,
      enum: ["Empty", "1/4", "1/2", "3/4", "Full"],
    },
    endFuelPercentage: { type: Number, min: 0, max: 100 },

    startOdometer: { type: Number, required: true, min: 0 },
    endOdometer: { type: Number, min: 0 },
    distanceTravelled: { type: Number, min: 0 },
    odometerSuppliedBy: { type: Schema.Types.ObjectId, ref: "Driver" },

    fuelAdded: { type: Boolean, default: false },
    fuelQuantity: { type: Number, min: 0, default: 0 },
    fuelType: { type: String, trim: true },

    cleaningStatus: {
      type: String,
      enum: ["Cleaned", "Washed", "Need to Wash", "Not Cleaned"],
    },
    cleaningNotes: { type: String, trim: true, default: "" },

    vehicleCondition: {
      type: String,
      enum: ["Good", "Minor Issue", "Damaged", "Requires Maintenance"],
    },
    problemDescription: { type: String, trim: true, default: "" },
    specialNotes: { type: String, trim: true, default: "" },
    additionalRemarks: { type: String, trim: true, default: "" },

    completedBy: { type: Schema.Types.ObjectId, refPath: "completedByModel" },
    completedByModel: { type: String, enum: ["Driver", "AdminUser"] },
    closureMethod: {
      type: String,
      enum: ["NORMAL", "COMPLETED_BY_NEXT_DRIVER", "ADMIN_MANUAL"],
    },
    closureReason: { type: String, trim: true, default: "" },

    handovers: [
      {
        handoverId: { type: String, required: true },
        status: {
          type: String,
          enum: ["HANDED_OVER", "RETURNED"],
          default: "HANDED_OVER",
          required: true,
        },
        toDriverId: { type: Schema.Types.ObjectId, ref: "Driver", default: null },
        toExternalName: { type: String, trim: true, default: "" },
        specialNote: { type: String, trim: true, default: "" },
        handedOverAt: { type: Date, required: true, default: Date.now },
        handoverOdometer: { type: Number, min: 0 },
        handoverImageId: { type: Schema.Types.ObjectId, ref: "ImageRecord", default: null },
        returnedAt: { type: Date },
        returnOdometer: { type: Number, min: 0 },
        returnImageId: { type: Schema.Types.ObjectId, ref: "ImageRecord", default: null },
        returnDamageNote: { type: String, trim: true, default: "" },
        returnDamageImageIds: [{ type: Schema.Types.ObjectId, ref: "ImageRecord" }],
      },
    ],

    idempotencyKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

// CRITICAL CONCURRENCY GUARANTEE:
// Only ONE ACTIVE trip can exist per vehicle at any point in time.
TripSchema.index(
  { vehicleId: 1 },
  {
    unique: true,
    partialFilterExpression: { tripStatus: "ACTIVE" },
    name: "unique_active_trip_per_vehicle",
  }
);

TripSchema.index({ tripStartTimestamp: -1 });
TripSchema.index({ closureMethod: 1, tripStatus: 1 });

export const Trip: Model<ITrip> =
  mongoose.models.Trip || mongoose.model<ITrip>("Trip", TripSchema);

