import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import {
  Region,
  SocketEvents,
  SocketRooms,
  UserRole,
  type BrigadeLocationPayload,
  type ChatMessagePayload,
  type ChatReadPayload,
  type ClientToServerEvents,
  type DoctorNotificationPayload,
  type EmergencyCallPayload,
  type EmergencyStatusChangePayload,
  type InterServerEvents,
  type ReminderDuePayload,
  type ReminderMissedGuardianPayload,
  type ServerToClientEvents,
  type SocketData,
  type TelemetryPayload,
} from '@alada/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { isAllowedCorsOrigin } from '../utils/network.js';

export type AladaSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

let io: AladaSocketServer | null = null;

const REGIONS = new Set<string>(Object.values(Region));
const REGION_SUBSCRIBER_ROLES = new Set<UserRole>([
  UserRole.DISPATCHER,
  UserRole.DOCTOR,
  UserRole.ADMIN,
]);

export function initSocket(httpServer: HttpServer): AladaSocketServer {
  io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    httpServer,
    {
      cors: {
        origin: (origin, callback) => {
          if (isAllowedCorsOrigin(origin, env.CORS_ORIGINS)) {
            callback(null, true);
            return;
          }
          callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
        },
        credentials: true,
      },
    },
  );

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth?.token;
    const watchDeviceId: unknown = socket.handshake.auth?.watchDeviceId;

    if (typeof token === 'string' && token.length > 0) {
      try {
        socket.data.auth = verifyAccessToken(token);
        if (typeof watchDeviceId === 'string' && watchDeviceId.trim().length > 0) {
          socket.data.watchDeviceId = watchDeviceId.trim();
        }
        next();
        return;
      } catch {
        next(new Error('UNAUTHORIZED'));
        return;
      }
    }

    if (typeof watchDeviceId === 'string' && watchDeviceId.trim().length > 0) {
      socket.data.watchDeviceId = watchDeviceId.trim();
      next();
      return;
    }

    next(new Error('UNAUTHORIZED'));
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth;
    const watchDeviceId = socket.data.watchDeviceId;

    if (watchDeviceId) {
      void socket.join(SocketRooms.watch(watchDeviceId));
    }

    if (auth) {
      const { sub: userId, role, region } = auth;
      const initialRooms: string[] = [
        SocketRooms.user(userId),
        SocketRooms.ward(userId),
        SocketRooms.role(role),
        SocketRooms.roleInRegion(role, region),
      ];

      if (role === UserRole.DISPATCHER || role === UserRole.ADMIN) {
        initialRooms.push(SocketRooms.dispatcher, SocketRooms.region(region));
      }
      if (role === UserRole.DOCTOR) {
        initialRooms.push(SocketRooms.doctor);
      }
      if (role === UserRole.ADMIN) {
        initialRooms.push(SocketRooms.admin);
      }

      void socket.join(initialRooms);
    }

    socket.on(SocketEvents.ROOM_JOIN_WATCH, (payload, ack) => {
      if (!payload?.watchDeviceId || typeof payload.watchDeviceId !== 'string') {
        ack?.({ ok: false, error: { code: 'BAD_REQUEST', message: 'Sagat belgisi nädogry' } });
        return;
      }
      void socket.join(SocketRooms.watch(payload.watchDeviceId.trim()));
      ack?.({ ok: true });
    });

    socket.on(SocketEvents.ROOM_JOIN_REGION, (payload, ack) => {
      if (!auth || !REGION_SUBSCRIBER_ROLES.has(auth.role)) {
        ack?.({ ok: false, error: { code: 'FORBIDDEN', message: 'Bu amala rugsadyňyz ýok' } });
        return;
      }
      if (!payload || !REGIONS.has(payload.region)) {
        ack?.({ ok: false, error: { code: 'BAD_REQUEST', message: 'Sebit nädogry' } });
        return;
      }
      void socket.join(SocketRooms.region(payload.region));
      ack?.({ ok: true });
    });

    socket.on(SocketEvents.ROOM_LEAVE_REGION, (payload, ack) => {
      if (payload && REGIONS.has(payload.region)) {
        void socket.leave(SocketRooms.region(payload.region));
      }
      ack?.({ ok: true });
    });

    socket.on(SocketEvents.BRIGADE_LOCATION_REPORT, async (payload, ack) => {
      if (!auth || (auth.role !== UserRole.DISPATCHER && auth.role !== UserRole.ADMIN)) {
        ack?.({ ok: false, error: { code: 'FORBIDDEN', message: 'Bu amala rugsadyňyz ýok' } });
        return;
      }
      const lat = payload?.location?.lat;
      const lng = payload?.location?.lng;
      if (
        typeof payload?.brigadeId !== 'string' ||
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      ) {
        ack?.({ ok: false, error: { code: 'BAD_REQUEST', message: 'Koordinatlar nädogry' } });
        return;
      }
      try {
        const brigade = await prisma.brigade.update({
          where: { id: payload.brigadeId },
          data: { currentLat: lat, currentLng: lng },
        });
        const active = await prisma.emergencyCall.findFirst({
          where: {
            assignedBrigadeId: brigade.id,
            status: { in: ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'] },
          },
          select: { id: true, profile: { select: { userId: true, guardianLinks: true } } },
        });

        emitBrigadeLocationUpdate(
          {
            brigadeId: brigade.id,
            code: brigade.code,
            region: brigade.region,
            specialization: brigade.specialization,
            status: brigade.status,
            location: { lat, lng },
            emergencyId: active?.id ?? null,
            updatedAt: brigade.updatedAt.toISOString(),
          },
          {
            patientUserId: active?.profile.userId ?? null,
            guardianUserIds: active?.profile.guardianLinks.map((g) => g.guardianUserId) ?? [],
          },
        );
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: { code: 'NOT_FOUND', message: 'Brigada tapylmady' } });
      }
    });

    socket.on(SocketEvents.CHAT_TYPING_SEND, (payload) => {
      if (!auth || !payload || payload.senderId !== auth.sub || typeof payload.receiverId !== 'string') {
        return;
      }
      socket.to(SocketRooms.user(payload.receiverId)).emit(SocketEvents.CHAT_TYPING, payload);
    });
  });

  return io;
}

export function getIO(): AladaSocketServer | null {
  return io;
}

// ---------------------------------------------------------------------------
// Typed Real-Time Hub Broadcast Helpers
// ---------------------------------------------------------------------------

export function emitTelemetryUpdate(
  payload: TelemetryPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>();
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }
  if (payload.isAnomaly) {
    rooms.add(SocketRooms.dispatcher);
  }
  if (rooms.size === 0) return;

  const broadcaster = io.to([...rooms]);
  broadcaster.emit(SocketEvents.TELEMETRY_UPDATE, payload);
  broadcaster.emit(SocketEvents.TELEMETRY_NEW, payload);
  if (payload.isAnomaly) {
    broadcaster.emit(SocketEvents.TELEMETRY_ANOMALY, payload);
  }
}

export function emitSosCountdownStarted(
  payload: EmergencyCallPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>();
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }
  if (rooms.size === 0) return;
  io.to([...rooms]).emit(SocketEvents.SOS_COUNTDOWN_STARTED, payload);
}

export function emitSosCancelled(
  change: EmergencyStatusChangePayload,
  call: EmergencyCallPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>([
    SocketRooms.dispatcher,
    SocketRooms.region(call.region),
    SocketRooms.emergency(call.id),
  ]);
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }

  const broadcaster = io.to([...rooms]);
  broadcaster.emit(SocketEvents.SOS_CANCELLED, { ...change, call });
  broadcaster.emit(SocketEvents.SOS_STATUS_UPDATED, { ...change, call });
  broadcaster.emit(SocketEvents.EMERGENCY_CANCELLED, change);
}

export function emitSosNewAlert(
  payload: EmergencyCallPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>([
    SocketRooms.dispatcher,
    SocketRooms.region(payload.region),
    SocketRooms.roleInRegion(UserRole.DISPATCHER, payload.region),
  ]);
  if (payload.targetHospitalId) {
    rooms.add(SocketRooms.hospital(payload.targetHospitalId));
  }
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }

  const broadcaster = io.to([...rooms]);
  broadcaster.emit(SocketEvents.SOS_NEW_ALERT, payload);
  broadcaster.emit(SocketEvents.EMERGENCY_NEW, payload);
}

export function emitSosStatusUpdated(
  change: EmergencyStatusChangePayload,
  call: EmergencyCallPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>([
    SocketRooms.dispatcher,
    SocketRooms.region(call.region),
    SocketRooms.emergency(call.id),
  ]);
  if (call.targetHospitalId) {
    rooms.add(SocketRooms.hospital(call.targetHospitalId));
  }
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }

  const broadcaster = io.to([...rooms]);
  broadcaster.emit(SocketEvents.SOS_STATUS_UPDATED, { ...change, call });
  broadcaster.emit(SocketEvents.EMERGENCY_STATUS_CHANGED, change);
  if (change.status === 'CANCELLED') {
    broadcaster.emit(SocketEvents.SOS_CANCELLED, { ...change, call });
    broadcaster.emit(SocketEvents.EMERGENCY_CANCELLED, change);
  }
  if (change.status === 'DISPATCHED') {
    broadcaster.emit(SocketEvents.EMERGENCY_ASSIGNED, call);
  }
}

export function emitBrigadeLocationUpdate(
  payload: BrigadeLocationPayload,
  targets?: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>([
    SocketRooms.dispatcher,
    SocketRooms.region(payload.region),
    SocketRooms.roleInRegion(UserRole.DISPATCHER, payload.region),
  ]);
  if (payload.emergencyId) {
    rooms.add(SocketRooms.emergency(payload.emergencyId));
  }
  if (targets?.patientUserId) {
    rooms.add(SocketRooms.user(targets.patientUserId));
  }
  for (const gId of targets?.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets?.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }

  const enrichedPayload: BrigadeLocationPayload = {
    ...payload,
    lat: payload.lat ?? payload.location.lat,
    lng: payload.lng ?? payload.location.lng,
  };

  const broadcaster = io.to([...rooms]);
  broadcaster.emit(SocketEvents.BRIGADE_LOCATION_UPDATE, enrichedPayload);
  broadcaster.emit(SocketEvents.BRIGADE_LOCATION_UPDATED, enrichedPayload);
}

export function emitChatNewMessage(payload: ChatMessagePayload): void {
  if (!io) return;
  const broadcaster = io
    .to(SocketRooms.user(payload.receiverId))
    .to(SocketRooms.user(payload.senderId));
  broadcaster.emit(SocketEvents.CHAT_NEW_MESSAGE, payload);
  broadcaster.emit(SocketEvents.CHAT_MESSAGE, payload);
}

export function emitChatRead(payload: ChatReadPayload, peerUserIds: string[]): void {
  if (!io) return;
  const rooms = new Set<string>([SocketRooms.user(payload.readerId)]);
  for (const peerId of peerUserIds) {
    rooms.add(SocketRooms.user(peerId));
  }
  io.to([...rooms]).emit(SocketEvents.CHAT_READ, payload);
}

export function emitDoctorNotification(
  payload: DoctorNotificationPayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>();
  if (targets.patientUserId) {
    rooms.add(SocketRooms.user(targets.patientUserId));
  }
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }
  if (rooms.size === 0) return;
  io.to([...rooms]).emit(SocketEvents.DOCTOR_NOTIFICATION, payload);
}

export function emitReminderDue(
  payload: ReminderDuePayload,
  targets: {
    patientUserId?: string | null;
    guardianUserIds?: string[];
    watchDeviceIds?: string[];
  },
): void {
  if (!io) return;
  const rooms = new Set<string>();
  if (targets.patientUserId) rooms.add(SocketRooms.user(targets.patientUserId));
  for (const gId of targets.guardianUserIds ?? []) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  for (const wId of targets.watchDeviceIds ?? []) {
    rooms.add(SocketRooms.watch(wId));
  }
  if (rooms.size === 0) return;
  io.to([...rooms]).emit(SocketEvents.REMINDER_DUE, payload);
}

export function emitReminderMissedGuardianAlert(
  payload: ReminderMissedGuardianPayload,
  guardianUserIds: string[],
): void {
  if (!io || guardianUserIds.length === 0) return;
  const rooms = new Set<string>();
  for (const gId of guardianUserIds) {
    rooms.add(SocketRooms.ward(gId));
    rooms.add(SocketRooms.user(gId));
  }
  io.to([...rooms]).emit(SocketEvents.REMINDER_MISSED_GUARDIAN_ALERT, payload);
}
