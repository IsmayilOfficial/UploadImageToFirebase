<div align="center">

<svg width="56" height="56" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="LumaDrop Logo">
  <rect width="32" height="32" rx="9" fill="#7C3AED"/>
  <path d="M16 7.5L23.5 14.5L16 24.5L8.5 14.5L16 7.5Z" stroke="white" stroke-width="1.75" stroke-linejoin="round"/>
  <circle cx="16" cy="15.5" r="2.5" fill="#7DD3FC"/>
</svg>

# LumaDrop

### Your personal image cloud studio.

Fast, dark-first image upload, server-verified validation, and asset management powered by React, TypeScript, Express, and Firebase.

[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-5-11131A?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Storage_%2B_Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-7C3AED?style=flat-square)](https://opensource.org/licenses/MIT)

[Features](#features) · [Screenshots](#visual-showcase) · [Architecture](#architecture-overview) · [Installation](#installation) · [Firebase Setup](#firebase-configuration) · [API](#api-documentation) · [Testing](#testing)

</div>

---

## Introduction

**LumaDrop** is a modern image cloud studio evolved from the legacy `UploadImageToFirebase` project. It replaces a single-button mobile upload form with a responsive, full-featured web dashboard featuring multi-file drag-and-drop uploads, clipboard image pasting, server-side binary signature verification, real-time upload progress tracking, searchable and sortable asset galleries, detailed inspection modals, and genuine **Firebase Storage + Firestore + Google Auth** integration alongside a transparent **Local Studio Server** development mode.

---

## Visual Showcase

### Studio Overview

Real-time storage metrics, quick drag-and-drop upload zone, and recent library assets in the dark-first studio workspace.

![LumaDrop Studio Overview](docs/screenshots/dashboard.png)

### Upload Workspace & Live Queue Progress

Multi-file drag-and-drop, file browsing, and clipboard paste (`Ctrl+V` / `Cmd+V`) with real-time per-file progress bars, server validation feedback, and retry controls.

| Empty Upload Workspace | Active Queue & Validation Feedback |
| :---: | :---: |
| ![Upload Workspace](docs/screenshots/upload-workspace.png) | ![Upload Progress Queue](docs/screenshots/upload-progress.png) |

### Image Library & Asset Inspection Modal

Filterable Grid/List gallery views and a full-resolution preview modal displaying dimensions, format, file size, upload timestamp, inline renaming, URL copying, downloading, and confirmation-guarded deletion.

| Responsive Image Gallery | Image Details & Preview Modal |
| :---: | :---: |
| ![Image Gallery](docs/screenshots/image-gallery.png) | ![Image Preview Modal](docs/screenshots/image-preview.png) |

### Mobile Experience

Adaptive drawer navigation, stacked KPI metrics, and touch-friendly upload controls verified at `390×844` with zero horizontal overflow.

<div align="center">
  <img src="docs/screenshots/mobile-dashboard.png" alt="LumaDrop Mobile Dashboard" width="320" />
</div>

---

## Features

| Area | Capabilities |
| :--- | :--- |
| **Upload Workspace** | Multi-file drag-and-drop, click-to-browse, clipboard paste (`Ctrl+V`/`Cmd+V`), optional WebP compression & max-dimension resizing, target album/tag assignment, per-file progress bars, retry on failure, and object URL cleanup |
| **Server Security Validation** | Validates MIME types (`JPEG`, `PNG`, `WebP`, `GIF`, `AVIF`), 10 MB size limit, sanitized filenames, albums, tags, and binary magic-byte headers on the Express server |
| **Image Library & Batch Tools** | Responsive Grid and List layouts, album & clickable `#tag` filters, multi-select bulk bar (`Move to Album`, `Add Tags`, `Export ZIP`, `Delete`), live search, sorting, favorites, recent uploads, and skeletons |
| **Asset Preview & Embeds** | High-resolution modal stage, pixel dimensions (`W × H`), inline filename/album/tag editing, one-click `URL`, `Markdown`, `HTML`, and `JSON` embed snippets, download, favorite toggle, and confirmation-guarded deletion |
| **Firebase Cloud Integration** | Google Sign-In (`signInWithPopup`), `uploadBytesResumable` progress to Firebase Storage, Firestore real-time metadata sync (`onSnapshot`), and hardened `firestore.rules` + `storage.rules` |
| **Local Studio Server Mode** | Clearly labeled Express backend mode (`/api/images/*`) for local development and verification without misrepresenting local storage as Firebase Cloud |
| **Theme & Accessibility** | Dark-first graphite & electric violet palette with Light mode toggle, `tabular-nums` alignment, keyboard shortcuts (`Escape`), and `prefers-reduced-motion` support |

---

## Architecture Overview

LumaDrop separates UI presentation (`src/components`, `src/features`), cloud/local transport logic (`src/services/imageService.ts`), Firebase SDK bindings (`src/lib/firebase.ts`), and server-side validation/persistence (`server.ts`, `src/server/`).

```mermaid
flowchart LR
    U[Browser Client<br/>React 19 + Vite + Tailwind v4] -->|1. Validate MIME, Size & Magic Bytes| V[Express Server<br/>POST /api/images/validate]
    U -->|Local Studio Mode: XHR Binary Stream| L[Express Upload API<br/>POST /api/images/upload]
    L --> VS[Server Validation<br/>src/server/validation.ts]
    VS --> LS[(Local Studio Store<br/>/tmp/lumadrop-studio-store)]

    U -->|Cloud Mode: Google Auth| FA[Firebase Authentication<br/>Google Sign-In]
    U -->|Cloud Mode: Resumable Upload| FS[Firebase Storage<br/>Images/uid/imageId.ext]
    FS -->|Download URL| FD[Cloud Firestore<br/>images/ & users/]
    FD -->|onSnapshot Real-Time Sync| U
```

### Honest Storage Mode Behavior

- **Firebase Cloud Mode** (active when signed in with Google): Client validates file headers via `/api/images/validate`, uploads directly to Firebase Storage via `uploadBytesResumable`, and stores metadata in Firestore (`images/{imageId}`). Errors (such as missing Storage bucket initialization or unauthenticated requests) are surfaced explicitly—uploads never silently fall back to local memory while claiming a cloud upload occurred.
- **Local Studio Server Mode** (default prior to Google Sign-In, or selectable in Settings): Uploads binary payloads via `XMLHttpRequest` to Express (`POST /api/images/upload`), verifies magic bytes, persists files on the server, and computes real dashboard statistics from stored assets.

---

## Project Folder Structure

```text
.
├── docs/
│   └── screenshots/              # Verified browser screenshots used in README
├── src/
│   ├── assets/images/            # Studio avatar and sample photography assets
│   ├── components/               # Shared UI shell (Sidebar, Header, ConfirmDialog, Toasts, ErrorBoundary)
│   ├── features/
│   │   ├── dashboard/            # StatsGrid (real backend/Firestore metrics)
│   │   ├── gallery/              # ImageGallery (grid/list) & ImagePreviewModal
│   │   ├── settings/             # Storage destination switcher & Firebase status panel
│   │   ├── tags/                 # Tag Manager (global rename, merge, delete across library)
│   │   └── upload/               # UploadWorkspace (dropzone, paste, queue, progress, retry)
│   ├── lib/
│   │   ├── firebase.ts           # Firebase App, Auth, Firestore, Storage & error handling
│   │   ├── format.ts             # Byte size, date, and format label helpers
│   │   ├── imageOptimizer.ts     # Client-side WebP conversion & max-dimension resize
│   │   └── zip.ts                # Zero-dependency ZIP archive builder with CRC-32
│   ├── server/
│   │   ├── store.ts              # Path-confined disk-backed Local Studio store
│   │   └── validation.ts         # MIME, 10 MB size, filename, and magic-byte verification
│   ├── services/
│   │   └── imageService.ts       # Unified upload, validation, rename, favorite, delete operations
│   ├── types/
│   │   └── image.ts              # Shared TypeScript domain interfaces
│   ├── App.tsx                   # Application state, routing, and real-time listeners
│   ├── index.css                 # Tailwind v4 custom dark variant & reduced-motion rules
│   └── main.tsx                  # React root entry point
├── tests/
│   └── validation.test.ts        # Automated Node.js test suite for upload validation
├── .env.example                  # Client environment variable template
├── eslint.config.js              # ESLint config for Firestore security rules auditing
├── firebase-applet-config.json   # Provisioned Firebase web configuration
├── firebase-blueprint.json       # Firestore entity & collection schema blueprint
├── firestore.rules               # Hardened Firestore security rules (deployed)
├── security_spec.md              # Security invariants & adversarial test matrix
├── storage.rules                 # Owner-scoped Firebase Storage security rules
├── server.ts                     # Express + Vite middleware server on port 3000
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js 22, Express 5, TypeScript (`tsx` in dev)
- **Cloud Services**: Firebase SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`, `firebase/storage`)
- **Tooling & Quality**: TypeScript (`tsc --noEmit`), Node Test Runner (`tsx --test`), `@firebase/eslint-plugin-security-rules`, Playwright Core

---

## Installation

### Prerequisites

- **Node.js** `>= 22.0.0`
- **npm** `>= 10.0.0`

### Steps

```bash
git clone https://github.com/IsmayilOfficial/UploadImageToFirebase.git
cd UploadImageToFirebase
npm install
```

---

## Development

Start the unified Express + Vite development server on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Firebase Configuration

LumaDrop reads Firebase configuration from `firebase-applet-config.json` (or `VITE_FIREBASE_*` environment variables when provided).

### 1. Environment Variables

Copy `.env.example` to `.env` if you want to supply your own Firebase web app credentials:

```bash
cp .env.example .env
```

```env
VITE_FIREBASE_API_KEY=your_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_DATABASE_ID=(default)
VITE_FIREBASE_APP_ID=your_web_app_id
```

> Never commit `.env` or private service account JSON files. Public Firebase web config values are safe for browser use only when protected by deployed security rules.

### 2. Enable Services in Firebase Console

1. **Authentication**: Enable the **Google** sign-in provider under *Authentication → Sign-in method* and add your app domain to *Authorized domains*.
2. **Cloud Firestore**: Create a Firestore database and deploy `firestore.rules`.
3. **Firebase Storage**: Initialize Storage in the Firebase Console (`your-project.firebasestorage.app`) and deploy `storage.rules`:

```bash
firebase deploy --only firestore:rules,storage
```

### 3. Security Rules Overview

- **`firestore.rules`**: Default-deny catch-all, verified-email auth gate (`request.auth.token.email_verified == true`), strict field allowlists (`hasAll` / `hasOnly`), MIME/size/ID pattern validation, server timestamp enforcement (`request.time`), immutable ownership fields, and owner-scoped list queries (`resource.data.ownerId == request.auth.uid`).
- **`storage.rules`**: Scopes object reads, creates (max 10 MB, image MIME types only), and deletes strictly to `/Images/{userId}/**` where `request.auth.uid == userId`.

---

## Build & Deployment

Build the production frontend bundle (`dist/`) and run the Express server in production mode:

```bash
npm run build
NODE_ENV=production npm start
```

The server listens on `0.0.0.0:3000`, serving the compiled SPA from `dist/` alongside `/api/*` endpoints.

---

## API Documentation

All API endpoints are served by `server.ts` on port `3000`:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server status, Firebase config presence, max file size, and allowed MIME types |
| `POST` | `/api/images/validate` | Server-side validation of MIME type, size (`<= 10 MB`), filename, and 64-byte magic header |
| `POST` | `/api/images/upload` | Accepts raw binary (`application/octet-stream` with `X-File-Mime`, `X-File-Name`) or JSON (`dataBase64`, `mimeType`, `filename`), validates magic bytes, stores asset, and returns `{ image, stats }` |
| `GET` | `/api/images` | Lists stored Local Studio images and computed statistics (`totalImages`, `totalStorageBytes`, `recentUploadsCount`, `successfulUploadsCount`) |
| `GET` | `/api/images/:id/file` | Streams image bytes with `X-Content-Type-Options: nosniff`; pass `?download=1` for `Content-Disposition: attachment` |
| `PATCH` | `/api/images/:id` | Updates `isFavorite`, sanitized `filename`, `album`, or `tags` |
| `POST` | `/api/images/batch` | Runs bulk `set-album`, `add-tags`, `favorite`, or `delete` across up to 100 IDs |
| `POST` | `/api/tags/manage` | Renames, merges, or deletes a tag globally across all stored Local Studio assets |
| `DELETE` | `/api/images/:id` | Removes image metadata and file from disk |

---

## Testing

Run all automated checks locally:

```bash
# 1. Server validation, sanitization & ZIP archive unit tests (9 tests)
npm test

# 2. TypeScript strict type-checking
npm run lint

# 3. Firestore security rules audit via ESLint
npx eslint firestore.rules

# 4. Production build check
npm run build
```

### Verification Scope

- **Verified locally**: TypeScript compilation, Vite production build, 9 unit tests (magic-byte spoofing rejection, MIME mismatch rejection, >10 MB payload rejection, path-traversal filename/album/tag sanitization, and IEEE 802.3 CRC-32 ZIP archive creation), ESLint audit of `firestore.rules`, deployment of `firestore.rules`, and live headless Chromium verification of WebP optimization, album/tag organization, multi-select bulk actions, ZIP export, Markdown/HTML/JSON snippets, and mobile responsiveness.
- **Requires live user browser sign-in & Firebase Console Storage activation**: End-to-end Google Sign-In popup flow and live Firebase Storage bucket writes depend on interactive Google OAuth in a browser session and an active Storage bucket with `storage.rules` deployed.

---

## Troubleshooting

| Issue | Resolution |
| :--- | :--- |
| **Spoofed or invalid image rejected (`415`)** | LumaDrop inspects the binary file signature on the server. Ensure the file is a genuine JPEG, PNG, WebP, GIF, or AVIF image whose extension/MIME matches its content. |
| **Firebase Cloud upload returns `storage/unauthorized`** | Verify you are signed in with Google and that `storage.rules` has been deployed to your Firebase Storage bucket. |
| **Google Sign-In popup blocked in embedded preview** | Allow popups for the app origin or test in a standalone browser tab. |
| **Server uploads reset on container wipe** | Local Studio Server stores files in `/tmp/lumadrop-studio-store` for ephemeral development; switch to **Firebase Cloud** mode in Settings for persistent cloud storage. |

---

## Roadmap

- [x] Multi-image batch ZIP export from the library toolbar
- [x] Folder / album tagging and custom collection organization
- [x] Client-side WebP compression & resize presets before upload
- [ ] Automated Firestore rules emulator test execution in CI

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep TypeScript strict (`npm run lint`) and unit tests passing (`npm test`).
3. Audit any Firestore rule changes with `npx eslint firestore.rules`.
4. Open a pull request describing your changes and verification steps.

---

## License

Licensed under the [MIT License](https://opensource.org/licenses/MIT).