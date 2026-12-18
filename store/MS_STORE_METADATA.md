# PetNest — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **PetNest**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | PetNest — Local-first pet care log with due reminders and AI care tips |
| Publisher | LxStudio |
| Category | Productivity |
| Age rating | G — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($16.99 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/petnest-lx/ |
| Web manifest URL | https://lm203688.github.io/petnest-lx/manifest.webmanifest |
| Package name | com.lxstudio.petnest |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/petnest-lx/ |

## Short description (limit 100 chars)

> Local-first pet care log with due reminders and AI care tips

## Long description

Log feeding, vaccination, weight and care notes for your pets in one local place, see what is due soon, and bring your own Gemini key for AI care tips built from your own records. All data stays on your device. No servers, no accounts, no telemetry.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini (bring your own key)); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up: Keep one pet profile, log unlimited care records and due reminders, plus up to ~20 AI care tips per month

**Pro (one-time, via Paddle)**: Everything in Free, unlimited pets, unlimited AI care tips and CSV export of your whole care log ($16.99 one-time).

**FAQ**

- **Where is my pet data stored?** On your device in IndexedDB. Nothing is uploaded, and the app works offline.
- **How do the AI care tips work?** They use a bring-your-own-key model. Your recent care records are sent straight from your browser to the provider you configure (Gemini); we are not in the middle and we do not store the request.
- **Is this veterinary advice?** No. PetNest is a pet care logging and reminder tool. It is not a veterinary service and does not diagnose, treat, or prescribe for animals. AI care tips are generated from your own records and are informational only. If your pet is sick, injured, or has a health concern, contact your veterinarian.
- **Is there a free version?** Yes - one pet profile, unlimited care records and due reminders are free, plus up to ~20 AI care tips per month. Pro unlocks unlimited pets, unlimited AI and CSV export.
- **How much is Pro?** $16.99 one-time, no subscription.

## Keywords

pet care, pet log, pet records, vaccination reminder, feeding log, weight tracker, pet owner, care notes

## Screenshots (1920×1080, English captions — captured with the store screenshot pipeline)

| File | Caption |
|---|---|
| `screenshots/PetNest_1_home.png` | Pet profiles: add a pet, log care records and export your care log |
| `screenshots/PetNest_2_pets.png` | Pet profiles with species, breed, birth date and care notes |
| `screenshots/PetNest_3_due.png` | Due-soon reminders from the next-due dates you set |
| `screenshots/PetNest_4_pro.png` | Pro: one-time unlock of unlimited pets, AI care tips and CSV export |
| `screenshots/PetNest_5_settings.png` | Settings: bring-your-own-key provider, API key held for the session only |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo icons/ directory, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/petnest-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/petnest-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/petnest-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
