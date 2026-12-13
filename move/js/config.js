// App configuration. The OAuth client ID is not a secret: it only identifies
// the app to Google, and Google only accepts it from the origins you list in
// the Google Cloud console. See move/SETUP.md.
export const CONFIG = {
  CLIENT_ID: '542065499977-2iv0t8nrssavkfc79rm55670m2vt98ut.apps.googleusercontent.com',

  SCOPES: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/spreadsheets',
    // Full Drive access so both of you can open the shared planner and upload
    // into the shared folder, which the narrower drive.file scope does not allow.
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/gmail.readonly',
  ],

  // Sign in by sending the page to Google and back, instead of a popup. This
  // lets the app renew an expired session by itself when you open it, so you
  // don't have to sign in every time. It needs the app's address,
  // https://raemone.github.io/move/, under "Authorized redirect URIs" in the
  // OAuth client (see SETUP.md). Set to false to use Google's popup instead.
  REDIRECT_SIGNIN: true,

  SHEET_TITLE: 'Move to France — Planner',
  ROOT_FOLDER: 'Move to France',
  DOCS_FOLDER: 'Documents',
};

export const isConfigured = () => !CONFIG.CLIENT_ID.startsWith('YOUR_CLIENT_ID');
