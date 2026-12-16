/**
 * Compile-time guarantee that Prisma enums and @alada/shared enums are identical.
 * If the schema and shared package drift, `tsc` fails here.
 * (Type-only module: emits no runtime code.)
 */
import type { $Enums } from '@prisma/client';
import type {
  AppointmentStatus,
  AppointmentType,
  BloodType,
  BrigadeSpecialization,
  BrigadeStatus,
  ChatType,
  DisabilityLevel,
  DonationStatus,
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
  FacilityType,
  Gender,
  Region,
  TelemetrySource,
  UserRole,
  VisionLevel,
} from '@alada/shared';

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;

export type EnumParityChecks = [
  Assert<Equals<$Enums.UserRole, UserRole>>,
  Assert<Equals<$Enums.Region, Region>>,
  Assert<Equals<$Enums.Gender, Gender>>,
  Assert<Equals<$Enums.BloodType, BloodType>>,
  Assert<Equals<$Enums.VisionLevel, VisionLevel>>,
  Assert<Equals<$Enums.DisabilityLevel, DisabilityLevel>>,
  Assert<Equals<$Enums.TelemetrySource, TelemetrySource>>,
  Assert<Equals<$Enums.EmergencyTrigger, EmergencyTrigger>>,
  Assert<Equals<$Enums.EmergencyStatus, EmergencyStatus>>,
  Assert<Equals<$Enums.EmergencyPriority, EmergencyPriority>>,
  Assert<Equals<$Enums.FacilityType, FacilityType>>,
  Assert<Equals<$Enums.BrigadeSpecialization, BrigadeSpecialization>>,
  Assert<Equals<$Enums.BrigadeStatus, BrigadeStatus>>,
  Assert<Equals<$Enums.AppointmentType, AppointmentType>>,
  Assert<Equals<$Enums.AppointmentStatus, AppointmentStatus>>,
  Assert<Equals<$Enums.DonationStatus, DonationStatus>>,
  Assert<Equals<$Enums.ChatType, ChatType>>,
];
