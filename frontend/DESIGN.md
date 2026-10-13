# Relay design system: "Panel Kerja"

This is the only reference for restyling Relay's frontend. Read it fully before touching a page.
If something you need isn't here, don't invent a colour, size, shadow or component. Use the
closest documented pattern and note the gap in your report.

- **Tokens:** `src/app/globals.css` (CSS variables, light + dark) and `tailwind.config.js` (class names)
- **Components:** `src/components/ui/*`, imported only from `@/components/ui`
- **Logo:** `src/components/Logo.tsx`
- **Icons:** `src/app/icon.svg`, `src/app/apple-icon.png`, `src/app/favicon.ico` (file conventions; nothing to import)
- **Copy and i18n:** every string goes through `t()`. See the i18n guide your task links to, and §8 below.

---

## 1. Principles

Relay works like an electrical relay: a small part that quietly does its job and can be trusted.
The UI should feel like a work tool, not a brochure.

1. **One action colour.** Blue (`primary`) is only for things you can click or that are active/selected. Never decoration.
2. **Flat.** 1px borders, no glow, no blur, no gradients, no press-shrink, no coloured shadows. Cards have borders, not shadows.
3. **Honest status.** Ticks, "Terhubung", "AI · agen" vs "Tim" labels and success messages show only what the backend actually reports.
4. **Plain everyday Bahasa Indonesia** (default) and English. No technical terms, no raw enums, no emoji.
5. **One component per need**, used on every page. Same button, same field, same card, same modal everywhere.

The theme config enforces most of this. Tailwind's default palette, shadows, blur, gradients, `scale-*`,
`uppercase`/`capitalize` and `tracking-*` are **switched off**, so those classes compile to nothing.
If a class you wrote "does nothing", it is probably banned (§9).

---

## 2. Colour tokens

Use semantic tokens only. Each one has a light and a dark value, and dark mode re-values the tokens
(it does not invert them). **Never write `dark:` variants.** The tokens already adapt.

| Token | Classes | Light | Dark | Use for | Never for |
|---|---|---|---|---|---|
| primary | `bg-primary` `border-primary` `text-primary` (mark only) | #2445B8 | #3A5BD9 | Primary button, checked checkbox, switch on, selected edge (segment, pressed toggle, row/nav bar), logo mark | Decoration, headings, large tinted areas, meter/chart fills (use `bg-brand`) |
| primary-hover | `hover:bg-primary-hover` | #1D3794 | #4467E0 | Hover of primary fills (Button does it) | |
| primary-subtle | `bg-primary-subtle` | #EEF2FD | #1E2A55 | Selected/active item background, outgoing chat bubble, info notice, primary badge | Icon tiles, page backgrounds |
| on-primary | `text-on-primary` | #FFFFFF | #FFFFFF | Text/icons on `bg-primary` or `bg-danger-solid` | |
| brand | `text-brand` `decoration-brand` `bg-brand` (fills) | #2445B8 | #8AA5EE | Links, selected item text, AI sender label; `bg-brand` for meter and chart fills on a sunken track | Body text, helper text, buttons |
| focus | `outline-focus` (via `focus-ring`) | #2F55D4 | #6E8BEA | Focus outline only | |
| surface | `bg-surface` | #FFFFFF | #1A1917 | Cards, panels, inputs, sidebar, modals | |
| surface-muted | `bg-surface-muted` | #F7F6F3 | #121110 | Page background, chat thread background, hover of rows | |
| surface-sunken | `bg-surface-sunken` | #EFEDE8 | #24221F | Wells, neutral badge, skeleton, progress/chart track, ghost-button hover, code in messages | |
| border | `border` (no colour class needed), `divide-y`, `border-surface-border` | #E3E0D9 | #34312C | Card edges, dividers, panel borders | Form-control edges |
| border-strong | `border-strong` | #8F8A80 | #7D786F | Edges of inputs, selects, checkboxes (3:1 against the surface) | Cards, dividers |
| ink | `text-ink` | #1C1B18 | #F2F0EB | Primary text, titles, values | |
| ink-muted | `text-ink-muted` | #4A4741 | #C9C5BC | Secondary text, body of empty states, neutral badge | |
| ink-soft | `text-ink-soft` | #6B675F | #A39E94 | Hints, descriptions, timestamps, meta. **The lightest colour allowed for text.** | |
| ink-faint | `text-ink-faint` `placeholder:` | #8F8A80 | #7D786F | Placeholders, decorative icons, disabled labels | Any information text (3.4:1 only) |
| success | `text-success` `bg-success` (dot) | #15803D | #4ADE80 | Connected, active, paid, done | Buttons, "go live" |
| success-subtle | `bg-success-subtle` | #EEF7F0 | #15281C | Success badge/notice background | |
| warning | `text-warning` `bg-warning` (dot) | #B45309 | #FBBF24 | Needs attention, near a limit, handled by the team | Reassurance copy |
| warning-subtle | `bg-warning-subtle` | #FDF5E8 | #2E2412 | Warning badge/notice background | |
| danger | `text-danger` `bg-danger` (dot) | #B91C1C | #F87171 | Error text, failed, disconnected | Test mode, required markers |
| danger-subtle | `bg-danger-subtle` | #FBEDEC | #3A1D1C | Danger badge/notice background | |
| danger-solid | `bg-danger-solid` `hover:bg-danger-solid-hover` | #B91C1C / #991B1B | #C53030 / #D13C3C | The danger Button (the moment of no return) | Anything else |
| on-danger | `text-on-danger` | #FFFFFF | #FFFFFF | Label on `danger-solid` | |
| wa / ig | `bg-wa` `bg-ig` | #25D366 / #E1306C | same | The 8px channel-type dot only | Buttons, borders, tints |
| white / black | `bg-white` `bg-black` | | | `bg-white` behind a QR code (mark the line `design-exception`). `bg-black` letterboxes video. | Labels (use `text-on-primary`), scrims (Modal has one) |

Notes:

- **Status colours always come from tokens:** `text-danger`, `bg-danger-subtle`, never `bg-red-50` (it no longer exists).
- **Alpha modifiers (`/10`, `/50`) are not used in pages.** Tinted squares, glass headers and translucent scrims were the old look. Use the `-subtle` tokens.
- **Legacy `brand-50…brand-900`** is kept only so unmigrated code stays readable until its page is migrated. Fills, borders and rings (`bg-brand-600 text-white`, `border-brand-500`, `ring-brand-500`) use a raw cobalt ramp that is the same in both modes. Legacy *text* (`text-brand-500…900`) and *tints* (`bg-brand-50…200`) are split off in `tailwind.config.js` and re-valued in dark mode (text becomes the dark `brand` #8AA5EE, tints become dark blue wells), so the sidebar-style `bg-brand-50 text-brand-700` doesn't turn into a white patch with 1.7:1 text. Don't write any of it. Use `text-brand`, `bg-primary`, `bg-primary-subtle` (map in §7).
- **Legacy solid fills** `bg-red-500/600/700`, `bg-emerald-500/600/700`, `bg-amber-500`, `bg-orange-500` are temporary background-only aliases onto tokens (`danger`, `danger-solid`, `success`, `primary`, `warning`). They exist only because the old pages put `text-white` on them, and without them those buttons rendered white on white. They are removed when the last use is migrated (§10). Every other Tailwind palette class still compiles to nothing.
- **Legacy `surface-border`** (`border-surface-border`, `bg-surface-border`) is the same value as `border`. Plain `border` / `border-b` / `divide-y` already use it.

### 2.1 Contrast (WCAG 2.x, computed)

Every text pair needs ≥ 4.5:1. Large text, icons and UI boundaries need ≥ 3:1. Computed by
`contrast.py` from the exact values in `globals.css` (the script checks the CSS matches). **All pairs pass.**

The direction's own values passed as given and were not changed. The tokens the direction didn't
specify were chosen to pass: `success-subtle`, `warning-subtle` and `danger-subtle` in both modes,
`border-strong`, `danger-solid` and its hover. The first light `success-subtle` I tried
(#EAF5EC, 4.48:1) failed and was lightened to #EEF7F0 (4.59:1). `warning-subtle` was lightened from
#FCF2E3 to #FDF5E8 (4.53 → 4.64:1).

| Pair (foreground on background) | Use | Min | Light | Dark |
|---|---|---|---|---|
| `ink` on `surface` | Body text | 4.5:1 | 17.22:1 | 15.43:1 |
| `ink` on `surface-muted` | Body text on page background | 4.5:1 | 15.94:1 | 16.56:1 |
| `ink` on `surface-sunken` | Body text on sunken wells, neutral badge | 4.5:1 | 14.72:1 | 13.93:1 |
| `ink-muted` on `surface` | Secondary text | 4.5:1 | 9.26:1 | 10.20:1 |
| `ink-muted` on `surface-muted` | Secondary text on page background | 4.5:1 | 8.56:1 | 10.95:1 |
| `ink-muted` on `surface-sunken` | Neutral badge text | 4.5:1 | 7.91:1 | 9.21:1 |
| `ink-soft` on `surface` | Hints, descriptions, timestamps | 4.5:1 | 5.63:1 | 6.59:1 |
| `ink-soft` on `surface-muted` | Hints on page background | 4.5:1 | 5.21:1 | 7.07:1 |
| `ink-soft` on `surface-sunken` | Hints on sunken wells | 4.5:1 | 4.81:1 | 5.95:1 |
| `ink-faint` on `surface` | Placeholder text, decorative icons ONLY | 3:1 | 3.43:1 | 4.01:1 |
| `ink-faint` on `surface-muted` | Placeholder / icons on page background | 3:1 | 3.18:1 | 4.30:1 |
| `brand` on `surface` | Link / brand text | 4.5:1 | 8.02:1 | 7.28:1 |
| `brand` on `surface-muted` | Link on page background | 4.5:1 | 7.42:1 | 7.81:1 |
| `brand` on `surface-sunken` | Link on sunken wells | 4.5:1 | 6.85:1 | 6.57:1 |
| `brand` on `primary-subtle` | Selected item text, primary badge, info notice icon | 4.5:1 | 7.16:1 | 5.73:1 |
| `on-primary` on `primary` | Primary button label | 4.5:1 | 8.02:1 | 5.71:1 |
| `on-primary` on `primary-hover` | Primary button label (hover) | 4.5:1 | 10.36:1 | 4.93:1 |
| `ink` on `primary-subtle` | Outgoing chat bubble, selected row | 4.5:1 | 15.38:1 | 12.15:1 |
| `ink-muted` on `primary-subtle` | Bubble sender label / meta | 4.5:1 | 8.27:1 | 8.04:1 |
| `ink-soft` on `primary-subtle` | Bubble timestamp | 4.5:1 | 5.03:1 | 5.19:1 |
| `success` on `surface` | Success text | 4.5:1 | 5.02:1 | 10.08:1 |
| `success` on `surface-muted` | Success text on page background | 4.5:1 | 4.64:1 | 10.82:1 |
| `success` on `success-subtle` | Success badge / notice | 4.5:1 | 4.59:1 | 8.91:1 |
| `warning` on `surface` | Warning text | 4.5:1 | 5.02:1 | 10.52:1 |
| `warning` on `surface-muted` | Warning text on page background | 4.5:1 | 4.65:1 | 11.30:1 |
| `warning` on `warning-subtle` | Warning badge / notice | 4.5:1 | 4.64:1 | 9.13:1 |
| `danger` on `surface` | Error text | 4.5:1 | 6.47:1 | 6.35:1 |
| `danger` on `surface-muted` | Error text on page background | 4.5:1 | 5.99:1 | 6.82:1 |
| `danger` on `danger-subtle` | Danger badge / notice | 4.5:1 | 5.68:1 | 5.53:1 |
| `ink` on `success-subtle` | Notice body text (success) | 4.5:1 | 15.74:1 | 13.64:1 |
| `ink` on `warning-subtle` | Notice body text (warning) | 4.5:1 | 15.91:1 | 13.39:1 |
| `ink` on `danger-subtle` | Notice body text (danger) | 4.5:1 | 15.11:1 | 13.44:1 |
| `on-danger` on `danger-solid` | Danger button label | 4.5:1 | 6.47:1 | 5.47:1 |
| `on-danger` on `danger-solid-hover` | Danger button label (hover) | 4.5:1 | 8.31:1 | 4.75:1 |
| `focus` on `surface` | Focus ring | 3:1 | 6.23:1 | 5.47:1 |
| `focus` on `surface-muted` | Focus ring on page background | 3:1 | 5.76:1 | 5.88:1 |
| `focus` on `surface-sunken` | Focus ring on sunken wells | 3:1 | 5.32:1 | 4.94:1 |
| `primary` on `surface` | Logo mark, checked checkbox, switch on, selected edge (segment, pressed, row bar) | 3:1 | 8.02:1 | 3.08:1 |
| `primary` on `surface-muted` | Same, on page background | 3:1 | 7.42:1 | 3.30:1 |
| `brand` on `surface-sunken` | ProgressBar / chart fill (primary tone) on its track | 3:1 | 6.85:1 | 6.57:1 |
| `success` on `surface-sunken` | ProgressBar / chart fill (success) on its track | 3:1 | 4.29:1 | 9.10:1 |
| `warning` on `surface-sunken` | ProgressBar / chart fill (warning) on its track | 3:1 | 4.29:1 | 9.50:1 |
| `danger` on `surface-sunken` | ProgressBar / chart fill (danger) on its track | 3:1 | 5.53:1 | 5.74:1 |
| `primary` on `surface-sunken` | NOT USED for fills: dark mode is under 3:1 (why meters use brand) | - | 6.85:1 | 2.78:1 |
| `border-strong` on `surface` | Input / select / checkbox border | 3:1 | 3.43:1 | 4.01:1 |
| `border-strong` on `surface-muted` | Control border on page background | 3:1 | 3.18:1 | 4.30:1 |
| `on-primary` on `border-strong` | Switch knob on the off track | 3:1 | 3.43:1 | 4.39:1 |
| `on-primary` on `primary` | Switch knob on the on track, check mark | 3:1 | 8.02:1 | 5.71:1 |
| `on-primary` on `ink-faint` | Check mark on a disabled checked checkbox | 3:1 | 3.43:1 | 4.39:1 |
| `ink-faint` on `surface` | Disabled checked checkbox fill | 3:1 | 3.43:1 | 4.01:1 |
| `brand` on `primary-subtle` | Disabled switch, on: knob on its track | 3:1 | 7.16:1 | 5.73:1 |
| `ink-soft` on `surface-sunken` | Disabled switch, off: knob on its track | 3:1 | 4.81:1 | 5.95:1 |
| `danger` on `primary-subtle` | Edge of a failed outgoing chat bubble | 3:1 | 5.78:1 | 5.00:1 |
| `success` on `surface` | Status dot (success) | 3:1 | 5.02:1 | 10.08:1 |
| `warning` on `surface` | Status dot (warning) | 3:1 | 5.02:1 | 10.52:1 |
| `danger` on `surface` | Status dot (danger) | 3:1 | 6.47:1 | 6.35:1 |
| `ink-faint` on `surface` | Status dot (neutral) | 3:1 | 3.43:1 | 4.01:1 |
| `border` on `surface` | Card edge / divider (decorative, no minimum) | - | 1.32:1 | 1.36:1 |

What this means for you:

- `ink-faint` (3.4:1) fails body text. Never put information in it. The old `text-ink-faint` footer links and "no card required" lines must become `text-ink-soft`.
- Brand blue vs `ink` is about 2:1, so **links inside sentences are underlined** (`linkClasses`). Colour alone doesn't mark them.
- Dark-mode `primary` is 3.08:1 against the surface: fine for the mark, filled controls and 1px selected edges, too weak for text. Text that should look blue is `text-brand`.
- Dark-mode `primary` is only 2.78:1 against `surface-sunken`, so **meter and chart fills use `bg-brand`** (6.85 / 6.57:1 on the track), not `bg-primary`. ProgressBar does this for you.
- Rows marked `-` are not requirements (decorative edges, or a pair listed only to show why it isn't used).

---

## 3. Typography

**Plus Jakarta Sans** (Tokotype, Jakarta) is the only typeface, loaded once in the root layout via
`next/font/google` (variable font, Latin subset, `display: swap`) and applied app-wide through
`font-sans`. Don't import any other font. Remove Fraunces/Hanken Grotesk from the homepage.

| Class | Size / line | Role | Weight |
|---|---|---|---|
| `text-xs` | 12 / 16 | Meta: timestamps, badge text, table headers, counters. **The minimum size.** | 400 or 500 |
| `text-sm` | 14 / 20 | **UI default:** buttons, labels, inputs, list rows, card descriptions, chat bubbles | 400 / 500 / 600 |
| `text-base` | 16 / 24 | Paragraphs, legal text, empty-state sentence, panel titles | 400 (600 for panel titles) |
| `text-lg` | 18 / 26 | Card titles, modal titles | 600 |
| `text-xl` | 22 / 30 | **Page title** (one `<h1>` per page, via PageHeader) | 600 |
| `text-2xl` | 28 / 36 | Section titles on public pages | 600 |
| `text-3xl sm:text-4xl` | 32/40 → 40/48 | Homepage hero only | 600 |

- **Weights:** `font-normal` (400), `font-medium` (500), `font-semibold` (600). `font-bold` is clamped to 600 for legacy code. Write `font-semibold`.
- **Letter-spacing** is built into `text-xl` and up. **No `tracking-*` classes** (they compile to nothing).
- **No `uppercase`/`capitalize`** (switched off). Write sentence case in the dictionary.
- **Numbers** in tables, meters, prices and counters get `tabular-nums`. Format them with `formatNumber` / `formatCurrency` / `formatDate`, never by hand.
- **No arbitrary sizes** (`text-[10px]`, `text-[15px]`, `text-[2.7rem]`, `leading-[1.02]`). Use the scale.
- **Hierarchy comes from size and weight, never from colour.** Headings are `text-ink`, not blue.

---

## 4. Shape, elevation, spacing, motion, focus

### Radius

| Class | Value | Use |
|---|---|---|
| `rounded-badge` | 4px | Badges, checkboxes, inline code, progress bars, segmented-control items |
| `rounded-control` | 6px | Buttons, inputs, selects, nav and menu items |
| `rounded-card` | 10px | Cards, modals, notices, chat bubbles, popovers/dropdowns, toasts |
| `rounded-full` | | Avatars, status dots, the switch. **Nothing else.** No pill buttons, pill badges or pill tabs. |

The old names (`rounded`, `-sm`, `-md`, `-lg`, `-xl`, `-2xl`, `-3xl`) are clamped onto this scale so
unmigrated markup can't render 16–24px corners, but **don't write them**. Use the named tokens.

### Elevation

- **Cards: `border`, no shadow.** `shadow-soft`, `shadow-card`, `shadow-sm` and `shadow-lg` no longer exist.
- **One shadow:** `shadow-overlay` (`0 8px 24px rgb(28 27 24/.12)`, darker in dark mode), only for things that float: Modal (built in), dropdown menus, popovers, toasts.
- **Scrim:** flat black at 50%, no blur, built into `<Modal>`.
- **z-index:** sidebar `z-20`, popovers/dropdowns `z-40`, Modal `z-50` (each dialog opened on top of another gets the next layer, so `confirmDialog()` works from inside a Modal), toasts `z-[100]` (above every dialog).

### Spacing rhythm (4px grid: 4 · 8 · 12 · 16 · 24 · 32 · 48)

| Where | Classes |
|---|---|
| Page padding | `px-4 py-6 sm:px-6` (16px on phones, 24px from `sm`) |
| Page content width | forms/settings `max-w-3xl mx-auto`; lists/dashboards `max-w-6xl mx-auto`; inbox is full-bleed panes |
| Between page sections / cards | `space-y-6` (24px); card grids `gap-4` |
| Card padding | `CardHeader`/`CardBody` = 20px (`p-5`); footer `px-5 py-4` |
| Fields inside a card | `space-y-4`; two-column fields `grid gap-4 sm:grid-cols-2` |
| Pane bars (sidebar brand row, inbox list header, chat header, contact panel) | `PanelHeader`: `h-14` (56px) `px-4`, bottom border |
| List rows | `ListRow`: min 56px, `px-4 py-3`, `gap-3` |
| Table rows | 48–56px (`h-12`–`h-14`), header `text-xs font-medium text-ink-soft`, sentence case |
| Button groups | `gap-2`; primary action last (rightmost) |
| Icon + text | `gap-1.5` (small text) or `gap-2` (buttons) |
| Chat thread | `px-4 py-4 sm:px-6`; `space-y-1` within one sender's run, `mt-4` between runs |

Don't use `p-7`, `p-8`, `p-10` or `space-y-8` inside cards and lists. Those were the old airy, template-like spacing.

### Motion

Only colour and opacity change, in 150ms (`transition` / `transition-colors` default to it).
`transition-all`, `animate-bounce`, `animate-ping`, `scale-*` and `tailwindcss-animate` classes
(`animate-in`, `fade-in`, `zoom-in-95`, `slide-in-from-*`) **don't exist**. `animate-spin` is for
Spinner only. `animate-pulse` is for Skeleton and ChatTyping only, never on a status dot.
`prefers-reduced-motion` removes transitions and pulses globally.

### Focus

Every interactive element shows a 2px `focus` outline with a 2px offset on keyboard focus. The base
CSS gives this to everything, and the primitives restate it. For custom clickable elements (a hand-built row,
a `<Link>` card) add the class **`focus-ring`**, or **`focus-ring-inset`** inside a scroll container
where an outer outline would be clipped (or the `focusRing` / `focusRingInset` strings in a `cn()`).

**Don't write `outline-none`, `focus:outline-none` or `focus:ring-*` at all** (banned, §9). When you replace a
hand-built focus style, delete the whole group (`focus:outline-none focus:ring-2 focus:ring-brand-500
focus:border-brand-500`): primitives already have focus, custom elements get `focus-ring`. `focus-ring` is
written to win over a leftover `focus:outline-none`, but the check still flags the leftover.

**Touch targets:** every control is at least 44px tall below `sm` (640px): Button and IconButton (both sizes),
inputs, selects, tabs, segmented options, nav items, the Modal close button. Switches and bare checkboxes
keep their look and get a larger invisible hit area. Hand-built controls follow the same rule (`h-11 sm:h-9`).

### Icons

lucide-react only. 16px (`size-4`) everywhere: buttons, inputs, rows, badges (12px). 20px only in the
sidebar nav. Colour `text-ink-soft` (or inherit). **No icon inside a tinted square or circle.** **No
`Sparkles` as an "AI" signifier:** the AI is identified by the "AI · {agent}" label (ChatBubble adds a
small `Bot`). Brand marks of other products (Gmail etc.) stay in `BrandLogo`.

---

## 5. Components (`@/components/ui`)

```tsx
import { Button, Card, CardHeader, CardBody, Field, Input } from '@/components/ui';
import { Logo } from '@/components/Logo';
```

General rules for every primitive:

- **`className` is for layout only** (margin, width, `flex-1`, grid placement). `cn` is plain `clsx` without tailwind-merge, so a colour, padding, height, radius or font class you pass does **not** reliably override the primitive's. If you need a variant that doesn't exist, report it. Don't hack it.
- **All text props take translated strings** (`t('…')`). Primitives contain no copy except "AI" and the shared `common.actions.close`.
- **React 19:** `ref` is a normal prop on every primitive. No `forwardRef` needed.
- **Every control has a name, enforced by the types.** IconButton and `FileButton iconOnly` require `aria-label`; Switch and Checkbox require `label`, `aria-label` or `aria-labelledby`; SegmentedControl requires `aria-label` or `aria-labelledby`.
- Server components (homepage, legal pages) can render every primitive. The interactive ones are client components inside, but you can't pass event handlers from a server component. For links styled as buttons or cards, use the class recipes `buttonClasses()`, `cardClasses()` and `linkClasses`.

### Button

`variant`: `primary` | `secondary` (default) | `ghost` | `danger`. `size`: `md` (default, 36px) | `sm` (32px, for dense rows and card headers). **Both are 44px tall on phones** (below `sm`).
`loading`, `leadingIcon`, `trailingIcon`, `fullWidth`. `type` defaults to `"button"`, so pass `type="submit"` in forms.

```tsx
<Button variant="primary" leadingIcon={<Plus />} onClick={openWizard}>{t('header.createAgent')}</Button>
<Button onClick={onCancel}>{tc('actions.cancel')}</Button>
<Button variant="primary" type="submit" loading={saving}>{saving ? t('form.saving') : tc('actions.save')}</Button>
<Button variant="ghost" size="sm" leadingIcon={<ArrowLeft />} onClick={back}>{tc('actions.back')}</Button>

// A link that looks like a button (works in server components):
<Link href="/register" className={buttonClasses({ variant: 'primary' })}>{t('hero.cta')}</Link>
```

- **One `primary` per screen.** Everything else is secondary or ghost.
- Label = verb + object, sentence case ("Hubungkan WhatsApp", "Simpan perubahan", "Hapus agen"). One destination keeps one label across the app.
- `loading` keeps the button focusable (`aria-disabled`, `aria-busy`), shows a spinner and blocks clicks. Change the label to the in-progress verb ("Menyimpan…").
- Disabled buttons should say why nearby (a hint), not only in `title`.
- `danger` only for the final, irreversible click (usually inside the confirm). The button that *opens* a destructive flow is `secondary`.
- **Don't** add icons to every button, use `danger` for "Disconnect" on a card, or use WhatsApp green.

### IconButton

Icon-only button. **`aria-label` is required** (translated) and is also the tooltip. `variant` defaults to `ghost`. `pressed` makes it a toggle (`aria-pressed`, active look: tint, brand icon and a 1px primary edge). `size="sm"` is 32px from `sm` up and 44px on phones.

```tsx
<IconButton aria-label={t('newChat.title')} icon={<Plus />} onClick={openNewChat} />
<IconButton aria-label={t('chat.contactInfo')} icon={<Info />} pressed={showPanel} onClick={() => setShowPanel(v => !v)} />
<IconButton aria-label={tc('actions.delete')} icon={<Trash2 />} size="sm" onClick={() => confirmDelete(doc)} />
```

Row actions are **always visible**, not hover-only (`opacity-0 group-hover:opacity-100` is banned).

### FileButton

A button that opens the file picker (accessible label + hidden input). The input resets after each pick.

```tsx
<FileButton accept=".pdf,.docx,.txt" multiple leadingIcon={<Upload />} onFiles={addFiles}>{t('documents.add')}</FileButton>
<FileButton iconOnly variant="ghost" aria-label={t('composer.attach')} leadingIcon={<Paperclip />} accept="image/*,video/*" onFiles={pickMedia} />
```

`accept` and the copy must list the same file types. `iconOnly` requires `aria-label` and `leadingIcon` (a nameless file button doesn't compile).

### Field, Input, Textarea, Select

`Field` draws label (14/500, above), the control, a hint and an error. It wires `id`, `aria-describedby`,
`aria-invalid`, `required` and `disabled` into the Input/Textarea/Select inside it automatically.

```tsx
<Field label={t('form.nameLabel')} hint={t('form.nameHint')} error={showErrors ? errors.name : undefined} required>
    <Input value={name} onChange={e => setName(e.target.value)} placeholder={t('form.namePlaceholder')} />
</Field>

<Field label={t('shared.passwordLabel')} labelAction={<button type="button" onClick={forgot} className={linkClasses}>{t('login.forgotPassword')}</button>}>
    <Input type="password" autoComplete="current-password" />
</Field>

<Field label={t('form.descriptionLabel')} labelSuffix={t('form.optional')}>
    <Textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} />
</Field>

<Field label={t('routing.label')}>
    <Select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="">{t('routing.humanOnly')}</option>
        <optgroup label={t('routing.singleAgent')}>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>
    </Select>
</Field>

// Toolbar search (no visible label, so aria-label):
<Input size="sm" leadingIcon={<Search />} placeholder={t('header.searchPlaceholder')} aria-label={tc('actions.search')} />

// Fixed text before the value that the user doesn't type:
<Field label={t('fallback.label')} hint={t('fallback.hint')}>   {/* hint: "Tanpa +, mis. 6281234567890" */}
    <Input prefixText="+" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} />
</Field>

// Long instructions: ExpandableTextarea (same look as Textarea, works inside Field, "full screen" button under it):
<Field label={t('form.instructionsLabel')} hint={t('form.instructionsHint')}>
    <ExpandableTextarea title={t('form.instructionsLabel')} rows={6} value={prompt} onChange={e => setPrompt(e.target.value)} />
</Field>
```

- Inputs are 40px (`size="md"`, forms) or 36px (`size="sm"`, toolbars next to a md Button). Both are 44px on phones, with 16px text so iOS doesn't zoom.
- **No asterisks, no colons.** `required` sets native validation and `aria-required`. If most fields are required, mark the optional ones with `labelSuffix`. If most are optional, mark the required ones.
- **Errors appear after blur or submit**, never on an untouched empty field. Error text says how to fix it ("Isi nomor dengan awalan 62"). For a group of checkboxes or a SegmentedControl, use `<Field label=… group>`, which renders a fieldset with a legend.
- Placeholders are examples ("mis. Toko Sinar Jaya", "6281234567890"), never the label or instructions.
- Disabled fields explain themselves in `hint` ("Dikelola oleh akun Google Anda").

### Checkbox

```tsx
<Checkbox checked={excluded.has(phone)} onChange={() => toggle(phone)} label={displayName} description={phone} />
<Checkbox checked={allChecked} indeterminate={someChecked} onChange={toggleAll} label={t('excluded.selectAll', { total })} />
```

Use a checkbox for choices that are saved with a Save button. The whole row (box, gap, label and description) is one `<label>`, so all of it is the click target.
A bare box needs `aria-label` or `aria-labelledby` (the types require a name); it gets a 24px hit area (44px on phones) without taking more space.
**Disabled keeps the state visible:** checked/indeterminate = `ink-faint` box with a white mark, unchecked = empty sunken box, label in `ink-soft`.

### Switch

```tsx
<Switch checked={channel.test_mode} onCheckedChange={v => setTestMode(channel, v)}
        label={t('replies.testMode')} description={t('replies.testModeHint')} />
```

For settings that apply immediately. "On" is primary blue. The meaning goes in the words. **Never red/green
for a mode** (test mode is not an error, live is not a "success"). Confirm risky changes (going live) with `confirmDialog`.

- The row is one `<label>`: clicking the text, the description or the gap toggles it. Without `label`, pass `aria-label` or `aria-labelledby` (required by the types).
- **Disabled still shows on/off** (a read-only "Mode uji" before a number is connected): on = brand knob on the right of a tinted track, off = grey knob on the left of a sunken track. Say why it's disabled in `description`.

### SegmentedControl

Pick one of 2–4 short options that change what the page shows. A name is required: `aria-label`, or `aria-labelledby` inside `<Field group>`.
The selected option has a tint, brand text **and a 1px primary edge** (not colour alone). 44px on phones.

```tsx
<SegmentedControl aria-label={t('period.label')} value={period} onValueChange={setPeriod}
    options={[{ value: '7', label: t('period.d7') }, { value: '30', label: t('period.d30') }, { value: '90', label: t('period.d90') }]} />
```

### Tabs

Switch between sibling views of one page (Settings). Underline style, arrow keys, roving focus. Mirror to `?tab=` in the page if links should open a tab.
`Tabs` is generic: `useState<'profile' | 'workspace' | 'security'>` and `onValueChange={setTab}` type-check as they are, no cast.
A `TabPanel` is not a Tab stop by default (its fields and buttons are). Pass `focusable` only to a panel that contains nothing focusable (plain text); it then gets the focus outline.

```tsx
<Tabs value={tab} onValueChange={setTab}>
    <TabList aria-label={t('tabs.label')}>
        <Tab value="profile" icon={<User />}>{t('tabs.profile')}</Tab>
        <Tab value="workspace">{t('tabs.workspace')}</Tab>
        <Tab value="security">{t('tabs.security')}</Tab>
    </TabList>
    <TabPanel value="profile"><ProfileTab /></TabPanel>
    …
</Tabs>
```

Tabs are for views. SegmentedControl is for filter values. Never build pill tabs with `bg-brand-500 text-white`.

### Card, CardHeader, CardBody, CardFooter, CardButton

```tsx
<Card>
    <CardHeader title={t('form.generalSettings')} description={t('form.generalHint')} actions={<Button size="sm" variant="ghost">{tc('actions.edit')}</Button>} />
    <CardBody className="space-y-4">…fields…</CardBody>
    <CardFooter>
        <Button onClick={reset}>{tc('actions.cancel')}</Button>
        <Button variant="primary" type="submit">{t('form.save')}</Button>
    </CardFooter>
</Card>

// A list inside a card: no body padding, rows have their own.
<Card className="overflow-hidden">
    <CardHeader title={t('documents.title')} actions={<FileButton …/>} />
    <ul className="mt-4 divide-y border-t">{docs.map(d => <li key={d.id}><ListRow … /></li>)}</ul>
</Card>

// A whole card as one choice/click target (template picker, method chooser):
<CardButton selected={method === 'chat'} onClick={() => setMethod('chat')}>
    <p className="text-sm font-semibold text-ink">{t('method.chatTitle')}</p>
    <p className="mt-1 text-sm text-ink-soft">{t('method.chatText')}</p>
</CardButton>

// A card that links somewhere:
<Link href="/agents" className={cn(cardClasses({ interactive: true }), 'p-5')}>…</Link>
```

- Cards never get a hover state unless the **whole card** is one click target (CardButton or a `<Link>` with `cardClasses({ interactive: true })`). Cards with buttons inside don't hover.
- A CardButton can't contain buttons or links.
- No `border-2`. Selected = `CardButton selected` (primary border + subtle tint).
- Don't nest cards in cards. Inside a card, use `divide-y`, a `Notice`, or `bg-surface-muted rounded-card p-4` for a well.

### Badge

`tone`: `neutral` (default) | `primary` | `success` | `warning` | `danger`. 20px tall, 12/500, radius 4. Optional `icon`.

```tsx
<Badge tone="success">{tc('status.active')}</Badge>
<Badge>{tc('status.draft')}</Badge>
<Badge tone="primary">{formatNumber(conv.unread_count)}</Badge>
```

Badge text is a human label from the dictionary, never an enum. Map backend states with this table:

| State (examples) | Tone | Label (id) |
|---|---|---|
| CONNECTED, active agent, paid, document ready | `success` | Terhubung, Aktif, Lunas, Siap |
| test mode, draft, inactive, resolved | `neutral` (test mode may use `primary`) | Mode uji, Draf, Nonaktif, Selesai |
| HUMAN_TAKEOVER, past_due, fallback number missing, near a limit | `warning` | Ditangani tim, Pembayaran tertunda, Nomor cadangan belum diisi |
| DISCONNECTED, FAILED, payment failed | `danger` | Terputus, Gagal, Pembayaran gagal |
| PROCESSING, syncing | `neutral` + `<Spinner />` | Sedang diproses…, Menyinkronkan… |

No "Most popular"/"Paling populer", "Recommended" or "RAG Engine Active" badges.

### StatusDot

8px static dot plus its label. The dot alone means nothing to screen readers, so pass `label`.

```tsx
<StatusDot tone={live.connected ? 'success' : 'danger'} label={live.connected ? tc('status.connected') : tc('status.disconnected')} />
```

Show "Terhubung" only from the **live** status check, not from a DB row. No pulse.

### Notice

Inline message: `tone` `neutral` | `info` | `success` | `warning` | `danger`, optional `title` and `action`.

```tsx
<Notice tone="neutral" title={t('connect.privacyTitle')}>{t('connect.privacyBody')}</Notice>   // what Relay reads/stores, before the QR
<Notice tone="danger" role="alert" action={<Button size="sm" onClick={retry}>{tc('actions.retry')}</Button>}>{t('status.loadError')}</Notice>
<Notice tone="warning" title={t('fallback.missingTitle')}>{t('fallback.missingBody')}</Notice>
```

- Reassurance ("we won't message your contacts", data handling) is **neutral**, not amber.
- `warning` = a real risk the user must weigh. `danger` = an error or the danger zone.
- Body text is ink. Colour sits only on the icon and edge. Use `role="alert"` for errors that appear after an action.
- Replaces every `bg-red-50 … text-red-800`, `bg-emerald-50 …`, `bg-amber-50 …` block.

### EmptyState

**One sentence** (what this area does and the first step), **one action**, optionally one example of the result. No icon, no illustration, no "No data".

```tsx
<EmptyState action={<Button variant="primary" onClick={openWizard}>{t('empty.cta')}</Button>}
            example={<ChatBubble direction="out" sender={{ kind: 'ai', agent: 'Asisten Toko' }}>{t('empty.exampleReply')}</ChatBubble>}>
    {t('empty.body')}   {/* "Agen AI membalas pelanggan dari instruksi dan dokumen bisnis Anda." */}
</EmptyState>
<EmptyState framed>{t('list.noResults')}</EmptyState>   {/* on the page background, not inside a Card */}
```

### Modal

```tsx
<Modal open={open} onClose={() => setOpen(false)} title={t('excluded.title')} description={t('excluded.description')}
       footer={<><Button onClick={() => setOpen(false)}>{tc('actions.cancel')}</Button>
                 <Button variant="primary" loading={saving} onClick={save}>{tc('actions.save')}</Button></>}>
    …body…
</Modal>
```

- Built in: portal, flat 50% black scrim, focus moves in (first field/button, or `initialFocusRef`), Tab is trapped, Esc and scrim click close, focus returns to the trigger, page scroll locks, `aria-labelledby`/`aria-describedby`.
- **Dialogs stack.** A dialog opened while another is open (including `confirmDialog()` from a button inside a Modal) sits on top, takes focus, and owns Tab and Esc until it closes; then focus goes back to the button that opened it. Esc closes only the top one.
- `size`: `sm` 384 (confirmations), `md` 512 (default), `lg` 672 (long forms, the AI builder), `xl` 1024 (full-screen editors). `className` is for panel layout only (e.g. `h-[80vh]` for the builder chat).
- `role="alertdialog"` for a confirmation that interrupts. `children` is optional (title + description + footer is a complete confirm).
- The close button is 44px on phones.
- `dismissible={false}` while saving.
- Footer order: Cancel (secondary) then the main action (primary or danger). It stacks on phones.
- **Render modals at page level**, not inside a clickable row or card. React events bubble through portals.
- **Simple yes/no confirmations keep `confirmDialog()` from `@/lib/toast`.** Don't build a Modal for those. Don't confirm non-destructive saves ("Simpan perubahan agen ini?" is noise).
  It renders `<Modal size="sm" role="alertdialog">` with Cancel (secondary) and the confirm Button (`danger` when `danger: true`, else `primary`). A `danger` confirm opens with focus on Cancel. Without `title`, the message is the title, so keep it one short question.

### PageHeader

```tsx
<PageHeader title={tn('agents')} description={t('header.subtitle')}
            actions={<Button variant="primary" leadingIcon={<Plus />} onClick={openWizard}>{t('header.createAgent')}</Button>} />
<PageHeader back={<Button variant="ghost" size="sm" leadingIcon={<ArrowLeft />} onClick={close}>{tc('actions.back')}</Button>}
            title={currentAgent ? t('form.editTitle') : t('form.createTitle')} />
```

One `<h1>` per page (22/30 semibold). The title uses the same words as the sidebar item. Never nest a button inside the `<h1>`.

### PanelHeader

The 56px bar on top of a pane. Opaque, bottom border, no blur, not sticky over content.

```tsx
<PanelHeader leading={<Avatar name={conv.contact_name} src={conv.contact_avatar} size={32} />}
             title={displayName} subtitle={channelLabel}
             actions={<IconButton aria-label={t('chat.contactInfo')} icon={<Info />} pressed={showPanel} onClick={togglePanel} />} />
```

### ListRow

```tsx
<ul className="divide-y">
    {conversations.map(c => (
        <li key={c.id}>
            <ListRow leading={<Avatar name={c.contact_name} src={c.contact_avatar} />}
                     title={displayName(c)} description={c.last_message || t('list.attachment')}
                     meta={formatDate(c.last_message_at, { hour: '2-digit', minute: '2-digit' })}
                     trailing={c.unread_count > 0 && <Badge tone="primary">{formatNumber(c.unread_count)}</Badge>}
                     emphasized={c.unread_count > 0} selected={c.id === activeId} onClick={() => open(c)} />
        </li>
    ))}
</ul>
```

`selected` = tint + a 2px primary bar on the left + `aria-current` (the tint alone is ~1.1:1).
With `onClick` the whole row is a button, so `trailing` must not be interactive. Rows with their own
actions (documents with a delete button) render without `onClick` and put `IconButton`s in `trailing`.

### Avatar

`name`, `src`, `size` 24 | 32 | 40 (default) | 64. Round photo, or initials on `surface-sunken`. Falls back
to initials when a WhatsApp photo URL has expired, and to a person icon for a bare phone number. Decorative (the name is written next to it). No brand-tinted avatars, no squares.

### ChatBubble, ChatTyping, ChatDayDivider

```tsx
import type { DeliveryStatus } from '@/components/ui';
import type { TKey } from '@/lib/i18n/types';

const DELIVERY_KEY: Record<DeliveryStatus, TKey<'inbox'>> = {
    sending: 'chat.delivery.sending', sent: 'chat.delivery.sent', delivered: 'chat.delivery.delivered',
    read: 'chat.delivery.read', failed: 'chat.delivery.failed',
};
const delivery: DeliveryStatus | undefined = msg.delivery_status in DELIVERY_KEY ? msg.delivery_status : undefined;

<ChatDayDivider label={dayLabel} />                                       {/* "Hari ini", "Kemarin" */}
<ChatBubble direction="in" time={time}>
    <FormattedText syntax="whatsapp" text={msg.content} />
</ChatBubble>
<ChatBubble direction="out"
            sender={msg.sender_type === 'AI' ? { kind: 'ai', agent: msg.agent_name } : { kind: 'team', label: t('chat.team') }}
            time={time}
            delivery={delivery && { status: delivery, label: t(DELIVERY_KEY[delivery]) }}>
    <FormattedText syntax="whatsapp" text={msg.content} />
</ChatBubble>
<ChatTyping label={t('chat.typing', { name: typingAgent })} />
```

- Outgoing = `primary-subtle` with ink text. Incoming = surface with a border. Radius 10, 14/20 text, no tail, no shadow.
- **Failed delivery is visible, not a tooltip:** `delivery.status === 'failed'` shows the label ("Gagal terkirim") in red next to the time and gives the bubble a red edge. Pass a retry under it with `action`:
  `action={<Button size="sm" variant="ghost" leadingIcon={<RotateCw />} onClick={() => resend(msg)}>{t('chat.resend')}</Button>}` ("Kirim ulang").
- **Media** goes in the `media` prop as a bare `<img>`/`<video controls>` (no classes): full bubble width (256px, 288px from sm), radius 6, at most 320px tall, video on black. A caption goes in `children`; a photo without caption has no children.
  `<ChatBubble direction="in" time={time} media={<img src={url} alt={t('chat.mediaAlt')} />}>{caption && <FormattedText … />}</ChatBubble>`
- The **sender label** ("AI · Asisten Toko" / "Tim") is how a reader tells AI replies from human ones. Show it on the first bubble of each run. "AI" and the agent name aren't translated. The team label is.
- **Delivery ticks only from real data.** If the backend doesn't report delivery for a message, pass no `delivery`. A hard-coded `✓✓` is a lie.
- Bodies go through `FormattedText` (`whatsapp` for chats, `markdown` for AI-builder replies), so `*tebal*` and `_miring_` render.
- In the AI builder (agents page, onboarding): the owner's messages are `direction="out"`, the assistant's are `direction="in"` with `sender={{ kind: 'ai' }}` on the first.
- Field names above (`sender_type`, `agent_name`, `delivery_status`) are illustrative. Use whatever the API returns. If it returns nothing, omit the prop.

### ChatComposer, ComposerAttachment

The one composer for the inbox, the AI builder (agents) and the onboarding builder. Don't hand-build a
`<textarea rows={1}>` with Enter handling.

```tsx
<div className="border-t bg-surface p-3">
    <ChatComposer value={draft} onValueChange={setDraft} onSend={send}
        aria-label={t('composer.label')} placeholder={t('composer.placeholder')} sendLabel={t('composer.send')}
        attach={<FileButton iconOnly variant="ghost" aria-label={t('composer.attach')} leadingIcon={<Paperclip />}
                            accept="image/*,video/*" onFiles={pickMedia} disabled={uploading} />}
        attachments={pending && (
            <ComposerAttachment kind={pending.type === 'IMAGE' ? 'image' : 'video'} previewSrc={pending.url}
                name={pending.file.name} meta={t('composer.fileSize', { size })}
                removeLabel={t('composer.removeAttachment')} onRemove={() => setPending(null)} />)}
        sending={sending} disabled={!connected} hint={!connected ? t('composer.disconnectedHint') : undefined} />
</div>
```

- One line tall (44px on phones, 36px from sm), grows to 128px, then scrolls. **Enter sends, Shift+Enter is a new line**, Enter while an IME is composing does nothing.
- Send is enabled when there is text or an attachment (`canSend` to override, e.g. the builder's "only unannounced files" rule). `sending` shows a spinner on the send button and keeps the field editable.
- **Don't clear the draft before the send succeeds.** On failure keep it and `toast.error(…)` with a fix.
- `ComposerAttachment` (thumbnail or icon, name, size, remove) is one pending file; several go side by side. Extra fields for a file (the builder's note) go in its `children`.

### ProgressBar

```tsx
<ProgressBar label={t('progress.step', { current, total, name: stepName })} valueText={t('progress.stepShort', { current, total })} hideValueText
             value={current} max={total} />
<ProgressBar label={t('usage.conversations')} valueText={t('usage.of', { used: formatNumber(used), limit: formatNumber(limit) })}
             value={used} max={limit} tone={used >= limit ? 'danger' : used / limit > 0.8 ? 'warning' : 'primary'} />
```

Onboarding steps get names ("Langkah 3 dari 5: Hubungkan WhatsApp"), not "% complete".
`valueText` is **required**: the value in words is always on screen (or in the label, with `hideValueText`) and is the
`aria-valuetext`, so the bar is never the only way to read it. The `primary` tone fills with `bg-brand` (3:1+ on the track in both modes).

### Spinner, Skeleton

```tsx
<Spinner label={tc('status.loading')} />                        // page/section loading, visible text
<Button loading>…</Button>                                     // inside buttons: use `loading`
<div aria-busy="true" className="divide-y">{[0,1,2].map(i => (
    <div key={i} className="flex items-center gap-3 px-4 py-3">
        <Skeleton shape="circle" className="size-10" />
        <div className="flex-1 space-y-2"><Skeleton className="w-32" /><Skeleton className="w-48" /></div>
    </div>))}</div>
```

Skeletons only for the **first** load. On refetch (search typing, websocket reconnect) keep the old data on screen.
No "Loading workspace…" in pulsing capitals.

### Logo

```tsx
<Logo variant="lockup" size={28} />                              // marketing header, auth card, legal header
<Logo size={32} />                                               // collapsed sidebar rail
<Link href="/" aria-label="Relay"><Logo variant="lockup" size={28} decorative /></Link>
<span className="inline-flex size-12 items-center justify-center rounded-card bg-primary"><Logo size={32} tone="on-primary" /></span>
```

Inline SVG of the approved relay-component mark (geometry unchanged), coloured by the `primary` token,
so it adapts to dark mode. The wordmark is "Relay" in Plus Jakarta Sans 600, `text-ink`. **No `<img src="/logo.png">`,
no white box, no `object-cover scale-150`.** `public/logo.png` is a legacy raster. Delete it once nothing references it.

### Class recipes and helpers

| Export | Use |
|---|---|
| `buttonClasses({ variant, size, iconOnly, fullWidth, disabled })` | Style a `<Link>`/`<a>` as a button |
| `cardClasses({ interactive, selected })` | Style a `<Link>` as a card |
| `inputClasses({ size })`, `textareaClasses({ autoGrow })`, `selectClasses({ size })` | Third-party or custom controls with the field look |
| `inputGroupClasses({ size })` | The field look on a wrapper around a borderless input (what `Input prefixText` uses) |
| `navItemClasses({ active, large })` | Sidebar items, a settings sub-nav, menu rows (active = tint + 2px bar) |
| `linkClasses` | Links inside running text (underlined) |
| `focusRing`, `focusRingInset` (or CSS classes `focus-ring`, `focus-ring-inset`) | Focus outline for hand-built interactive elements |
| `useFieldControl(props)` | Make a custom control behave like Input inside a Field |

---

## 6. Page patterns

### App page skeleton

```tsx
<div className="flex h-screen bg-surface-muted">
    <Sidebar />
    <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <PageHeader title={tn('channels')} description={t('header.subtitle')} actions={…} />
            <div className="space-y-6">
                <Card>…</Card>
            </div>
        </div>
    </main>
</div>
```

### Inbox (three panes)

List pane `bg-surface` → `PanelHeader` (title + IconButtons) → filter `Select size="sm"` and
search `Input size="sm"` in a `space-y-2 p-4 border-b` block → `<ul className="divide-y">` of `ListRow`s.
Thread pane `flex-1 bg-surface-muted` → `PanelHeader` → messages (`ChatDayDivider`, `ChatBubble` runs) →
`<div className="border-t bg-surface p-3"><ChatComposer …/></div>`. Contact pane `bg-surface` → `PanelHeader` → details as a description list.

**Widths per breakpoint** (the sidebar rail is 64px, so a fixed 320px list can't share a 375px phone with anything):

| Width | List pane | Thread | Contact pane |
|---|---|---|---|
| < `md` (phones) | Full width, shown when no conversation is open | Replaces the list when a conversation opens. Its `PanelHeader` gets a back `IconButton` (`ArrowLeft`, `aria-label={tc('actions.back')}`) as `leading`, which returns to the list | A `Modal` (`size="md"`) opened by the Info IconButton |
| `md` to < `lg` | `w-80 shrink-0 border-r` | `flex-1 min-w-0` | `Modal`, as on phones |
| `lg` and up | `w-80 shrink-0 border-r` | `flex-1 min-w-0` | `w-80 shrink-0 border-l`, toggled by the `pressed` Info IconButton |

Use `hidden md:flex` / `md:hidden` on the panes, driven by "is a conversation open", not by JS width checks. Keep the open conversation in the URL (`?c=`) so the phone's back gesture works.

```tsx
<dl className="space-y-4 p-4">
    <div><dt className="text-xs text-ink-soft">{t('contact.phone')}</dt><dd className="text-sm text-ink">{phone}</dd></div>
</dl>
```

If sending fails, restore the draft and `toast.error(…)` with a fix. Never clear the text before the send succeeds.
A message that the backend reports as failed stays in the thread as a failed `ChatBubble` with a "Kirim ulang" `action`.

### Standalone card page (login, register, verify email, billing success/failed)

The pages where people sign up, pay and come back from paying. No sidebar.

```tsx
<div className="flex min-h-screen flex-col bg-surface-muted">
    <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="Relay" className="rounded-badge focus-ring"><Logo variant="lockup" size={28} decorative /></Link>
        <div className="flex items-center gap-2"><LanguageSwitcher /><ThemeToggle /></div>
    </header>
    <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center">
        <Card className="w-full max-w-md">
            <CardHeader as="h1" title={t('login.title')} description={t('login.subtitle')} />
            <CardBody className="space-y-4">…fields, one primary Button fullWidth…</CardBody>
            <CardFooter className="sm:justify-center">…secondary line: "Belum punya akun? <link>Daftar</link>"…</CardFooter>
        </Card>
    </main>
    <footer className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-4 py-6 text-sm text-ink-soft">
        <Link href="/privacy" className={linkClasses}>{tc('links.privacy')}</Link> …terms, contact
    </footer>
</div>
```

- `max-w-md` (448px) for forms; `max-w-sm` for a single message (verify email, billing result).
- The title is the card's `CardHeader as="h1"` (one h1). Logo only in the header, not again in the card.
- Billing success/failed: state in words first ("Pembayaran berhasil. Paket Pro aktif sampai 2 November 2026."), a `Notice` for details, one primary next step. Waiting for confirmation: `Spinner label` with a timeout and an error `Notice` + Retry, never an endless spinner. No big icon in a tinted circle.
- Footer links are `text-ink-soft` or `linkClasses`, never `ink-faint`. No invented company name, address or support email: only what the legal pages already state.

### Wizard (onboarding)

```tsx
<div className="flex min-h-screen flex-col bg-surface-muted">
    <header className="flex h-14 items-center justify-between border-b bg-surface px-4 sm:px-6">
        <Logo variant="lockup" size={28} />
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={skip}>{t('wizard.skip')}</Button>
            <LanguageSwitcher /><ThemeToggle />
        </div>
    </header>
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <ProgressBar label={t('progress.step', { current, total, name })} valueText={t('progress.stepShort', { current, total })} hideValueText value={current} max={total} />
        <Card>
            <CardHeader as="h1" title={stepTitle} description={stepDescription} />
            <CardBody className="space-y-4">…one step…</CardBody>
            <CardFooter className="sm:justify-between">
                <Button variant="ghost" leadingIcon={<ArrowLeft />} onClick={back}>{tc('actions.back')}</Button>
                <Button variant="primary" onClick={next}>{t('wizard.nextLabel')}</Button>
            </CardFooter>
        </Card>
    </main>
</div>
```

- One Card per step, one primary action per step (verb + object: "Hubungkan WhatsApp", not "Lanjut" when the step does something).
- Choices are `CardButton`s in a `grid gap-4 sm:grid-cols-2`. Nothing is pre-selected unless the user picked it before.
- The AI builder step uses `ChatBubble` + `ChatComposer` inside the step's CardBody (`max-h-[60vh] overflow-y-auto` thread).

### Forms

Card per topic → `CardHeader` → `CardBody className="space-y-4"` with `Field`s → `CardFooter` with Cancel + one primary.
Validate on submit, then live after the first submit. Save success = `toast.success(t('…saved'))`, not a modal.

### Destructive flows

`secondary` button ("Putuskan", "Hapus semua pesan") → `confirmDialog({ title, message, confirmLabel, danger: true })`
whose message says exactly what is lost and what stays → the danger action. The danger zone is a `Card`
with a `Notice tone="danger"` inside. No red-filled sections. Disconnecting a channel is confirmed too.

### Loading, errors, empty

- First load: Skeleton (lists) or `Spinner label`. Refetch: keep the data and add a small Spinner in the header at most.
- Load error: `Notice tone="danger" role="alert"` with a Retry action. Never an endless spinner: stop after a timeout and show an error.
- Empty: `EmptyState` (one sentence, one action). "No results" for a search is a plain `text-sm text-ink-soft` line plus "Hapus filter".
- Toasts: keep `toast.success/error/info` from `@/lib/toast`. One sentence and a next step on errors.

### Charts (dashboard)

Bars and rings use **`bg-brand` / `stroke-current text-brand`** on a `bg-surface-sunken` / `stroke-surface-sunken` track
(dark-mode `primary` is only 2.78:1 on that track; `brand` is 6.57:1). Every chart also states its value in text.
Use the status colours only when the value is good/bad (e.g. the escalation rate). Numbers are `tabular-nums`,
and labels say what is measured ("Waktu balas median", not "P90").

---

## 7. Migration map (old pattern → new)

| Old (found in the audit) | New |
|---|---|
| `bg-brand-600 text-white` / `bg-brand-500 text-white` buttons, `hover:bg-brand-500`/`-700` | `<Button variant="primary">` (non-button: `bg-primary text-on-primary hover:bg-primary-hover`) |
| Nav `bg-ink text-surface rounded-full` "Get started", `bg-ink` CTA slab | `<Link className={buttonClasses({ variant: 'primary' })}>`; slab → `Card` |
| `bg-wa hover:bg-[#128C7E] text-white` (Show QR), `bg-emerald-600` (create from draft) | `<Button variant="primary">`. Green is not an action colour. |
| `bg-brand-50 text-brand-700` (active nav/selected) | `bg-primary-subtle text-brand` |
| `text-brand-600` / `text-brand-500` (links, icons) | `text-brand` (in sentences: `linkClasses`); icons `text-ink-soft` |
| `text-brand-600/60`, `text-brand-500/50` helper text | Field `hint` (`text-ink-soft`) |
| `rounded-3xl` / `rounded-2xl` cards and modals | `<Card>` / `<Modal>` (`rounded-card`) |
| `rounded-xl` / `rounded-lg` buttons and inputs | `<Button>` / `<Input>` (`rounded-control`) |
| `rounded-lg`/`rounded-full` badges and pills | `<Badge>` (`rounded-badge`). `rounded-full` only avatar/dot/switch. |
| `shadow-soft` / `shadow-card` / `shadow-sm` on cards | Remove. `Card` has a border. |
| `shadow-lg shadow-brand-500/30`, `shadow-inner`, `shadow-soft shadow-wa/20` (glows) | Remove |
| `shadow-soft` on dropdowns/toasts | `shadow-overlay` |
| `uppercase tracking-widest text-[10px] font-bold` form label | `<Field label>` (14/500, sentence case) |
| same pattern as card heading (dashboard "AI HANDLING") | `<CardHeader title>` (18/600), no icon |
| same pattern as meta (timestamps, channel name, "WhatsApp Web") | `text-xs text-ink-soft` |
| `text-[10px]` / `text-[11px]` | `text-xs` |
| `text-[15px]` | `text-sm` |
| `text-3xl font-bold tracking-tight` page title | `<PageHeader title>` |
| `font-bold` | `font-semibold` (titles, emphasis) or `font-medium` (labels) |
| `active:scale-95`, `transition-all`, `duration-200/300` | Remove (primitives use `transition-colors` 150ms) |
| `bg-ink/60 backdrop-blur-md animate-in fade-in` + `zoom-in-95` panel | `<Modal>` |
| `bg-surface-muted/80 backdrop-blur-md sticky` header, `h-20` headers | `<PanelHeader>` (h-14, opaque) |
| `blur-3xl` blobs, dot-grid `[background-image:…]`, `bg-gradient-to-*`, staggered `relay-rise` | Remove |
| Instagram `bg-gradient-to-tr from-yellow-400 via-ig to-purple-500` dot | `size-2 rounded-full bg-ig` |
| Icon in tinted square (`w-14 h-14 bg-brand-500/10 text-brand-600 rounded-2xl ring-1 ring-brand-500/20`) | Remove the tile. Use no icon, a plain 16px `text-ink-soft` icon, or `Avatar` for people. |
| Big faded icon in empty states (`w-16 h-16 text-ink-faint`, `opacity-50`) | `<EmptyState>` |
| `<Sparkles/>` as "AI" | Remove. AI authorship = ChatBubble sender label. |
| Emoji (🎉 ✅ 🚫 🧑 ⚡ 🎯 👟 🎧 🛒 🛎️ ✨) and typed `• ` bullets | Remove. Lists = `<ul className="list-disc space-y-1 pl-5">`. |
| `bg-red-50 text-red-600 border-red-100/200` error box | `<Notice tone="danger">` |
| `bg-emerald-50 text-emerald-700 border-emerald-200` | `<Notice tone="success">` / `<Badge tone="success">` |
| `bg-amber-50 border-amber-200 text-amber-800` reassurance | `<Notice tone="neutral">` |
| `text-red-500` / `text-brand-500` required asterisk | Remove. `Field required`, `labelSuffix` for optional. |
| `border-red-300` on an untouched field | Field `error` after blur/submit |
| Test mode red / live green (`border-red-300` / `border-emerald-300`, red/green switch) | `<Switch>` (blue = on) + words. Badge: Mode uji `neutral`/`primary`, Aktif `success`. |
| Full-width red "Disconnect" on every card | `<Button size="sm">` (secondary) → `confirmDialog({ danger: true })` |
| `hover:text-red-600 hover:bg-red-50` (logout, delete icons) | `<IconButton>` (ghost) + confirm for destructive |
| `bg-white` logo tile + `<img src="/logo.png" className="object-cover scale-150">` | `<Logo />` |
| `bg-white text-ink` button (invisible in dark mode) | `<Button>` |
| Hard-coded `✓✓` / `animate-pulse` "Connected" dot / a failed send shown only in a toast | `ChatBubble delivery` / `StatusDot` from real data; failed = visible "Gagal terkirim" + retry `action` |
| `animate-bounce` typing dots, "AI is typing..." vs "{name} is thinking" | `<ChatTyping label={…}>` (one wording) |
| `animate-pulse uppercase` "Loading..." text | `<Spinner label={tc('status.loading')} />` or Skeleton |
| `opacity-0 group-hover:opacity-100` row actions | Always-visible `IconButton`s |
| Five avatar treatments (`w-14 h-14 rounded-2xl`, `w-24 rounded-3xl ring shadow`) | `<Avatar size={40}>` (lists), `64` (contact panel), `32` (headers/pickers) |
| Native `<select>` / `<input>` / `<textarea>` with ad-hoc classes | `<Select>` / `<Input>` / `<Textarea>` in a `<Field>` |
| `accent-brand-600` checkboxes, hand-made `role="switch"` | `<Checkbox>` / `<Switch>` |
| Pill tab bar `bg-surface border rounded-xl p-1` + `bg-brand-500 text-white shadow-sm` | `<Tabs>` (views) or `<SegmentedControl>` (filters) |
| `h-1.5 bg-brand-500 rounded-full` progress + "x% complete" | `<ProgressBar label="Langkah 3 dari 5: …">` |
| `text-ink-faint` information text (footer links, "no card required") | `text-ink-soft` |
| `border-2`, `border-2 border-brand-500 bg-brand-50` "pre-selected" card | `border` / `<CardButton selected>` only when actually selected |
| `p-8`, `p-10`, `space-y-8` in cards/lists, `py-10` around avatars | `CardBody` (p-5), `space-y-4`, ListRow |
| `custom-scrollbar` | Remove (scrollbars are styled globally) |
| `&larr; Back` inside the `<h1>`, `Or create manually →` | `PageHeader back={<Button variant="ghost" size="sm" leadingIcon={<ArrowLeft />}>…}`, ghost Button |
| `font-mono` snake_case tool names shown to owners | Human label from the dictionary |
| `bg-ink/50` scrim (Toaster) | Flat black 50% via `<Modal>` |
| Fraunces / Hanken Grotesk on the homepage | Nothing. Plus Jakarta Sans is global. |
| `text-[2.7rem] leading-[1.02]` hero, italic blue accent word | `text-3xl sm:text-4xl font-semibold text-ink`, no accent |
| `icons: { icon: '/logo.png' }` | Done. App icons are file conventions in `src/app/`. |
| `focus:outline-none focus:ring-2 focus:ring-brand-* focus:border-brand-*` (hand-built focus), `outline-none` | Delete the whole group. Primitives have focus built in; a custom element gets `focus-ring` (or `focusRing` in `cn`). |
| `focus-within:ring-*` around a hand-built composer/search box | `ChatComposer` / `Input` |
| `<textarea rows={1}>` + `onKeyDown` Enter-to-send + paperclip `<label>` + send button | `<ChatComposer>` (+ `ComposerAttachment` per pending file) |
| `<Loader2 className="… animate-spin">` | `<Spinner />` (with `label` when it's the only content), `<Button loading>` / `<IconButton loading>` inside buttons |
| Hand-made button with `disabled:opacity-50` / `disabled:opacity-40` | `<Button disabled>` (its disabled look is built in). Say why nearby. |
| Dashed upload zone (`p-10 border-2 border-dashed … rounded-2xl hover:border-brand-500/30`) | `CardBody` with one sentence (what to upload, which types) and a `FileButton` (secondary, `leadingIcon={<Upload />}`). No dashed border, no big icon. |
| Empty list inside a card (dashed box or big faded icon) | `<EmptyState>` unframed inside the Card (`framed` only on the page background) |
| Dashed "Add new WhatsApp" / "add" card in a grid | The add action is a Button in the `PageHeader` (`variant="primary"` if it's the page's main action), or a `CardButton` when picking among real options |
| Image/video message (`rounded-2xl p-1 border bg-surface-muted` wrapper, `max-h-[500px]`) | `ChatBubble media={<img …/>}` / `media={<video controls …/>}` |
| Pending-media preview above the composer | `ComposerAttachment` in `ChatComposer attachments` |
| Image thumbnail grid with delete buttons (agent images) | `<ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">`, each `<li className="overflow-hidden rounded-card border bg-surface">` with `<img className="aspect-square w-full object-cover" alt={…}/>` and a footer row `flex items-center justify-between gap-2 p-2` (file name `truncate text-xs text-ink-soft` + `IconButton size="sm" aria-label={tc('actions.delete')} icon={<Trash2 />}`). No overlay buttons on the image, no hover-only. |
| `+` / `62` / `https://` drawn as a separate box before an input | `<Input prefixText="+" />` |
| Custom tab bar with `border-b-2 border-brand-500` | `<Tabs>` |

### Who owns the shared components

The i18n guide told page agents not to edit shared components. For the **design** pass, ownership is:

| Component | Owner | State |
|---|---|---|
| `Sidebar`, `Toaster` (toasts + `confirmDialog`), `ThemeToggle`, `LanguageSwitcher`, `GoogleSignInButton`, `ExpandableTextarea`, `lib/formatMessage.tsx` (`FormattedText`) | Foundation | **Done.** Don't restyle them in a page pass; report gaps instead. |
| `ContactPanel` | Inbox page agent | To migrate with the inbox (it becomes the contact pane / Modal, §6) |
| `BillingPanel` | Billing page agent | To migrate with billing |
| `LegalPage` | Legal pages agent (`privacy`, `terms`, `refund`, `faq`, `contact`) | To migrate; use the standalone-page header/footer pattern (§6) |
| `BrandLogo`, `lib/integrationProviders.ts`, `lib/agentTemplates.ts` (emoji, palette classes) | Agents page agent | To migrate (provider colours → neutral icons, template emoji removed) |

Owners may change markup and classes in their component. Strings stay in the namespace they're in.

---

## 8. Copy and voice

UI language: **Bahasa Indonesia by default**, English available. Every user-visible string goes
through the i18n dictionaries (see the i18n guide). The glossary in that guide is binding: Instruksi
(system prompt), Pengetahuan bisnis / Dokumen (knowledge base, files), Pembagian ke agen
(orchestration), Ditangani tim (human takeover), Nomor cadangan, Mode uji, Aktifkan, Langganan,
Tingkatkan paket, and so on.

1. **Address the user as "Anda". Sentence case everywhere:** titles, buttons, labels, badges, tabs. No ALL CAPS, no Title Case ("Simpan perubahan", not "Simpan Perubahan").
2. **Buttons are verb + object** ("Hubungkan WhatsApp", "Buat agen", "Unggah dokumen"). One destination keeps one label everywhere.
3. **Plain words, no jargon:** no RAG, orchestration, system prompt, P90, device_id, tenant, endpoint, HTTP codes, enum values (`HUMAN_TAKEOVER`, `past_due`, `WHATSAPP_UNOFFICIAL`).
4. **No emoji, no hype** ("ajaib", "pintar banget", "seamless", "dalam hitungan detik"), no exclamation-mark celebrations, no fragment headlines with a full stop ("Harga sederhana.").
5. **Honest claims only.** No "Most popular"/"Paling populer", no invented metrics ("1,8 detik"), no unshipped features in plan lists (integrations are "Segera hadir" inside the app only, in one muted line). Success copy describes what actually happened ("Pesan uji diterima. AI sedang menyiapkan balasan.", not "Berhasil! 🎉").
6. **Trust details are facts, never inventions.** Don't make up a company legal entity (PT/CV), support email, address, customer count, uptime, certification or testimonial. Use only what already exists in the code and legal pages. The legal entity and domain email are pending owner decisions: leave what is there and flag it, don't fill it in.
7. **Errors say what happened and what to do** ("QR kedaluwarsa. Buat QR baru untuk menghubungkan lagi."), never "Backend might be down" or a status code. Map backend errors to your keys; fall back to `tc('errors.generic')`.
8. **Local examples:** "Toko Sinar Jaya", "Budi", "6281234567890", Rupiah via `formatCurrency`, dates via `formatDate`, WIB/WITA/WIT. No "John Doe", "Sunny Bakery", "Mon-Sat 8am-6pm".
9. **Empty states:** one sentence saying what the area does and the first step, plus one action.
10. **Labels:** no colon, no asterisk. Hints are one sentence. Placeholders are examples.
11. **Progress verbs end with a single "…" character:** "Menyimpan…", "Memuat…", never "...".
12. **AI vs human:** outgoing messages are labelled "AI · {agen}" or "Tim". Never let AI replies look like the owner's.

---

## 9. Banned patterns (mechanical check)

Pages, shared components and `src/lib` must have **zero hits** (the `ui/` primitives are excluded). At the time
of this foundation (second pass, with the rules below), `src/app` + `src/components` + `src/lib` had **1,854 hits**.

| Rule | Grep for | Instead |
|---|---|---|
| raw-palette | `bg-red-50`, `text-emerald-700`, `border-amber-200`, `from-yellow-400` (any Tailwind palette colour) | Status tokens, Notice, Badge |
| brand-ramp | `brand-50` … `brand-900` | `primary`, `primary-subtle`, `text-brand` |
| white-black | `text-white`, `bg-white`, `bg-black` | `text-on-primary`. QR backing: `bg-white` + `design-exception` on the line. |
| alpha-tint | `/10`, `/20`, `/50`, `/80` on colour classes (`bg-brand-500/10`, `bg-ink/60`) | `-subtle` tokens, Modal |
| arbitrary-style | `text-[`, `rounded-[`, `shadow-[`, `tracking-[`, `leading-[`, `[#128C7E]`, `[background-image` | The scale. Layout arbitrary values (`w-[…]`, `max-h-[…]`) are allowed. |
| caps-tracking | `uppercase`, `capitalize`, `tracking-` | Sentence case, `text-xs text-ink-soft` |
| legacy-radius | `rounded`, `rounded-sm/md/lg/xl/2xl/3xl` | `rounded-badge` / `-control` / `-card` / `-full` |
| shadow | `shadow-sm/md/lg/xl/inner/soft/card`, bare `shadow` | Borders. `shadow-overlay` for floating layers only. |
| glow-blur-scale-gradient | `backdrop-blur`, `blur-`, `scale-95`, `scale-[0.98]`, `gradient-`, `transition-all`, `ring-1` | Remove |
| heavy-border | `border-2`, `border-b-2`, `border-dashed`, `border-dotted` | `border` (1px), `CardButton selected`, `Tabs` |
| outline-off | `outline-none`, `focus:outline-none` | Nothing (primitives) or `focus-ring` (§4) |
| hand-disabled | `disabled:opacity-50` | `<Button disabled>` |
| dead-animation | `animate-in`, `fade-in`, `zoom-in`, `slide-in-from`, `animate-bounce`, `custom-scrollbar`, `relay-rise` | Remove / ChatTyping |
| font-bold | `font-bold`, `font-extrabold`, `font-light` | `font-semibold` / `font-medium` |
| hover-only | `group-hover:opacity` | Always-visible actions |
| pulse | `animate-pulse` | Skeleton / ChatTyping (inside `ui/` only) |
| old-logo | `logo.png`, `object-cover scale-150` | `<Logo>` |
| ai-sparkle | `Sparkles` | Sender label |
| text-arrows | `&larr;`, `&rarr;` | `ArrowLeft`/`ArrowRight` icons in a Button |
| dark-variant | `dark:` | Tokens (they adapt) |
| inverted-slab | `bg-ink` | Button / Card |
| emoji | any emoji or ✓ ✅ ⚠️ ⚡ in TSX or dictionaries | Words, `Check` icon |
| typed-bullet | `•` in TSX or dictionaries | `<ul className="list-disc space-y-1 pl-5">` |
| ascii-ellipsis | `...` in a dictionary string | The single `…` character ("Menyimpan…") |

Review list (`REVIEW=1`, check each by hand): raw `<button>`, `<input>`, `<select>`, `<textarea>` in pages (use the primitives),
`text-ink-faint` (placeholders/icons only), `animate-spin` (Spinner / Button `loading` only), and `bg-wa`/`text-wa`/`bg-ig`
(the 8px channel dot only).

Run it **from the `frontend/` directory** of the copy you are working in (or set `FRONTEND=/path/to/frontend`;
it falls back to the git checkout's `frontend/`). Save it to a temp file. **Don't commit it into `src/`**, or it will scan itself.

```bash
cat > /tmp/design-check.sh <<'SH'
#!/usr/bin/env bash
# Relay design check: the "Banned patterns" in frontend/DESIGN.md, mechanically.
# Run it from the frontend directory (or set FRONTEND=/path/to/frontend, e.g. for a scratch copy).
# Usage (paths relative to frontend/):
#   bash /tmp/design-check.sh                       # src/app + src/components + src/lib (+ dictionaries for copy rules)
#   bash /tmp/design-check.sh src/app/agents src/lib/i18n/dictionaries/*/agents.ts
#   REVIEW=1 bash /tmp/design-check.sh src/app/inbox   # also list things to review by hand
# Prints file:line: text [rule]. Exit 1 if anything is found. A line containing
# the word design-exception is skipped (only for the cases DESIGN.md allows).
if [ -n "${FRONTEND:-}" ]; then ROOT=$FRONTEND
elif [ -f package.json ] && [ -d src/app ]; then ROOT=$PWD
else ROOT="$(git rev-parse --show-toplevel 2>/dev/null)/frontend"; fi
cd "$ROOT" 2>/dev/null && [ -d src/app ] || { echo "design-check: run it from frontend/ or set FRONTEND=" >&2; exit 2; }

if [ $# -gt 0 ]; then TARGETS=("$@"); COPY_TARGETS=("$@")
else TARGETS=(src/app src/components src/lib); COPY_TARGETS=(src/app src/components src/lib); fi
# Class rules skip the primitives, the logo, the tokens and the dictionaries (prose, not classes).
EXCLUDE=(--exclude-dir=ui --exclude-dir=dictionaries --exclude=Logo.tsx --exclude=globals.css)

rules=(
  'raw-palette|\b(bg|text|border|ring|fill|stroke|accent|divide|outline|decoration|from|via|to|shadow|placeholder)-(red|emerald|amber|green|yellow|orange|lime|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-[0-9]{2,3}'
  'brand-ramp|brand-[0-9]{2,3}'
  'white-black|\b(bg|text|border|ring|from|to)-(white|black)\b'
  'alpha-tint|\b(bg|text|border|ring|shadow|divide|from|via|to)-[a-z]+(-[a-z0-9]+)*/[0-9]{1,3}\b'
  'arbitrary-style|\b(text|bg|border|rounded|shadow|tracking|leading|font|ring)-\[|\[#[0-9a-fA-F]{3,8}\]|\[(background|box-shadow|font-size|letter-spacing)'
  'caps-tracking|\b(uppercase|capitalize)\b|\btracking-'
  'legacy-radius|\brounded(-[trblse]{1,2})?-(sm|md|lg|xl|2xl|3xl)\b|\brounded( |"|'"'"'|`|$)'
  'shadow|\bshadow-(sm|md|lg|xl|2xl|inner|soft|card|none)\b|\bshadow( |"|'"'"'|`|$)'
  'glow-blur-scale-gradient|\bbackdrop-blur|\bblur-[a-z0-9]+|\bscale-(\[|[0-9])|gradient-|\btransition-all\b|\bring-[0-9]'
  'heavy-border|\bborder(-[xytrbl])?-(2|4|8)\b|\bborder-dashed\b|\bborder-dotted\b'
  'outline-off|\boutline-none\b'
  'hand-disabled|\bdisabled:opacity-'
  'dead-animation|\banimate-(in|bounce|ping)\b|\b(fade|zoom)-in\b|slide-in-from|custom-scrollbar|relay-rise|animate-slide-in-right'
  'font-bold|\bfont-(bold|extrabold|black|light|thin)\b'
  'hover-only|group-hover:opacity'
  'pulse-outside-skeleton|\banimate-pulse\b'
  'old-logo|logo\.png|object-cover scale-150'
  'ai-sparkle|\bSparkles\b'
  'text-arrows|&rarr;|&larr;'
  'dark-variant|\bdark:'
  'inverted-slab|\bbg-ink( |"|'"'"'|`|$)'
)

found=0
for r in "${rules[@]}"; do
  name=${r%%|*}; re=${r#*|}
  hits=$(grep -rnE "${EXCLUDE[@]}" --include='*.tsx' --include='*.ts' --include='*.css' -e "$re" "${TARGETS[@]}" 2>/dev/null | grep -v 'design-exception')
  if [ -n "$hits" ]; then
    found=1
    while IFS= read -r line; do printf '%s [%s]\n' "${line:0:220}" "$name"; done <<< "$hits"
  fi
done

# Copy rules, in source and dictionaries (BSD grep has no -P, so perl).
# emoji / check marks; typed bullets; ASCII "..." in dictionary strings (use the single "…" character).
copy=$(find "${COPY_TARGETS[@]}" -name '*.ts*' -not -path '*/ui/*' -print0 2>/dev/null \
  | xargs -0 perl -CSD -lne '
      print "$ARGV:$.: $_ [emoji]" if /[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B50}\x{2705}\x{274C}]/ && !/design-exception/;
      print "$ARGV:$.: $_ [typed-bullet]" if /\x{2022}/ && !/design-exception/;
      print "$ARGV:$.: $_ [ascii-ellipsis]" if $ARGV =~ m{/dictionaries/} && /\.\.\./;
      close ARGV if eof' | cut -c1-220)
if [ -n "$copy" ]; then found=1; printf '%s\n' "$copy"; fi

# Review list (not automatically wrong, check each by hand):
#   raw controls a primitive should replace, ink-faint used for text, spinners
#   outside Spinner/Button loading, channel colours outside the channel dot.
if [ "${REVIEW:-0}" = 1 ]; then
  grep -rnE "${EXCLUDE[@]}" --include='*.tsx' \
    -e '<(button|input|select|textarea)\b' -e 'text-ink-faint' -e '\banimate-spin\b' -e '\b(bg|text|border|ring)-(wa|ig)\b' \
    "${TARGETS[@]}" | sed 's/$/ [review]/' | cut -c1-200
fi
exit $found
SH
cd /path/to/your/copy/frontend && bash /tmp/design-check.sh src/app/agents src/lib/i18n/dictionaries/en/agents.ts src/lib/i18n/dictionaries/id/agents.ts
```

Allowed `design-exception`s: `bg-white` behind a QR code, and `bg-black` behind video outside a ChatBubble. Nothing else
without the design owner's sign-off.

Before you hand off a page:

1. `bash /tmp/design-check.sh <your files>` reports no hits.
2. `npx tsc --noEmit -p .` is clean for your files.
3. Check the page in light and dark mode at 375px and 1280px: no horizontal scroll, every action reachable by keyboard with a visible focus outline.

---

## 10. Notes and known gaps

- **Interim state:** tokens changed globally, so unmigrated pages look half-done (no shadows, no palette colours, clamped radii, sentence-case labels). That is expected *cosmetically*. What must not happen is a **broken control**, so two compatibility layers exist until the pages are migrated:
  - Legacy brand text/tints are re-valued in dark mode (§2), so `text-brand-600` links and `bg-brand-50` active items stay readable there.
  - Legacy solid fills under `text-white` (`bg-red-600`, `bg-emerald-600`, …) are aliased onto tokens (§2). Without them the settings "delete workspace" button, the "create agent from draft" buttons, the channels test-mode track, status dots and meter bars rendered as nothing, some as white text on white.
  - The one remaining interim glitch: `hover:bg-emerald-500` on the agents builder's draft button is light green under white text in dark mode (hover only). It goes away when the agents page migrates to `<Button variant="primary">`.
  - **Remove the aliases** (`LEGACY_SOLID_BG` and the `LEGACY_BRAND_*` splits in `tailwind.config.js`, the `--legacy-*` variables in `globals.css`) once `grep -rE '(bg|text)-(red|emerald|amber|orange|brand)-[0-9]' src --include='*.tsx' --include='*.ts'` finds nothing outside `components/ui`.
- **Theme switching** is still the `.dark` class on `<html>` (`lib/theme.ts` + the inline script in the root layout). Don't add `prefers-color-scheme` CSS.
- **No new dependencies.** There is no tailwind-merge, tailwindcss-animate or headless UI library. That's why `className` is layout-only and why animations are limited.
- **Strings the primitives need** come from your namespace (e.g. `chat.team`, `chat.delivery.read`, `chat.resend`, `composer.send`, `form.optional`). Add them to your own dictionary files. Don't edit `common.ts`.
- **Forced colors (Windows high contrast):** the primitives draw selected/checked/on states with system colours (`Highlight`) and keep borders, so they stay usable there. Hand-built selected states should use a border or bar, not only a background.
- If a needed variant truly doesn't exist (a dropdown menu, tooltip, data table), build it in your page from the tokens above (`rounded-card border bg-surface shadow-overlay` for a menu, `focus-ring`, 14px text). Keep it local and list it in your report so it can be promoted into `ui/`.
