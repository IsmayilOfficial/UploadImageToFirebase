# Upload image

Web migration of the Android `UploadImageToFirebase` application, built with React, Vite, Tailwind CSS, and Express.

## Features

- Pick an image from your device using the **CHOOSE UPLOAD** button
- Preview the selected image immediately in the app
- Upload the image to the server's `Images/` storage endpoint (`POST /api/images/upload`) with a confirmation toast

## Development

```bash
npm install
npm run dev
```

The server listens on `http://0.0.0.0:3000`.