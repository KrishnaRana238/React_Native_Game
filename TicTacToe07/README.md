This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

## Discord sign-in

The Android app uses Discord OAuth2 Authorization Code with PKCE in the system browser. AppAuth creates the PKCE verifier and validates OAuth `state`. The backend exchanges the single-use code using the Discord client secret, retrieves `/users/@me`, and issues a Firebase custom token for the verified Discord ID. Firebase Auth persists its session in Android Keystore through `react-native-keychain`.

### Discord Developer Portal

Open the application's **OAuth2** settings and configure:

- Client ID: `1578138680760078458`
- Redirect URI: `tictactoe07://oauth/discord` (exact match, including path)
- Scope requested by the app: `identify`
- Put the client secret in `backend/.env` for development and your hosting provider's secret manager in production. Never add it to the React Native project, an app `.env`, or source control.

The redirect URI is registered in Android's manifest; AppAuth opens the authorization page in the system browser and handles the callback. Keep it identical in Discord, `backend/.env`, and `src/config/auth.ts`.

### Firebase and backend setup

1. In your existing Firebase project, enable **Authentication** and create a Firestore database. Put the public Firebase app values in `src/config/firebase.ts` (`apiKey`, `authDomain`, `projectId`, `appId`). Deploy the repository's `firestore.rules` so Discord profiles can be stored: `firebase deploy --only firestore:rules --project YOUR_FIREBASE_PROJECT_ID`.
2. Copy `backend/.env.example` to `backend/.env`. Set the Discord client secret and Firebase project ID, service-account email, and private key. The Firebase service account must be allowed to create Auth users and mint custom tokens. Keep this file and service-account credentials out of Git; `.gitignore` excludes them.
3. Install and start the backend from the repository root:

   ```sh
   npm --prefix backend install
   npm --prefix backend run dev
   ```

4. Android Debug builds use the emulator backend at `http://10.0.2.2:8787`. Release builds default to no backend URL; after deploying the backend behind HTTPS, pass its origin when building the APK: `./gradlew assembleRelease -PauthApiUrl=https://YOUR_BACKEND_HOST`. The Gradle configuration rejects non-HTTPS Release URLs. Store backend secrets in the hosting provider's secret manager. Do not expose the Discord secret or Firebase service-account private key to the mobile app.
5. Rebuild the Android app after the native dependencies and URL scheme are added with `npm run android`.

The backend uses the immutable Discord user ID for the Firebase UID, so repeat sign-in retrieves the same account. Firebase refreshes/restores the session; Sign out clears it and removes the saved local player profile. The guest and Google buttons and Google auth service remain separate from Discord sign-in.

### Verification

- Run `npm run lint` and `npx tsc --noEmit` for the React Native TypeScript project.
- Run `npm --prefix backend run build` for the backend TypeScript build.
- On an Android emulator, independently test Guest, Google, and Discord sign-in; also test first-time and repeat Discord authorization, cancelling the browser, network failure, an invalid/expired code, profile display, app restart/session restoration, and sign-out. Confirm no Discord secret or service-account credential is present in the mobile bundle or Git history.

Discord login will not complete until the existing Firebase app values, deployed HTTPS backend, backend credentials, and matching Discord redirect URI are configured.

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run on Android

With Metro running, open another terminal from the root of your React Native project and build the Android app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

If everything is set up correctly, the app will launch in the Android Emulator or on a connected Android device.

You can also build and run the Android app directly from Android Studio.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `src/App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.
