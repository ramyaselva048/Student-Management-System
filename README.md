# Student Management System

A responsive Student Management System admin dashboard built with pure HTML, CSS, and vanilla JavaScript connected to **Firebase Realtime Database** using the Firebase Modular SDK.

## Project Files

- `index.html` — Semantic dashboard layout, modals, and views.
- `style.css` — Responsive design system with desktop table and mobile card layouts.
- `firebase-config.js` — Firebase Modular SDK initialization and Realtime Database reference.
- `script.js` — Real-time synchronization (`onValue`), CRUD operations (`push`, `set`, `update`, `remove`), search/filtering, validation, and CSV export.

## Firebase Setup Instructions

1. **Create a Firebase Project**
   - Visit the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
   - Enter a project name and finish the setup steps.

2. **Enable Realtime Database**
   - In the left menu, open **Build → Realtime Database** and click **Create Database**.
   - Select your region and choose **Start in test mode** for development (or configure security rules for production).

3. **Register a Web App & Copy Credentials**
   - Go to **Project Settings** (gear icon) → **General** → **Your apps**.
   - Click the Web icon (`</>`), register your app, and copy the `firebaseConfig` object.
   - Verify that `databaseURL` is present (e.g., `https://your-project-id-default-rtdb.firebaseio.com`).

4. **Add Configuration to `firebase-config.js`**
   - Open `firebase-config.js` and replace the placeholder strings inside `export const firebaseConfig = { ... }` with your project's credentials.
   - Save the file and reload the application.
