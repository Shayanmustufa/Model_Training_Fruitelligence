# AgroVision — Master Design System

> **LOGIC:** When building a specific page, first check `design-system/agrovision/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** AgroVision — "Digitizing the Date Ecosystem: From Palm Tree to Table"
**Generated:** 2026-07-24
**Category:** Agriculture / Organic Farm-to-Consumer Ecosystem
**Design Philosophy:** Organic Soft-UI / Bento Grid + Storytelling Hero
**Design Dials:** Variance 6/10 (Balanced / Modern) | Motion 7/10 (Standard+) | Density 5/10 (Standard)

---

## Brand Identity

**Tagline:** "Digitizing the Date Ecosystem: From Palm Tree to Table"
**Voice:** Warm, authoritative, educational, trustworthy — blending agricultural heritage with cutting-edge technology.
**Visual Mood:** Earthy & Organic — warm natural textures, soft-touch visuals, smooth hover interactions, subtle depth via glassmorphism/layered translucency.

---

## Global Rules

### Color Palette — Earthy & Organic

#### Light Mode (Primary)

| Role | Hex | CSS Variable | Tailwind Token | Semantic Use |
|------|-----|-------------|----------------|-------------|
| Primary (Foliage/Trust) | `#1B4332` | `--color-primary` | `primary` | Headers, nav, trust elements, key actions |
| Primary Hover | `#2D6A4F` | `--color-primary-hover` | `primary-hover` | Primary hover/active states |
| Primary Light | `#40916C` | `--color-primary-light` | `primary-light` | Subtle backgrounds, badges |
| Secondary (Harvest Gold) | `#D4A373` | `--color-secondary` | `secondary` | Secondary CTAs, accents, highlights |
| Secondary Alt | `#E9C46A` | `--color-secondary-alt` | `secondary-alt` | Star ratings, premium badges, price tags |
| Accent (Terracotta Earth) | `#BC6C25` | `--color-accent` | `accent` | Primary CTA buttons, urgency, action triggers |
| Accent Deep | `#7F4F24` | `--color-accent-deep` | `accent-deep` | Hover on accent, emphasized elements |
| Background | `#FEFAE0` | `--color-background` | `background` | Page background (light mode) |
| Background Alt | `#FAEDCD` | `--color-background-alt` | `background-alt` | Card backgrounds, alternate sections |
| Surface | `#FFFFFF` | `--color-surface` | `surface` | Cards, modals, elevated containers |
| Foreground | `#1B1B1B` | `--color-foreground` | `foreground` | Primary text |
| Foreground Muted | `#5C5C5C` | `--color-foreground-muted` | `foreground-muted` | Secondary text, captions |
| Muted | `#F5F0E8` | `--color-muted` | `muted` | Disabled states, subtle fills |
| Border | `#DDA15E` | `--color-border` | `border` | Card borders, dividers |
| Border Light | `#E8D5B7` | `--color-border-light` | `border-light` | Subtle separators |
| Destructive | `#DC2626` | `--color-destructive` | `destructive` | Errors, destructive actions |
| Success | `#16A34A` | `--color-success` | `success` | Success states, growth indicators |
| Ring/Focus | `#2D6A4F` | `--color-ring` | `ring` | Focus rings, outlines |
| On Primary | `#FFFFFF` | `--color-on-primary` | `on-primary` | Text on primary backgrounds |

#### Dark Mode (for Dark Sections / Full Dark Mode)

| Role | Hex | CSS Variable |
|------|-----|-------------|
| Background Dark | `#0D1F17` | `--color-background-dark` |
| Background Dark Alt | `#132E20` | `--color-background-dark-alt` |
| Surface Dark | `#1A3A29` | `--color-surface-dark` |
| Foreground Dark | `#E8E0D4` | `--color-foreground-dark` |
| Foreground Dark Muted | `#A89B8C` | `--color-foreground-dark-muted` |
| Border Dark | `#2D5A3F` | `--color-border-dark` |
| Primary Dark | `#40916C` | `--color-primary-dark` |
| Secondary Dark | `#E9C46A` | `--color-secondary-dark` |
| Accent Dark | `#DDA15E` | `--color-accent-dark` |

**Color Notes:**
- Earth green + harvest gold + terracotta clay create a warm, organic palette
- All color pairs meet WCAG AA 4.5:1 contrast minimum
- NO AI purple/pink gradients — strictly earthy tones
- Glassmorphism uses `rgba(255,255,255,0.08)` to `rgba(255,255,255,0.15)` on dark, `rgba(255,255,255,0.6)` to `rgba(255,255,255,0.8)` on light

---

### Typography

**Heading Font:** Playfair Display (Elegant Display Serif)
**Body Font:** Plus Jakarta Sans (Clean Sans-Serif)
**Mood:** Warm, sophisticated, organic, premium — heritage meets modern technology

> ❌ **FORBIDDEN:** Inter, Arial, Helvetica, system defaults, generic sans-serifs as heading fonts

**Google Fonts Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,500;1,600&family=Plus+Jakarta+Sans:ital,wght@0,200;0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,500;1,600&display=swap');
```

**Type Scale:**

| Token | Size | Weight | Font | Line Height | Letter Spacing | Usage |
|-------|------|--------|------|-------------|----------------|-------|
| `--text-hero` | `4rem` / `64px` | 800 | Playfair Display | 1.1 | `-0.02em` | Hero headlines |
| `--text-h1` | `3rem` / `48px` | 700 | Playfair Display | 1.15 | `-0.015em` | Section titles |
| `--text-h2` | `2.25rem` / `36px` | 700 | Playfair Display | 1.2 | `-0.01em` | Sub-section titles |
| `--text-h3` | `1.5rem` / `24px` | 600 | Playfair Display | 1.3 | `-0.005em` | Card titles, feature names |
| `--text-h4` | `1.25rem` / `20px` | 600 | Plus Jakarta Sans | 1.4 | `0` | Labels, tab items |
| `--text-body` | `1rem` / `16px` | 400 | Plus Jakarta Sans | 1.6 | `0` | Body text |
| `--text-body-lg` | `1.125rem` / `18px` | 400 | Plus Jakarta Sans | 1.65 | `0` | Lead paragraphs |
| `--text-sm` | `0.875rem` / `14px` | 400 | Plus Jakarta Sans | 1.5 | `0.005em` | Captions, badges |
| `--text-xs` | `0.75rem` / `12px` | 500 | Plus Jakarta Sans | 1.4 | `0.02em` | Tags, micro-labels |
| `--text-overline` | `0.75rem` / `12px` | 700 | Plus Jakarta Sans | 1.2 | `0.1em` | Section labels (UPPERCASE) |

---

### Spacing Variables

*Density: 5/10 — Standard (balanced for consumer browsing)*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight inline gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, tag padding |
| `--space-md` | `16px` / `1rem` | Standard padding, card inner spacing |
| `--space-lg` | `24px` / `1.5rem` | Section padding, card gaps |
| `--space-xl` | `32px` / `2rem` | Large gaps, bento grid gutters |
| `--space-2xl` | `48px` / `3rem` | Section vertical margins |
| `--space-3xl` | `64px` / `4rem` | Hero section padding |
| `--space-4xl` | `96px` / `6rem` | Major section divisions |

### Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-sm` | `6px` | Badges, tags, small elements |
| `--radius-md` | `12px` | Buttons, inputs |
| `--radius-lg` | `16px` | Cards, containers |
| `--radius-xl` | `24px` | Featured cards, hero elements |
| `--radius-2xl` | `32px` | Modal overlays, hero images |
| `--radius-full` | `9999px` | Pills, avatars |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 3px rgba(27,67,50,0.06)` | Subtle lift |
| `--shadow-md` | `0 4px 12px rgba(27,67,50,0.08)` | Cards, buttons |
| `--shadow-lg` | `0 12px 24px rgba(27,67,50,0.1)` | Elevated cards, dropdowns |
| `--shadow-xl` | `0 24px 48px rgba(27,67,50,0.12)` | Modals, hero featured elements |
| `--shadow-glow-primary` | `0 0 24px rgba(45,106,79,0.3)` | Primary glow effects |
| `--shadow-glow-accent` | `0 0 24px rgba(188,108,37,0.3)` | CTA glow effects |

### Glassmorphism Tokens

| Token | Value | Usage |
|-------|-------|-------|
| `--glass-light` | `background: rgba(255,255,255,0.7); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,0.3)` | Light mode glass panels |
| `--glass-dark` | `background: rgba(13,31,23,0.8); backdrop-filter: blur(16px); border: 1px solid rgba(45,106,79,0.2)` | Dark section glass panels |
| `--glass-card` | `background: rgba(254,250,224,0.6); backdrop-filter: blur(12px); border: 1px solid rgba(221,161,94,0.15)` | Glassmorphic cards over images |

---

## Component Specs

### Buttons

```css
/* Primary CTA Button — Terracotta Accent */
.btn-primary {
  background: linear-gradient(135deg, #BC6C25, #DDA15E);
  color: #FFFFFF;
  padding: 14px 28px;
  border-radius: 12px;
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-weight: 600;
  font-size: 1rem;
  letter-spacing: 0.01em;
  border: none;
  cursor: pointer;
  transition: all 250ms cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 4px 12px rgba(188,108,37,0.25);
}

.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(188,108,37,0.35);
  background: linear-gradient(135deg, #A35B1A, #D4A373);
}

.btn-primary:active {
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(188,108,37,0.2);
}

/* Secondary Button — Forest Emerald Outline */
.btn-secondary {
  background: transparent;
  color: #1B4332;
  border: 2px solid #1B4332;
  padding: 12px 24px;
  border-radius: 12px;
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-weight: 600;
  font-size: 1rem;
  cursor: pointer;
  transition: all 250ms cubic-bezier(0.4, 0, 0.2, 1);
}

.btn-secondary:hover {
  background: #1B4332;
  color: #FEFAE0;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(27,67,50,0.2);
}

/* Ghost Button — Minimal, for tertiary actions */
.btn-ghost {
  background: transparent;
  color: #2D6A4F;
  padding: 12px 24px;
  border: none;
  border-radius: 12px;
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-weight: 500;
  cursor: pointer;
  transition: all 200ms ease;
}

.btn-ghost:hover {
  background: rgba(45,106,79,0.08);
}
```

### Cards — Organic Soft-UI

```css
/* Standard Content Card */
.card {
  background: #FFFFFF;
  border-radius: 16px;
  padding: 24px;
  border: 1px solid rgba(221,161,94,0.12);
  box-shadow: 0 4px 12px rgba(27,67,50,0.06);
  transition: all 300ms cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
}

.card:hover {
  transform: translateY(-4px);
  box-shadow: 0 16px 32px rgba(27,67,50,0.1);
  border-color: rgba(221,161,94,0.25);
}

/* Bento Grid Card — Featured */
.card-bento {
  background: linear-gradient(145deg, rgba(254,250,224,0.8), rgba(255,255,255,0.9));
  border-radius: 24px;
  padding: 32px;
  border: 1px solid rgba(221,161,94,0.1);
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 16px rgba(27,67,50,0.06);
  transition: all 350ms cubic-bezier(0.4, 0, 0.2, 1);
}

.card-bento:hover {
  transform: translateY(-6px) scale(1.01);
  box-shadow: 0 20px 40px rgba(27,67,50,0.12);
}

/* Glass Card — Over imagery */
.card-glass {
  background: rgba(255,255,255,0.7);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-radius: 20px;
  padding: 24px;
  border: 1px solid rgba(255,255,255,0.3);
  box-shadow: 0 8px 32px rgba(27,67,50,0.08);
}

/* Date Variety Card — Product Showcase */
.card-variety {
  background: #FFFFFF;
  border-radius: 20px;
  overflow: hidden;
  border: 1px solid rgba(221,161,94,0.1);
  box-shadow: 0 4px 16px rgba(27,67,50,0.06);
  transition: all 350ms cubic-bezier(0.4, 0, 0.2, 1);
}

.card-variety:hover {
  transform: translateY(-6px);
  box-shadow: 0 20px 40px rgba(27,67,50,0.12);
}

.card-variety .card-image {
  height: 200px;
  object-fit: cover;
  width: 100%;
}

.card-variety .card-content {
  padding: 20px;
}
```

### Inputs

```css
.input {
  padding: 14px 18px;
  border: 1.5px solid #E8D5B7;
  border-radius: 12px;
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-size: 1rem;
  color: #1B1B1B;
  background: #FFFFFF;
  transition: all 250ms ease;
}

.input:focus {
  border-color: #2D6A4F;
  outline: none;
  box-shadow: 0 0 0 4px rgba(45,106,79,0.12);
}

.input::placeholder {
  color: #A89B8C;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(13,31,23,0.6);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.modal {
  background: #FFFFFF;
  border-radius: 24px;
  padding: 36px;
  box-shadow: 0 24px 48px rgba(27,67,50,0.15);
  max-width: 560px;
  width: 92%;
  border: 1px solid rgba(221,161,94,0.1);
}
```

### Badges & Tags

```css
/* Origin Badge */
.badge-origin {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 9999px;
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.badge-origin--local {
  background: rgba(27,67,50,0.1);
  color: #1B4332;
}

.badge-origin--imported {
  background: rgba(188,108,37,0.1);
  color: #BC6C25;
}

/* Quality Grade Badge */
.badge-grade {
  padding: 6px 14px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.875rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.badge-grade--premium {
  background: linear-gradient(135deg, #E9C46A, #D4A373);
  color: #1B1B1B;
}

.badge-grade--standard {
  background: #F5F0E8;
  color: #5C5C5C;
}
```

### Navigation

```css
.nav {
  position: fixed;
  top: 0;
  width: 100%;
  z-index: 50;
  padding: 16px 0;
  transition: all 300ms ease;
}

.nav--scrolled {
  background: rgba(254,250,224,0.85);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid rgba(221,161,94,0.12);
  box-shadow: 0 2px 12px rgba(27,67,50,0.06);
}

.nav-link {
  font-family: 'Plus Jakarta Sans', sans-serif;
  font-weight: 500;
  color: #1B4332;
  text-decoration: none;
  padding: 8px 16px;
  border-radius: 8px;
  transition: all 200ms ease;
  cursor: pointer;
}

.nav-link:hover {
  background: rgba(27,67,50,0.06);
  color: #2D6A4F;
}

.nav-link--active {
  color: #BC6C25;
  font-weight: 600;
}
```

---

## Style Guidelines

**Style:** Organic Soft-UI / Biophilic
**Keywords:** Nature, organic shapes, earthy, sustainable, rounded, flowing, warm, premium, harvest, agricultural heritage, modern technology
**Best For:** Agriculture platforms, organic food brands, farm-to-consumer, sustainability, eco products

**Key Visual Effects:**
- Rounded corners (16-24px) — organic feel, never sharp
- Glassmorphism / layered translucency on hero and featured sections
- Natural flowing SVG shapes as section dividers
- Warm gradient overlays (not linear harsh gradients)
- Subtle grain/texture overlays for organic feel (`opacity: 0.03`)
- Soft parallax on hero imagery

### Page Pattern

**Pattern Name:** Bento Grid + Storytelling Hero

- **Conversion Strategy:** Immersive storytelling hero → scannable bento grid value props → educational journey → interactive demos → trust signals
- **CTA Placement:** Hero section (primary + secondary), end of each major section, sticky bottom bar on mobile
- **Section Order:**
  1. Hero (Storytelling narrative with parallax date orchard imagery)
  2. Bento Grid (Key features: AI Classifier, Marketplace, Tree Digitization)
  3. Date Varieties Gallery (Interactive cards with origin badges)
  4. Economic Impact / GDP Stats (Data callouts with animated counters)
  5. Health & Uses (Tabbed content: Medicinal, Industrial, Niche)
  6. About Us / Team (Mission, problem statement, team cards)
  7. Interactive Demos (AI Classifier mockup, Marketplace preview)
  8. Tree Digitization Flow (Step-by-step infographic)
  9. Project Roadmap (Timeline visualization)
  10. Footer (Contact, links, newsletter signup)

---

## Motion — Framer Motion (Primary Animation Library)

> **Note:** Use Framer Motion (not GSAP) as the primary animation library, per project tech stack requirements. Below are the equivalent Framer Motion patterns.

### Stagger Container Reveal (Hero + Bento Grid)

```tsx
// Parent stagger container
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.2,
    },
  },
};

// Child item animation
const itemVariants = {
  hidden: { opacity: 0, y: 24, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.5,
      ease: [0.25, 0.46, 0.45, 0.94], // Custom organic ease
    },
  },
};
```

### Scroll-Triggered Section Reveal

```tsx
const scrollReveal = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  },
};

// Usage: <motion.div variants={scrollReveal} initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} />
```

### Card Hover (Organic Float)

```tsx
const cardHover = {
  rest: { y: 0, boxShadow: "0 4px 12px rgba(27,67,50,0.06)" },
  hover: {
    y: -6,
    boxShadow: "0 20px 40px rgba(27,67,50,0.12)",
    transition: { duration: 0.35, ease: "easeOut" },
  },
};
```

### Counter Animation (Economic Stats)

```tsx
// Animate numbers counting up for GDP stats
const useAnimatedCounter = (target: number, duration = 2) => {
  // Use framer-motion's useMotionValue + useTransform
  // Trigger on scroll into view
};
```

### Physics-Based Button Press

```tsx
const buttonTap = {
  scale: 0.97,
  transition: { type: "spring", stiffness: 400, damping: 17 },
};
```

**Motion Rules:**
- ✅ Use `viewport={{ once: true }}` for scroll reveals — don't re-animate on scroll back
- ✅ Respect `prefers-reduced-motion` via `<LazyMotion>` and `useReducedMotion()`
- ✅ Keep micro-interactions 150-300ms, section reveals 400-600ms
- ❌ Don't animate layout-shifting properties (width/height) on scroll
- ❌ Don't use aggressive spring bounces on data/informational content

---

## Icon System

**Primary:** Lucide React (`lucide-react`)
**Style:** Stroke-only, 1.5px stroke width, consistent 24px base size

| Token | Size | Usage |
|-------|------|-------|
| `icon-sm` | `16px` | Inline with text, badges |
| `icon-md` | `24px` | Standard UI icons, nav |
| `icon-lg` | `32px` | Feature icons, cards |
| `icon-xl` | `48px` | Hero feature highlights |

**Commonly Used Icons:**
- Navigation: `Menu`, `X`, `ChevronDown`, `ArrowRight`
- Features: `Leaf`, `TreePine`, `Sprout`, `Sun`, `Droplets`
- Commerce: `ShoppingCart`, `Package`, `Truck`, `CreditCard`
- Data: `BarChart3`, `TrendingUp`, `PieChart`, `Activity`
- Tech: `Scan`, `QrCode`, `Cpu`, `Satellite`, `MapPin`
- Actions: `Search`, `Filter`, `Download`, `Share2`, `ExternalLink`

---

## Responsive Breakpoints

| Token | Value | Usage |
|-------|-------|-------|
| `--bp-sm` | `640px` | Mobile landscape |
| `--bp-md` | `768px` | Tablet portrait |
| `--bp-lg` | `1024px` | Tablet landscape / small desktop |
| `--bp-xl` | `1280px` | Desktop |
| `--bp-2xl` | `1440px` | Large desktop |

**Grid System:**
- Mobile: Single column, full-width cards
- Tablet: 2-column bento grid
- Desktop: 3-4 column bento grid with featured 2-span cards
- Max content width: `1280px` with `auto` horizontal margins

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Framework | Next.js (App Router) | SSR, routing, SEO |
| UI Library | React 18+ | Component architecture |
| Styling | Tailwind CSS | Utility-first CSS |
| Components | Shadcn UI | Accessible UI primitives |
| Animation | Framer Motion | Stagger reveals, scroll triggers, physics transitions |
| Icons | Lucide React | Crisp vector icons |
| Fonts | Google Fonts | Playfair Display + Plus Jakarta Sans |

---

## Anti-Patterns (Do NOT Use)

- ❌ **AI purple/pink gradients** — Strictly earthy tones only
- ❌ **Generic sans-serif headings** — Always use Playfair Display for h1-h3
- ❌ **Inter / Arial / Helvetica** as primary fonts
- ❌ **Emojis as icons** — Use Lucide React SVG icons exclusively
- ❌ **Sharp corners** — Minimum border-radius: 6px
- ❌ **Flat, lifeless cards** — Always include shadow depth + hover lift
- ❌ **Instant state changes** — All interactions 150-350ms with easing
- ❌ **Missing cursor:pointer** — All clickable elements must show pointer
- ❌ **Low contrast text** — 4.5:1 minimum contrast ratio (WCAG AA)
- ❌ **Invisible focus states** — Focus rings must be visible (keyboard a11y)
- ❌ **Layout-shifting hovers** — Use transform only, never reflow
- ❌ **Hardcoded colors** — Use CSS variables / Tailwind tokens
- ❌ **Stock photo clichés** — Use generated/original agricultural imagery

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (Lucide React SVGs only)
- [ ] All icons from Lucide React with consistent 1.5px stroke
- [ ] `cursor-pointer` on all interactive elements
- [ ] Hover states with smooth transitions (150-350ms, cubic-bezier easing)
- [ ] Light mode: text contrast ≥ 4.5:1
- [ ] Dark sections: text contrast ≥ 4.5:1
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected in all Framer Motion animations
- [ ] Responsive tested: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbar
- [ ] No horizontal scroll on mobile
- [ ] Playfair Display used for all h1-h3 headings
- [ ] Plus Jakarta Sans used for all body/UI text
- [ ] Earthy color palette consistently applied (no stray blues/purples)
- [ ] Glassmorphism blur effects render correctly cross-browser
- [ ] All images have descriptive alt text
- [ ] Semantic HTML (header, main, section, article, footer)
- [ ] Single `<h1>` per page with proper heading hierarchy
