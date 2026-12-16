import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ADMIN_PANEL_ROUTE, UserRole } from '@alada/shared';
import { RequireRole, RequireSecretAdmin } from './components/auth/RouteGuards';
import { FloatingAiAssistant } from './components/assistant/FloatingAiAssistant';
import GhostFibers from './components/effects/GhostFibers';
import GlowCursor from './components/effects/GlowCursor';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import {
  RightEdgeQuickDock,
  UiPreferencesProvider,
  useUiPreferences,
} from './context/UiPreferencesContext';
import { PublicLayout } from './layouts/PublicLayout';
import { HomePage } from './pages/public/HomePage';

const SystemPage = lazy(() =>
  import('./pages/public/SystemPage').then((m) => ({ default: m.SystemPage })),
);
const RegionsPage = lazy(() =>
  import('./pages/public/RegionsPage').then((m) => ({ default: m.RegionsPage })),
);
const DevicesPage = lazy(() =>
  import('./pages/public/DevicesPage').then((m) => ({ default: m.DevicesPage })),
);
const StatisticsPage = lazy(() =>
  import('./pages/public/StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
);
const TrainingsPage = lazy(() =>
  import('./pages/public/TrainingsPage').then((m) => ({ default: m.TrainingsPage })),
);
const PharmacistCrmPage = lazy(() =>
  import('./pages/crm/PharmacistCrmPage').then((m) => ({ default: m.PharmacistCrmPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const CitizenLoginPage = lazy(() =>
  import('./pages/AuthEntryPages').then((m) => ({ default: m.CitizenLoginPage })),
);
const CitizenRegisterPage = lazy(() =>
  import('./pages/AuthEntryPages').then((m) => ({ default: m.CitizenRegisterPage })),
);
const StaffCrmLoginPage = lazy(() =>
  import('./pages/AuthEntryPages').then((m) => ({ default: m.StaffCrmLoginPage })),
);
const DownloadAppsPage = lazy(() =>
  import('./pages/DownloadAppsPage').then((m) => ({ default: m.DownloadAppsPage })),
);
const CitizenPortalLayout = lazy(() =>
  import('./pages/portal/CitizenPortalLayout').then((m) => ({ default: m.CitizenPortalLayout })),
);
const CitizenPortalOverviewPage = lazy(() =>
  import('./pages/portal/CitizenPortalLayout').then((m) => ({
    default: m.CitizenPortalOverviewPage,
  })),
);
const AppointmentsPage = lazy(() =>
  import('./pages/portal/AppointmentsPage').then((m) => ({ default: m.AppointmentsPage })),
);
const BloodDonationPage = lazy(() =>
  import('./pages/portal/BloodDonationPage').then((m) => ({ default: m.BloodDonationPage })),
);
const PharmacyAiPage = lazy(() =>
  import('./pages/portal/PharmacyAiPage').then((m) => ({ default: m.PharmacyAiPage })),
);
const WardsPage = lazy(() =>
  import('./pages/portal/WardsPage').then((m) => ({ default: m.WardsPage })),
);
const DispatcherCrmPage = lazy(() =>
  import('./pages/crm/DispatcherCrmPage').then((m) => ({ default: m.DispatcherCrmPage })),
);
const DoctorCrmPage = lazy(() =>
  import('./pages/crm/DoctorCrmPage').then((m) => ({ default: m.DoctorCrmPage })),
);
const SecretAdminPage = lazy(() =>
  import('./pages/crm/SecretAdminPage').then((m) => ({ default: m.SecretAdminPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      className="flex min-h-[60dvh] items-center justify-center px-4 text-sm font-semibold text-ink-secondary"
    >
      Sahypa ýüklenýär...
    </div>
  );
}

/** Unified right-edge hover-expandable Liquid Glass quick controls dock. */
function CornerQuickDock() {
  return <RightEdgeQuickDock />;
}

function AppShell() {
  const { theme, cursorEnabled } = useUiPreferences();

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-300 ${
          theme === 'light' ? 'opacity-45' : 'opacity-75'
        }`}
      >
        <GhostFibers
          glowColor="#3b82f6"
          lineColor="#f40025"
          secondaryColor="#f43f5e"
          lightMode={theme === 'light'}
          layers={3}
          twist={1.2}
          threads={154}
          fiberStyle="dots"
          depthOfField={0.85}
          hoverEffect="focus"
          intro={true}
          mouseInteraction={true}
          waves={2.5}
          volume={0.4}
          spread={1.55}
          rotation={17}
          perspective={0.42}
          thickness={0.7}
          foldGlow={0.45}
          speed={0.1}
          focusDepth={0.25}
          sparkle={0.2}
          glow={1.3}
          grain={0.03}
        />
      </div>

      {cursorEnabled ? (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50">
          <GlowCursor
            color="#5f8bff"
            secondaryColor="#ff2a4b"
            intensity={1.3}
            trailWidth={3}
            linger={1.4}
            glow={1.2}
            clickBurst
            quality="medium"
            theme={theme}
            enabled={cursorEnabled}
          />
        </div>
      ) : null}

      <div className="relative z-10 min-h-dvh">
        <BrowserRouter>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Multi-Page Public Routes inside shared PublicLayout */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/ulgam" element={<SystemPage />} />
                <Route path="/welayatlar" element={<RegionsPage />} />
                <Route path="/mobil-sagat" element={<DevicesPage />} />
                <Route path="/statistika" element={<StatisticsPage />} />
                <Route path="/treningler" element={<TrainingsPage />} />
                <Route
                  path="/dermanhana"
                  element={
                    <div className="mx-auto max-w-6xl px-4 pt-28 pb-16 sm:px-6">
                      <PharmacyAiPage />
                    </div>
                  }
                />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              <Route path="/download" element={<DownloadAppsPage />} />
              <Route path="/yukle" element={<Navigate to="/download" replace />} />

              {/* Citizen & Staff Auth Routes */}
              <Route path="/auth/login" element={<CitizenLoginPage />} />
              <Route path="/auth/register" element={<CitizenRegisterPage />} />
              <Route path="/giris" element={<Navigate to="/auth/login" replace />} />
              <Route path="/hasaba-dur" element={<Navigate to="/auth/register" replace />} />
              <Route path="/crm/login" element={<StaffCrmLoginPage />} />

              {/* Protected Citizen Portal (`/portal/*`) */}
              <Route
                path="/portal"
                element={
                  <RequireRole allowedRoles={[UserRole.CITIZEN]}>
                    <CitizenPortalLayout />
                  </RequireRole>
                }
              >
                <Route index element={<CitizenPortalOverviewPage />} />
                <Route path="pharmacy-ai" element={<PharmacyAiPage />} />
                <Route path="blood-donation" element={<BloodDonationPage />} />
                <Route path="appointments" element={<AppointmentsPage />} />
                <Route path="wards" element={<WardsPage />} />
              </Route>

              {/* CRM 1: Dispatcher Panel (`/crm/dispatcher`) */}
              <Route
                path="/crm/dispatcher/*"
                element={
                  <RequireRole allowedRoles={[UserRole.DISPATCHER, UserRole.ADMIN]}>
                    <DispatcherCrmPage />
                  </RequireRole>
                }
              />
              <Route path="/dispetcer/*" element={<Navigate to="/crm/dispatcher" replace />} />

              {/* CRM 2: Doctor Clinical Panel (`/crm/doctor`) */}
              <Route
                path="/crm/doctor/*"
                element={
                  <RequireRole allowedRoles={[UserRole.DOCTOR]}>
                    <DoctorCrmPage />
                  </RequireRole>
                }
              />
              <Route path="/lukman/*" element={<Navigate to="/crm/doctor" replace />} />

              {/* CRM 3: Pharmacist Panel (`/crm/pharmacy`) */}
              <Route
                path="/crm/pharmacy/*"
                element={
                  <RequireRole allowedRoles={[UserRole.PHARMACIST, UserRole.ADMIN]}>
                    <PharmacistCrmPage />
                  </RequireRole>
                }
              />
              <Route path="/apteka/*" element={<Navigate to="/crm/pharmacy" replace />} />

              {/* CRM 4: Stealth Unlinked Secret Admin Panel (`/alada-core-admin`) */}
              <Route
                path={`${ADMIN_PANEL_ROUTE}/*`}
                element={
                  <RequireSecretAdmin>
                    <SecretAdminPage />
                  </RequireSecretAdmin>
                }
              />
            </Routes>
          </Suspense>
          <CornerQuickDock />
          <FloatingAiAssistant />
        </BrowserRouter>
      </div>
    </>
  );
}

export default function App() {
  return (
    <UiPreferencesProvider>
      <AccessibilityProvider>
        <AuthProvider>
          <SocketProvider>
            <AppShell />
          </SocketProvider>
        </AuthProvider>
      </AccessibilityProvider>
    </UiPreferencesProvider>
  );
}
