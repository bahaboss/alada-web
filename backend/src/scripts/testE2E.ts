import assert from 'node:assert/strict';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import {
  MEDICAL_DISCLAIMER,
  type BrigadeLocationPayload,
  type ChatMessagePayload,
  type DoctorNotificationPayload,
  type EmergencyCallPayload,
  type EmergencyStatusChangePayload,
} from '@alada/shared';
import { createApp } from '../app.js';
import { prisma } from '../lib/prisma.js';
import { clearAllBrigadeSimulations } from '../services/brigadeSimulator.js';
import { clearAllEscalationTimers } from '../services/escalationEngine.js';
import { stopReminderScheduler } from '../services/reminderEngine.js';
import { initSocket, type AladaSocketServer } from '../sockets/index.js';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function apiJson<T = any>(
  baseUrl: string,
  path: string,
  options?: { method?: string; token?: string; body?: unknown },
): Promise<{ status: number; headers: Headers; body: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const json = (await res.json()) as T;
  return { status: res.status, headers: res.headers, body: json };
}

function connectSocketClient(
  baseUrl: string,
  auth: { token?: string; watchDeviceId?: string },
): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    const timeout = setTimeout(() => {
      socket.disconnect();
      reject(new Error(`Socket connection timed out (${baseUrl})`));
    }, 6000);

    socket.on('connect', () => {
      clearTimeout(timeout);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function resolveTargetServer(): Promise<{
  baseUrl: string;
  mode: 'EXTERNAL_RUNNING' | 'EMBEDDED_BOOT';
  cleanup: () => Promise<void>;
}> {
  const candidateUrl = process.env.ALADA_API_URL ?? 'http://127.0.0.1:4000';

  if (process.env.ALADA_FORCE_EMBEDDED !== 'true') {
    try {
      const probe = await fetch(`${candidateUrl}/api/system/security-summary`, {
        signal: AbortSignal.timeout(1200),
      });
      if (probe.ok) {
        return {
          baseUrl: candidateUrl,
          mode: 'EXTERNAL_RUNNING',
          cleanup: async () => {
            await prisma.$disconnect();
          },
        };
      }
    } catch {
      // No external Stage 2 Part 2 server running on port 4000; boot embedded server cleanly
    }
  }

  const app = createApp();
  const httpServer: HttpServer = createServer(app);
  const io: AladaSocketServer = initSocket(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const port = (httpServer.address() as AddressInfo).port;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    mode: 'EMBEDDED_BOOT',
    cleanup: async () => {
      clearAllEscalationTimers();
      clearAllBrigadeSimulations();
      stopReminderScheduler();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await prisma.$disconnect();
    },
  };
}

async function runE2ESuite(): Promise<void> {
  console.log('\n==========================================================================');
  console.log('  ALADA BACKEND — FULL LIFECYCLE AUTOMATED E2E VERIFICATION (testE2E.ts)');
  console.log('==========================================================================');

  const serverCtx = await resolveTargetServer();
  const { baseUrl } = serverCtx;
  console.log(`[SERVER] Connected to ${baseUrl} (${serverCtx.mode})`);

  const openSockets: Socket[] = [];

  try {
    // -----------------------------------------------------------------------
    // STEP 1: Register & Login Citizen + Verify Auto-Accessibility for LOW vision
    // -----------------------------------------------------------------------
    console.log('\n[1/6] Citizen Registration/Login + Auto-Accessibility (visionLevel: LOW)...');
    const uniqueSuffix = String(Date.now()).slice(-6);
    const citizenPhone = `+99365${uniqueSuffix}`;
    const citizenEmail = `synag.${uniqueSuffix}@alada.tm`;

    const registerRes = await apiJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        phone: citizenPhone,
        email: citizenEmail,
        password: 'AladaUser2026!',
        firstName: 'Ýazgül',
        lastName: 'Berdiýewa',
        age: 67,
        gender: 'FEMALE',
        bloodType: 'A_POS',
        region: 'ASHGABAT',
        address: 'Aşgabat ş., Magtymguly şaýoly 84 (synag salgysy)',
        gpsConsent: true,
        gpsLat: 37.9428,
        gpsLng: 58.3812,
        hasDisability: true,
        disabilityLevel: 'GROUP_2',
        visionLevel: 'LOW',
        allergies: 'Penisillin toparyndaky dermanlar',
        chronicDiseases: 'Arterial gipertoniýa',
        isRegisteredInAladaEmergency: true,
      },
    });
    assert.equal(registerRes.status, 201, 'Citizen registration must return 201');
    assert.equal(registerRes.body.data.accessibility.required, true, 'Auto-accessibility required must be true');
    assert.equal(registerRes.body.data.accessibility.visionLevel, 'LOW');

    const citizenLogin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: citizenEmail, password: 'AladaUser2026!' },
    });
    assert.equal(citizenLogin.status, 200, 'Citizen login must return 200');
    const citizenToken: string = citizenLogin.body.data.token;
    const citizenProfileId: string = citizenLogin.body.data.profile.id;
    const citizenUserId: string = citizenLogin.body.data.user.id;
    assert.equal(citizenLogin.body.data.accessibility.required, true);
    console.log(
      `  PASS -> Citizen ${citizenEmail} registered & logged in | Auto-Accessibility: required=${citizenLogin.body.data.accessibility.required} (tier=${citizenLogin.body.data.accessibility.recommendedTier})`,
    );

    // -----------------------------------------------------------------------
    // STEP 2: Pair Watch (6-digit) -> High BP (175/105) -> COUNTDOWN -> PENDING + Hospital
    // -----------------------------------------------------------------------
    console.log(
      '\n[2/6] Pair Watch (6-digit) -> High BP (175/105 mmHg) -> COUNTDOWN -> 20s Auto-Escalation to PENDING...',
    );
    const watchDeviceId = `ALADA-WATCH-E2E-${uniqueSuffix}`;
    const reqCodeRes = await apiJson(baseUrl, '/api/integrations/watch/request-code', {
      method: 'POST',
      body: { watchDeviceId },
    });
    assert.equal(reqCodeRes.status, 201);
    const sixDigitCode: string = reqCodeRes.body.data.code;
    assert.match(sixDigitCode, /^\d{6}$/);

    const pairRes = await apiJson(baseUrl, '/api/integrations/watch/pair', {
      method: 'POST',
      token: citizenToken,
      body: { code: sixDigitCode },
    });
    assert.equal(pairRes.status, 200);
    assert.equal(pairRes.body.data.paired, true);

    // Login Dispatcher & Doctor ahead of Socket.IO connections
    const dispatcherLogin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'dispetcer1@alada.tm', password: 'Alada2026!' },
    });
    assert.equal(dispatcherLogin.status, 200);
    const dispatcherToken: string = dispatcherLogin.body.data.token;

    const doctorLogin = await apiJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { identifier: 'kardiolog@alada.tm', password: 'Alada2026!' },
    });
    assert.equal(doctorLogin.status, 200);
    const doctorToken: string = doctorLogin.body.data.token;

    const [citizenSocket, watchSocket, dispatcherSocket] = await Promise.all([
      connectSocketClient(baseUrl, { token: citizenToken }),
      connectSocketClient(baseUrl, { watchDeviceId }),
      connectSocketClient(baseUrl, { token: dispatcherToken }),
    ]);
    openSockets.push(citizenSocket, watchSocket, dispatcherSocket);

    const countdownEvents: EmergencyCallPayload[] = [];
    const dispatcherNewAlerts: EmergencyCallPayload[] = [];
    const statusUpdates: Array<EmergencyStatusChangePayload & { call?: EmergencyCallPayload }> = [];
    const brigadeMoves: BrigadeLocationPayload[] = [];
    const doctorNotifications: DoctorNotificationPayload[] = [];
    const chatMessages: ChatMessagePayload[] = [];

    watchSocket.on('sos:countdown_started', (p: EmergencyCallPayload) => countdownEvents.push(p));
    dispatcherSocket.on('sos:new_alert', (p: EmergencyCallPayload) => dispatcherNewAlerts.push(p));
    citizenSocket.on('sos:status_updated', (p) => statusUpdates.push(p));
    dispatcherSocket.on('brigade:location_update', (p: BrigadeLocationPayload) =>
      brigadeMoves.push(p),
    );
    citizenSocket.on('doctor:notification', (p: DoctorNotificationPayload) =>
      doctorNotifications.push(p),
    );
    citizenSocket.on('chat:new_message', (p: ChatMessagePayload) => chatMessages.push(p));

    const telemetryRes = await apiJson(baseUrl, '/api/telemetry', {
      method: 'POST',
      body: {
        watchDeviceId,
        source: 'ALADA_WATCH',
        systolicBp: 175,
        diastolicBp: 105,
        heartRate: 114,
        spo2: 95,
        gpsLat: 37.9428,
        gpsLng: 58.3812,
      },
    });
    assert.equal(telemetryRes.status, 201);
    assert.equal(telemetryRes.body.data.autoSosTriggered, true);
    const sosCallId: string = telemetryRes.body.data.emergencyCall.id;
    assert.equal(telemetryRes.body.data.emergencyCall.status, 'COUNTDOWN');

    await sleep(250);
    assert(
      countdownEvents.some((e) => e.id === sosCallId),
      'Watch socket must receive sos:countdown_started',
    );
    console.log(
      `  -> Paired ${watchDeviceId} (code ${sixDigitCode}) | BP 175/105 triggered COUNTDOWN (${sosCallId}); waiting ~20.5s for server-side escalation...`,
    );

    await sleep(21200);

    const escalatedAlert = dispatcherNewAlerts.find((a) => a.id === sosCallId);
    assert(escalatedAlert, 'Dispatcher must receive sos:new_alert after 20s server countdown');
    assert.equal(escalatedAlert.status, 'PENDING');
    assert(escalatedAlert.targetHospitalId, 'Nearest regional hospital must be assigned');
    console.log(
      `  PASS -> Auto-escalated ${sosCallId} to PENDING | Assigned local hospital ID: ${escalatedAlert.targetHospitalId}`,
    );

    // -----------------------------------------------------------------------
    // STEP 3: Dispatcher Workflow + Smart Recommendation + Live Simulated GPS Movement
    //         (+ Routing API & Consultation Hub / Doctor Push Notification)
    // -----------------------------------------------------------------------
    console.log(
      '\n[3/6] Dispatcher Workflow -> Smart Brigade Recommendation -> Live 5x GPS Simulation + Consultation Hub...',
    );
    const calledRes = await apiJson(baseUrl, `/api/crm/dispatcher/calls/${sosCallId}/called`, {
      method: 'PATCH',
      token: dispatcherToken,
    });
    assert.equal(calledRes.status, 200);
    assert.equal(calledRes.body.data.call.dispatcherCalledPatient, true);

    const recRes = await apiJson(baseUrl, `/api/emergency/recommend/${sosCallId}`, {
      token: dispatcherToken,
    });
    assert.equal(recRes.status, 200);
    const candidates = recRes.body.data.candidates as Array<{
      brigadeId: string;
      code: string;
      etaMinutes: number;
    }>;
    assert(candidates.length > 0, 'Smart brigade recommendation must return available brigades');
    const chosenBrigade = candidates[0];

    // Verify Smart Routing endpoint directly
    const calcRouteRes = await apiJson(baseUrl, '/api/routing/calculate', {
      method: 'POST',
      token: dispatcherToken,
      body: {
        fromLat: 37.9225,
        fromLng: 58.3612,
        toLat: 37.9428,
        toLng: 58.3812,
      },
    });
    assert.equal(calcRouteRes.status, 200);
    assert(calcRouteRes.body.data.route.pointsCount >= 2);
    assert(calcRouteRes.body.data.route.distanceKm > 0);

    // Dispatch brigade with demoSpeed: '5x' (~15s full route simulation)
    const assignRes = await apiJson(baseUrl, `/api/crm/dispatcher/calls/${sosCallId}/assign`, {
      method: 'PATCH',
      token: dispatcherToken,
      body: {
        brigadeId: chosenBrigade.brigadeId,
        status: 'EN_ROUTE',
        demoSpeed: '5x',
      },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.data.call.status, 'EN_ROUTE');
    assert.equal(assignRes.body.data.simulationStarted, true);

    // While the 15s ambulance simulation runs, verify Duty Doctor Pool, Urgent Chat & Doctor Notification!
    const dutyDoctorsRes = await apiJson(baseUrl, '/api/consultations/duty-doctors', {
      token: citizenToken,
    });
    assert.equal(dutyDoctorsRes.status, 200);
    assert(dutyDoctorsRes.body.data.dutyDoctors.length > 0, 'Duty doctors pool must be non-empty');

    const dutyMsgRes = await apiJson(baseUrl, '/api/consultations/messages', {
      method: 'POST',
      token: citizenToken,
      body: {
        chatType: 'DUTY_DOCTOR',
        message: 'Gan basyşym 175/105 boldy, tiz kömek ýolda, näme etmeli?',
      },
    });
    assert.equal(dutyMsgRes.status, 201);
    assert(
      dutyMsgRes.body.data.patientSnapshot?.anonymizedCode?.startsWith('HASSA-'),
      'DUTY_DOCTOR message must attach anonymized medical card',
    );
    assert.equal(dutyMsgRes.body.data.patientSnapshot.latestBp, '175/105');

    const notifyRes = await apiJson(baseUrl, '/api/crm/doctor/notify-patient', {
      method: 'POST',
      token: doctorToken,
      body: {
        patientProfileId: citizenProfileId,
        notificationType: 'MEDICATION_UPDATE',
        messageTk: 'Tiz kömek ýetip gelýänçä rahat oturyň we goşmaça derman kabul etmäň.',
      },
    });
    assert.equal(notifyRes.status, 201);

    // Wait for the 5x GPS simulation (10 ticks x 1.5s = 15s) to finish reaching ARRIVED
    await sleep(16500);

    const callMoves = brigadeMoves.filter((m) => m.emergencyId === sosCallId);
    assert(
      callMoves.length >= 5,
      `Expected multiple simulated GPS ticks, received ${callMoves.length}`,
    );
    assert(
      callMoves.some((m) => (m.progressPercent ?? 0) === 100),
      'Simulated brigade route must reach 100% progress',
    );
    assert(
      statusUpdates.some((s) => s.emergencyId === sosCallId && s.status === 'ARRIVED'),
      'Call must automatically transition to ARRIVED when simulation reaches 100%',
    );
    assert(
      doctorNotifications.some((n) => n.patientProfileId === citizenProfileId),
      'Citizen must receive real-time doctor:notification',
    );
    assert(chatMessages.length >= 1, 'Citizen must receive real-time chat:new_message');

    // Complete the call so brigade returns to AVAILABLE
    const completeRes = await apiJson(baseUrl, `/api/crm/dispatcher/calls/${sosCallId}/status`, {
      method: 'PATCH',
      token: dispatcherToken,
      body: { status: 'COMPLETED' },
    });
    assert.equal(completeRes.status, 200);
    console.log(
      `  PASS -> Brigade ${chosenBrigade.code} dispatched (route=${calcRouteRes.body.data.route.source}, ${calcRouteRes.body.data.route.distanceKm} km) | Emitted ${callMoves.length} live GPS ticks -> ARRIVED -> COMPLETED | Duty Doctor snapshot & doctor:notification verified!`,
    );

    // -----------------------------------------------------------------------
    // STEP 4: AI Pharmacy Symptom Triage + Nearest 24/7 Pharmacy + Mandatory Disclaimer
    // -----------------------------------------------------------------------
    console.log(
      '\n[4/6] AI Pharmacy Symptom Triage + Nearest 24/7 Pharmacy + Mandatory Turkmen Disclaimer...',
    );
    const aiRes = await apiJson(baseUrl, '/api/pharmacy-ai/analyze', {
      method: 'POST',
      token: citizenToken,
      body: {
        symptoms: 'Başym agyrýar we gan basyşym ýokarlandy',
        gpsLat: 37.9428,
        gpsLng: 58.3812,
        region: 'ASHGABAT',
      },
    });
    assert.equal(aiRes.status, 200);
    assert(aiRes.body.data.triage.severity, 'Triage severity must be present');
    assert(
      aiRes.body.data.nearestPharmacies24x7.length > 0 &&
        aiRes.body.data.nearestPharmacies24x7[0].is24x7 === true,
      'Nearest 24/7 pharmacy must be returned',
    );
    assert.equal(
      aiRes.body.data.disclaimer,
      MEDICAL_DISCLAIMER,
      'Exact mandatory Turkmen medical safety disclaimer must be present',
    );
    console.log(
      `  PASS -> Severity=${aiRes.body.data.triage.severity} | Nearest 24/7 Pharmacy: "${aiRes.body.data.nearestPharmacies24x7[0].name}" (${aiRes.body.data.nearestPharmacies24x7[0].distanceKm} km) | Mandatory Turkmen disclaimer verified.`,
    );

    // -----------------------------------------------------------------------
    // STEP 5: Secret Admin 6-Digit PIN Login + Shift Schedule + AuditLog Verification
    // -----------------------------------------------------------------------
    console.log(
      '\n[5/6] Secret Admin 6-Digit PIN Login + Create Shift Schedule + AuditLog Verification...',
    );
    const adminLoginRes = await apiJson(baseUrl, '/api/auth/admin-login', {
      method: 'POST',
      body: {
        email: 'admin@alada.tm',
        password: 'Alada2026!',
        pin: '202601',
      },
    });
    assert.equal(adminLoginRes.status, 200);
    assert.equal(adminLoginRes.body.data.adminPinVerified, true);
    assert(
      adminLoginRes.headers.get('ratelimit-limit'),
      'Admin PIN endpoint must include RateLimit-Limit header',
    );
    const adminToken: string = adminLoginRes.body.data.token;

    const shiftNow = new Date();
    const shiftEnd = new Date(shiftNow.getTime() + 8 * 3600 * 1000);
    const createShiftRes = await apiJson(baseUrl, '/api/alada-core-admin/shifts', {
      method: 'POST',
      token: adminToken,
      body: {
        brigadeId: chosenBrigade.brigadeId,
        staffUserId: doctorLogin.body.data.user.id,
        shiftDate: shiftNow.toISOString(),
        shiftStart: shiftNow.toISOString(),
        shiftEnd: shiftEnd.toISOString(),
        roleLabel: 'E2E Synag Kardiolog Nobatçylygy',
        region: 'ASHGABAT',
      },
    });
    assert.equal(createShiftRes.status, 201);
    const createdShiftId: string = createShiftRes.body.data.shift.id;

    const auditLogsRes = await apiJson(baseUrl, '/api/alada-core-admin/audit-logs?limit=20', {
      token: adminToken,
    });
    assert.equal(auditLogsRes.status, 200);
    const matchingAudit = auditLogsRes.body.data.auditLogs.find(
      (log: { action: string; targetId: string }) =>
        log.action === 'SHIFT_CREATED' && log.targetId === createdShiftId,
    );
    assert(matchingAudit, 'AuditLog must record SHIFT_CREATED for the newly created shift');
    console.log(
      `  PASS -> Secret Admin authenticated with 6-digit PIN | Created shift ${createdShiftId} | Confirmed AuditLog entry ${matchingAudit.id} (action=SHIFT_CREATED).`,
    );

    // Clean up temporary test shift
    await apiJson(baseUrl, `/api/alada-core-admin/shifts/${createdShiftId}`, {
      method: 'DELETE',
      token: adminToken,
    });

    // -----------------------------------------------------------------------
    // STEP 6: SMS Fallback Parser + Analytics Overview + UTF-8 BOM CSV + Security Summary
    // -----------------------------------------------------------------------
    console.log(
      '\n[6/6] SMS Fallback Parser + Regional Analytics + UTF-8 BOM Turkmen CSV Export + Security Summary...',
    );
    const smsText = `ALADA#SOS#${citizenPhone}#37.9435,58.3821#BP188/114#HR146`;
    const smsRes = await apiJson(baseUrl, '/api/sync/sms-fallback', {
      method: 'POST',
      body: { smsText },
    });
    assert.equal(smsRes.status, 201);
    assert.equal(smsRes.body.data.call.triggeredBy, 'SMS_FALLBACK');
    assert.equal(smsRes.body.data.call.priority, 'CRITICAL');

    const analyticsRes = await apiJson(baseUrl, '/api/analytics/overview', {
      token: dispatcherToken,
    });
    assert.equal(analyticsRes.status, 200);
    assert.equal(
      analyticsRes.body.data.regionalLoad.length,
      7,
      'Analytics must cover all 5 velayats + Aşgabat & Arkadag (7 regions)',
    );

    const csvRes = await fetch(`${baseUrl}/api/analytics/export.csv`, {
      headers: { Authorization: `Bearer ${dispatcherToken}` },
    });
    assert.equal(csvRes.status, 200);
    const rawBuffer = Buffer.from(await csvRes.arrayBuffer());
    // UTF-8 BOM bytes: EF BB BF
    assert.equal(rawBuffer[0], 0xef, 'CSV must begin with UTF-8 BOM byte 0xEF');
    assert.equal(rawBuffer[1], 0xbb, 'CSV must begin with UTF-8 BOM byte 0xBB');
    assert.equal(rawBuffer[2], 0xbf, 'CSV must begin with UTF-8 BOM byte 0xBF');
    const csvText = rawBuffer.toString('utf8');
    assert(csvText.includes('Çagyryş Belgisi,Näsag Kody (Anonim),Ýaşy,Gan Topary'));
    assert(csvText.includes('HASSA-'), 'CSV must anonymize patient records');
    assert(!csvText.includes(citizenPhone), 'CSV must NOT leak raw patient phone numbers');

    const secRes = await apiJson(baseUrl, '/api/system/security-summary');
    assert.equal(secRes.status, 200);
    assert.equal(secRes.body.data.privacyAndDemoMode.anonymizedDemoModeActive, true);
    assert(secRes.body.data.openSourceAttributions.length >= 6);

    // Clean up test citizen records so demo DB stays tidy
    await prisma.emergencyCall.deleteMany({ where: { profileId: citizenProfileId } });
    await prisma.healthTelemetry.deleteMany({ where: { profileId: citizenProfileId } });
    await prisma.medicationReminder.deleteMany({ where: { profileId: citizenProfileId } });
    await prisma.watchPairingCode.deleteMany({ where: { watchDeviceId } });
    await prisma.consultationMessage.deleteMany({
      where: { OR: [{ senderId: citizenUserId }, { receiverId: citizenUserId }] },
    });
    await prisma.patientProfile.delete({ where: { id: citizenProfileId } });
    await prisma.user.delete({ where: { id: citizenUserId } });

    console.log(
      `  PASS -> SMS Fallback (${smsRes.body.data.call.id}) | 7-Region Analytics Overview | UTF-8 BOM (EF BB BF) Turkmen CSV (${csvText.trim().split('\n').length} lines, anonymized) | Security Summary verified!`,
    );

    console.log('\n==========================================================================');
    console.log('  ALL 6 END-TO-END LIFECYCLE SUITES PASSED WITH ZERO ERRORS');
    console.log('==========================================================================\n');
    process.exitCode = 0;
  } catch (err) {
    console.error('\n[E2E TEST FAILED]', err);
    process.exitCode = 1;
  } finally {
    for (const s of openSockets) {
      s.disconnect();
    }
    await serverCtx.cleanup();
    setImmediate(() => process.exit(process.exitCode ?? 0));
  }
}

void runE2ESuite();
