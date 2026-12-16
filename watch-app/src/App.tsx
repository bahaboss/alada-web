import { BRAND, DEFAULT_BP_THRESHOLD } from '@alada/shared';

/**
 * Stage 1 placeholder: circular smartwatch viewport (round watch face).
 * SOS button, BP/HR telemetry and countdown are implemented in later stages.
 */
export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-900">
      <div className="size-[360px] rounded-full overflow-hidden bg-black text-white flex flex-col items-center justify-center gap-2 text-center p-10">
        <h1 className="text-2xl font-bold">{BRAND.name}</h1>
        <p className="text-sm">Akylly sagat</p>
        <p className="text-xs opacity-70">
          Gan basyşy çägi: {DEFAULT_BP_THRESHOLD.systolic}/{DEFAULT_BP_THRESHOLD.diastolic}
        </p>
      </div>
    </main>
  );
}
