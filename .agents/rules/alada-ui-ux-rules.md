# UI/UX Design, Custom Skills & Figma/Canva Connector Rules ("ALADA")

## 1. Mandatory Skill & Connector Workflow
- BEFORE generating any UI component, page layout, or CSS, ALWAYS invoke your custom UI/UX design skills to plan visual hierarchy, spacing rhythm, micro-interactions, and responsive grids.
- Actively query the connected **Figma** connector to pull design tokens, layout frames, custom SVG logos, and bespoke vector icons if available in the workspace.
- Actively query the connected **Canva** connector to pull or generate high-resolution brand visuals, Alada Mobile/Watch promotional mockups, medical hero illustrations, and banner graphics for the Landing Page.
- If a specific icon or visual asset does not yet exist in Figma/Canva, design a bespoke, handcrafted multi-layer SVG component matching the exact visual system rather than falling back to generic libraries.

## 2. STRICT "NO DEFAULT ICONS" POLICY
- NEVER use raw emojis (`🚑`, `❤️`, `📍`, etc.) as UI icons.
- NEVER use default, flat, unstyled stock icon packs (no plain Lucide, Heroicons, Material Icons, or FontAwesome defaults).
- Build a centralized custom icon system at `/web-platform/src/components/icons/AladaIcons.tsx`:
  - Every icon must be a bespoke **duotone / layered glassmorphic SVG** with consistent geometry (`24x24` viewBox, `1.75px` rounded stroke, soft translucent secondary fill layer using Alada brand gradients, and subtle hover/active SVG micro-animations).
  - Include custom medical & emergency icons: Alada Heart-Shield Logo, Animated SOS Pulse, ECG Telemetry Wave, Blood Drop Donor, Smart Watch Sync, Ambulance GPS Beacon, 24/7 AI Pharmacy Cross, Ward/Elderly Care, Accessibility Vision Eye, Secret Admin Vault Shield.

## 3. 2026 Modern Healthcare Aesthetic
- Style: Clean, calm, ultra-modern medical minimalism (Apple Health + Linear Bento precision), generous whitespace, soft elevated surfaces, subtle translucent borders (`1px solid rgba(15, 23, 42, 0.08)`), and layered soft shadows.
- Color Tokens:
  - Canvas Light: `#F6F8FB` | Pure Card: `#FFFFFF` | Deep Command Dark (Optional Map/Admin surfaces): `#0B1120`
  - Alada Emergency Coral-Red: `#E11D48` (gradient `#F43F5E` -> `#BE123C`)
  - Alada Trust Medical Blue: `#0284C7` (gradient `#38BDF8` -> `#0369A1`)
  - Alada Vital Emerald: `#059669` | Alert Amber: `#D97706`
- Typography: `Plus Jakarta Sans` (headings/numbers) + `Inter` (body/tables) with full Turkmen Latin character rendering (`ä, ö, ü, ý, ň, ž, ş, ç`) and `tabular-nums` for live vitals, clocks, and counters.

## 4. Accessibility & Motion Discipline
- Auto-Accessibility Engine: Bind UI root theme to the logged-in user's `visionLevel` (`LOW` / `BLIND`) and `hasDisability`. Automatically switch to high-contrast surfaces, `1.25x–1.4x` scaled typography, focus rings, and clear icon+text labels when needed.
- Use **GSAP (`gsap` + `ScrollTrigger`)** for smooth 60fps Landing Page video/scroll storytelling and digital number counters, respecting `prefers-reduced-motion`.
