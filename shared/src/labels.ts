/**
 * User-facing labels (Turkmen, Latin script) for shared enums.
 * Code identifiers stay in English; only display strings are localized.
 */
import {
  BloodType,
  BrigadeSpecialization,
  BrigadeStatus,
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
  Region,
  UserRole,
  VisionLevel,
} from './enums.js';

export const ROLE_LABELS: Record<UserRole, string> = {
  CITIZEN: 'Raýat',
  DISPATCHER: 'Dispetçer',
  DOCTOR: 'Lukman',
  PHARMACIST: 'Aptekaçy',
  ADMIN: 'Administrator',
};

export const REGION_LABELS: Record<Region, string> = {
  AHAL: 'Ahal welaýaty',
  BALKAN: 'Balkan welaýaty',
  DASHOGUZ: 'Daşoguz welaýaty',
  LEBAP: 'Lebap welaýaty',
  MARY: 'Mary welaýaty',
  ASHGABAT: 'Aşgabat şäheri',
  ARKADAG: 'Arkadag şäheri',
};

export const BLOOD_TYPE_LABELS: Record<BloodType, string> = {
  O_POS: 'I+',
  O_NEG: 'I−',
  A_POS: 'II+',
  A_NEG: 'II−',
  B_POS: 'III+',
  B_NEG: 'III−',
  AB_POS: 'IV+',
  AB_NEG: 'IV−',
};

export const VISION_LEVEL_LABELS: Record<VisionLevel, string> = {
  GOOD: 'Gowy',
  MODERATE: 'Orta',
  LOW: 'Pes',
  BLIND: 'Görüşi ýok',
};

export const EMERGENCY_STATUS_LABELS: Record<EmergencyStatus, string> = {
  COUNTDOWN: 'Yzyna sanaş',
  CANCELLED: 'Ýatyryldy',
  PENDING: 'Garaşylýar',
  DISPATCHED: 'Brigada iberildi',
  EN_ROUTE: 'Ýolda',
  ARRIVED: 'Ýetip geldi',
  COMPLETED: 'Tamamlandy',
};

export const EMERGENCY_PRIORITY_LABELS: Record<EmergencyPriority, string> = {
  CRITICAL: 'Örän howply',
  HIGH: 'Ýokary',
  NORMAL: 'Adaty',
};

export const BRIGADE_SPECIALIZATION_LABELS: Record<BrigadeSpecialization, string> = {
  CARDIOLOGY: 'Kardiologiýa',
  REANIMATION: 'Reanimasiýa',
  GENERAL: 'Umumy',
};

export const BRIGADE_STATUS_LABELS: Record<BrigadeStatus, string> = {
  AVAILABLE: 'Boş',
  BUSY: 'Meşgul',
  OFFLINE: 'Işde däl',
};

export const EMERGENCY_TRIGGER_LABELS: Record<EmergencyTrigger, string> = {
  WATCH_SOS: 'Alada Watch SOS düwmesi',
  WATCH_FALL: 'Alada Watch ýykylma anyklaýjysy',
  BP_ANOMALY: 'Gan basyşy / ýürek urşy anomaliýasy',
  MOBILE_SOS: 'Alada Mobil SOS çagyryşy',
  GUARDIAN: 'Hossar tarapyndan çagyryş',
  WEB_SOS: 'Web portaly SOS çagyryşy',
  SMS_FALLBACK: 'Oflaýn SMS ätiýaçlyk çagyryşy',
};
