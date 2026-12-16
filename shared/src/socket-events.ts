/**
 * Socket.IO event names, room naming and strongly typed event maps.
 * Use with: `new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>()`
 * and `io<ServerToClientEvents, ClientToServerEvents>()` on clients.
 */
import type { Region, UserRole } from './enums.js';
import type {
  AuthTokenPayload,
  BrigadeLocationPayload,
  BrigadeStatusPayload,
  ChatMessagePayload,
  ChatReadPayload,
  ChatTypingPayload,
  DoctorNotificationPayload,
  EmergencyCallPayload,
  EmergencyStatusChangePayload,
  EntityChangedPayload,
  JoinRegionPayload,
  JoinWatchPayload,
  ReminderDuePayload,
  ReminderMissedGuardianPayload,
  SocketErrorPayload,
  TelemetryPayload,
} from './types.js';

export const SocketEvents = {
  // --- Client -> Server -----------------------------------------------------
  ROOM_JOIN_REGION: 'room:join-region',
  ROOM_LEAVE_REGION: 'room:leave-region',
  ROOM_JOIN_WATCH: 'room:join-watch',
  BRIGADE_LOCATION_REPORT: 'brigade:location-report',
  CHAT_TYPING_SEND: 'chat:typing-send',

  // --- Server -> Client (Primary Real-Time Hub Events) ----------------------
  TELEMETRY_UPDATE: 'telemetry:update',
  SOS_COUNTDOWN_STARTED: 'sos:countdown_started',
  SOS_CANCELLED: 'sos:cancelled',
  SOS_NEW_ALERT: 'sos:new_alert',
  SOS_STATUS_UPDATED: 'sos:status_updated',
  BRIGADE_LOCATION_UPDATE: 'brigade:location_update',
  CHAT_NEW_MESSAGE: 'chat:new_message',
  REMINDER_DUE: 'reminder:due',
  REMINDER_MISSED_GUARDIAN_ALERT: 'reminder:missed_guardian_alert',
  DOCTOR_NOTIFICATION: 'doctor:notification',

  // --- Server -> Client (Additional / Legacy Aliases) -----------------------
  EMERGENCY_NEW: 'emergency:new',
  EMERGENCY_STATUS_CHANGED: 'emergency:status-changed',
  EMERGENCY_CANCELLED: 'emergency:cancelled',
  EMERGENCY_ASSIGNED: 'emergency:assigned',
  BRIGADE_LOCATION_UPDATED: 'brigade:location-updated',
  BRIGADE_STATUS_UPDATED: 'brigade:status-updated',
  TELEMETRY_NEW: 'telemetry:new',
  TELEMETRY_ANOMALY: 'telemetry:anomaly',
  CHAT_MESSAGE: 'chat:message',
  CHAT_READ: 'chat:read',
  CHAT_TYPING: 'chat:typing',
  APPOINTMENT_UPDATED: 'appointment:updated',
  SHIFT_UPDATED: 'shift:updated',
  SYSTEM_ERROR: 'system:error',
} as const;
export type SocketEventName = (typeof SocketEvents)[keyof typeof SocketEvents];

/** Canonical room names. Keep all room string building here. */
export const SocketRooms = {
  user: (userId: string) => `user:${userId}`,
  ward: (guardianId: string) => `ward:${guardianId}`,
  watch: (watchDeviceId: string) => `watch:${watchDeviceId}`,
  hospital: (hospitalId: string) => `hospital:${hospitalId}`,
  dispatcher: 'role:dispatcher',
  doctor: 'role:doctor',
  admin: 'role:admin',
  region: (region: Region) => `region:${region}`,
  roleInRegion: (role: UserRole, region: Region) => `role:${role}:region:${region}`,
  role: (role: UserRole) => `role:${role}`,
  emergency: (emergencyId: string) => `emergency:${emergencyId}`,
} as const;

/** Acknowledgement callback shape for client -> server events. */
export type SocketAck = (result: { ok: true } | { ok: false; error: SocketErrorPayload }) => void;

export interface ClientToServerEvents {
  [SocketEvents.ROOM_JOIN_REGION]: (payload: JoinRegionPayload, ack?: SocketAck) => void;
  [SocketEvents.ROOM_LEAVE_REGION]: (payload: JoinRegionPayload, ack?: SocketAck) => void;
  [SocketEvents.ROOM_JOIN_WATCH]: (payload: JoinWatchPayload, ack?: SocketAck) => void;
  [SocketEvents.BRIGADE_LOCATION_REPORT]: (
    payload: Pick<BrigadeLocationPayload, 'brigadeId' | 'location'>,
    ack?: SocketAck,
  ) => void;
  [SocketEvents.CHAT_TYPING_SEND]: (payload: ChatTypingPayload) => void;
}

export interface ServerToClientEvents {
  // Primary Real-Time Hub Events
  [SocketEvents.TELEMETRY_UPDATE]: (payload: TelemetryPayload) => void;
  [SocketEvents.SOS_COUNTDOWN_STARTED]: (payload: EmergencyCallPayload) => void;
  [SocketEvents.SOS_CANCELLED]: (payload: EmergencyStatusChangePayload & { call?: EmergencyCallPayload }) => void;
  [SocketEvents.SOS_NEW_ALERT]: (payload: EmergencyCallPayload) => void;
  [SocketEvents.SOS_STATUS_UPDATED]: (payload: EmergencyStatusChangePayload & { call?: EmergencyCallPayload }) => void;
  [SocketEvents.BRIGADE_LOCATION_UPDATE]: (payload: BrigadeLocationPayload) => void;
  [SocketEvents.CHAT_NEW_MESSAGE]: (payload: ChatMessagePayload) => void;
  [SocketEvents.REMINDER_DUE]: (payload: ReminderDuePayload) => void;
  [SocketEvents.REMINDER_MISSED_GUARDIAN_ALERT]: (payload: ReminderMissedGuardianPayload) => void;
  [SocketEvents.DOCTOR_NOTIFICATION]: (payload: DoctorNotificationPayload) => void;

  // Additional / Legacy Aliases
  [SocketEvents.EMERGENCY_NEW]: (payload: EmergencyCallPayload) => void;
  [SocketEvents.EMERGENCY_STATUS_CHANGED]: (payload: EmergencyStatusChangePayload) => void;
  [SocketEvents.EMERGENCY_CANCELLED]: (payload: EmergencyStatusChangePayload) => void;
  [SocketEvents.EMERGENCY_ASSIGNED]: (payload: EmergencyCallPayload) => void;
  [SocketEvents.BRIGADE_LOCATION_UPDATED]: (payload: BrigadeLocationPayload) => void;
  [SocketEvents.BRIGADE_STATUS_UPDATED]: (payload: BrigadeStatusPayload) => void;
  [SocketEvents.TELEMETRY_NEW]: (payload: TelemetryPayload) => void;
  [SocketEvents.TELEMETRY_ANOMALY]: (payload: TelemetryPayload) => void;
  [SocketEvents.CHAT_MESSAGE]: (payload: ChatMessagePayload) => void;
  [SocketEvents.CHAT_READ]: (payload: ChatReadPayload) => void;
  [SocketEvents.CHAT_TYPING]: (payload: ChatTypingPayload) => void;
  [SocketEvents.APPOINTMENT_UPDATED]: (payload: EntityChangedPayload) => void;
  [SocketEvents.SHIFT_UPDATED]: (payload: EntityChangedPayload) => void;
  [SocketEvents.SYSTEM_ERROR]: (payload: SocketErrorPayload) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

/** Data attached to each socket by the backend handshake middleware. */
export interface SocketData {
  auth?: AuthTokenPayload;
  watchDeviceId?: string;
}
