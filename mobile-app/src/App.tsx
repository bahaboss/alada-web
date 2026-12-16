import { BRAND, SOS_COUNTDOWN_SECONDS } from '@alada/shared';

/**
 * Stage 1 PWA placeholder. SOS, telemetry sync, wards, appointments and
 * the AI First-Aid guide are implemented in later stages.
 */
export default function App() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl font-bold">{BRAND.name} Mobile</h1>
      <p className="text-base">{BRAND.tagline}</p>
      <p className="text-sm opacity-70">
        SOS yzyna sanaşy: {SOS_COUNTDOWN_SECONDS} sekunt — taýýarlyk tapgyry
      </p>
    </main>
  );
}
