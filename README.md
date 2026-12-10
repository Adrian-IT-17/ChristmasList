# Our Christmas Wishes

A cozy shared Christmas wishlist for Adrian and Elijah. It is a static HTML/CSS/JavaScript site with Firestore real-time sync, an offline local cache, and no build step.

## 1. Personalise it

Open `script.js` and edit the clearly marked block at the very top:

```js
const APP_SETTINGS = {
  yourName: "Adrian",
  herName: "Elijah",
  passcodes: {
    you: "...",
    her: "...",
  },
  sharedSpaceId: "ae-christmas-7f3c91b2",
};
```

Each configured passcode signs in as its matching person automatically. The current passcodes are intentionally simple; replace them with longer private phrases if privacy matters.

To generate a hash for either personal passcode, open the browser developer console on any page and run:

```js
crypto.subtle.digest("SHA-256", new TextEncoder().encode("a new personal passcode"))
  .then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("")))
```

Copy the printed value into `passcodes.you` for Adrian or `passcodes.her` for Elijah. Each person uses their original phrase, not the hash. Do not change `sharedSpaceId` after wishes have been saved, because it identifies the shared Firestore room.

## 2. Create Firebase and Firestore

1. Go to [Firebase Console](https://console.firebase.google.com/) and choose **Create a project**.
2. Open the project, click the web icon (`</>`) under **Project overview**, and register a web app. Firebase Hosting is not required.
3. Copy the values from the displayed `firebaseConfig` object.
4. In Firebase Console, open **Build → Firestore Database**, choose **Create database**, and select a region near both of you.
5. Start in production mode, then configure the rules below.
6. Paste the config values into `FIREBASE_CONFIG` at the top of `script.js`. Keep the property names as they are.

When Firebase is configured, the app writes each wish to:

`spaces/{sharedSpaceId}/items/{item id}`

It listens to that collection in real time. Firestore’s web persistence plus the app’s own `localStorage` cache makes the latest data appear immediately and remain visible offline. Changes made offline are queued locally and retried when the browser reconnects.

## 3. Firestore security rules

In **Firestore Database → Rules**, publish these rules:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /spaces/{spaceId} {
      allow read, create, update:
        if spaceId == "ae-christmas-7f3c91b2"
        && request.time < timestamp.date(2030, 1, 1);
    }
    match /spaces/{spaceId}/items/{itemId} {
      allow read, create, update, delete:
        if spaceId == "ae-christmas-7f3c91b2"
        && request.time < timestamp.date(2030, 1, 1);
    }
  }
}
```

Keep both space IDs equal to `sharedSpaceId` in `script.js`. Adjust the expiry date periodically. These rules deny every other Firestore path, limit access to your one space, and avoid leaving the whole database in test mode. The top-level space document is only a marker that lets the app distinguish a new room from an intentionally empty wishlist.

### Honest security note

This is a lightweight privacy gate, appropriate for a sentimental low-risk wishlist. The passcodes themselves are not stored, but their hashes, shared space ID, and Firebase configuration are shipped to every browser. A technically skilled person who inspects the site can access that Firestore path. Hashes of short or common passcodes—especially names—can be guessed offline. Firebase API keys are expected to be public; they are not passwords.

For genuinely private or sensitive data, add **Firebase Authentication** (for example, two Google/email accounts) and change the rules to allow only those two Firebase user UIDs. Do not store addresses, payment details, or other sensitive information in this version.

## 4. Run locally

You can double-click `index.html` for local-only use. To run it with the same browser behavior as the deployed site—and whenever Firebase is configured—serve the folder locally:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Without Firebase config, the app automatically uses persistent `localStorage`. Local data survives refreshes and browser restarts, but it cannot sync to another device until Firebase is configured.

## 5. Christmas music

The included track is stored at:

`assets/christmas-music.mp3`

Music starts automatically after a successful sign-in. Most mobile and desktop browsers block audible playback until a user interaction; submitting the passcode normally satisfies that rule. If it does not, the first tap or key press inside the wishlist starts playback automatically. There is no on-page toggle. Use music you own or have permission to publish.

## 6. Deploy free

### GitHub Pages

1. Create a GitHub repository and upload `index.html`, `style.css`, `script.js`, and this README (plus the optional `assets` folder).
2. Open repository **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then save.
4. Open the URL GitHub provides. Add that domain in Firebase Console under **Authentication → Settings → Authorized domains** if you later add Firebase Authentication.

All site assets use relative paths, so the app works both at a user site such as `username.github.io` and a project site such as `username.github.io/christmas-wishlist/`. No build command, routing fallback, or custom base path is needed.

### Netlify

1. Sign in to [Netlify](https://www.netlify.com/).
2. Drag this whole folder onto **Sites**, or connect the GitHub repository.
3. No build command or publish-directory change is needed; the repository root is the site.

## Storage and recovery

- Firestore is the primary shared store once configured. `localStorage` keeps an instant offline copy on each device.
- The glowing ornament reports whether changes are synced, queued locally, or saved only on the current device.
- For recovery beyond the local cache, use Firebase Console’s managed export or backup options if your Firebase plan supports them.

## Files

- `index.html` — semantic app screens, dialog, and controls
- `style.css` — responsive Christmas design and reduced-motion support
- `script.js` — configuration, UI, storage, Firestore sync, and animations
