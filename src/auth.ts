import {
  auth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  type AuthError,
  type User,
} from './firebase';

type AuthMode = 'signin' | 'signup';

declare global {
  interface Window {
    render?: () => void;
    go?: (view: string) => void;
    toggleNav?: (open?: boolean) => void;
    showLanding?: () => void;
    maybeLanding?: () => void;
    ezLanding?: {
      open: () => void;
      close: () => void;
      seen: () => boolean;
    };
    ezExitDemo?: () => void;
    __ezAuthUser?: User | null;
    __ezAuthReady?: boolean;
    __ezAuthWait?: Promise<User | null>;
    __ezAuthResolve?: (user: User | null) => void;
    ezAuth?: {
      openAuth: (mode?: AuthMode) => void;
      closeAuth: () => void;
      logout: () => Promise<void>;
      isSignedIn: () => boolean;
    };
  }
}

let currentUser: User | null = null;
let currentMode: AuthMode = 'signin';
let isSubmitting = false;
let isAuthFlowRunning = false;
let pendingVerificationEmail = '';

const LOGOUT_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

const GOOGLE_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24z"/><path fill="#FBBC05" d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.36s.37 2.91 1.01 4.19l4.01-3.14z" transform="translate(0 1.31)"/><path fill="#EA4335" d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.83l4.01 3.14C6 6.94 8.75 4.75 12 4.75z"/></svg>';

function ensureAuthStyles(): void {
  if (document.getElementById('ez-auth-css')) return;
  const style = document.createElement('style');
  style.id = 'ez-auth-css';
  style.textContent = `
    #ez-auth {
      position: fixed;
      inset: 0;
      z-index: 260;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 20px;
      overflow-y: auto;
      font-family: 'Plus Jakarta Sans', 'DM Sans', system-ui, -apple-system, sans-serif;
      background:
        radial-gradient(880px 440px at 50% -8%, color-mix(in srgb, var(--primary) 13%, transparent), transparent 70%),
        var(--bg);
      color: var(--text);
      -webkit-font-smoothing: antialiased;
    }
    #ez-auth[hidden] {
      display: none !important;
    }
    body.auth-open #bbar,
    body.auth-open #sv,
    body.auth-open #scta,
    body.auth-open #ezi,
    body.auth-open #ezr,
    body.auth-open #ezg,
    body.auth-open #ncb,
    body.auth-open #eye,
    body.auth-open #rp,
    body.auth-open #qs {
      display: none !important;
    }
    .ez-auth-wrap {
      width: 100%;
      max-width: 416px;
      margin: auto;
    }
    .ez-auth-brand {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      font: 700 20px/1.2 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      letter-spacing: -0.025em;
      margin-bottom: 22px;
    }
    .ez-auth-card {
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--text) 11%, var(--bg));
      border-radius: 16px;
      padding: 28px;
      box-shadow:
        inset 0 1px 0 color-mix(in srgb, #fff 5%, transparent),
        0 24px 64px -20px color-mix(in srgb, #000 55%, transparent);
    }
    .ez-auth-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 4px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--bg) 82%, var(--card));
      border: 1px solid var(--line);
      margin-bottom: 22px;
    }
    .ez-auth-tabs button {
      background: transparent;
      color: var(--muted);
      border: 0;
      border-radius: 7px;
      padding: 8px 12px;
      min-height: 36px;
      font-weight: 600;
      font-size: 13.5px;
      letter-spacing: -0.005em;
      box-shadow: none !important;
      transition: background-color 0.16s ease, color 0.16s ease;
    }
    .ez-auth-tabs button:hover:not(.on) {
      color: var(--text);
      filter: none;
    }
    .ez-auth-tabs button.on {
      background: var(--primary);
      color: var(--onp, #fff);
    }
    .ez-auth-card h2 {
      margin: 0 0 6px;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.2;
    }
    .ez-auth-sub {
      margin: 0 0 22px;
      color: var(--muted);
      font-size: 13.5px;
      line-height: 1.5;
    }
    .ez-auth-field {
      margin-bottom: 16px;
    }
    .ez-auth-field label {
      display: block;
      font-size: 12.5px;
      font-weight: 600;
      color: color-mix(in srgb, var(--text) 78%, var(--bg));
      margin-bottom: 6px;
    }
    .ez-auth-field input {
      width: 100%;
      min-height: 44px;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid var(--line);
      background: color-mix(in srgb, var(--bg) 85%, var(--card));
      color: var(--text);
      font: inherit;
      font-size: 14.5px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .ez-auth-field input:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 20%, transparent);
    }
    .ez-auth-err {
      margin: 0 0 16px;
      padding: 11px 14px;
      border-radius: 10px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--loss);
      background: color-mix(in srgb, var(--loss) 10%, var(--card));
      border: 1px solid color-mix(in srgb, var(--loss) 35%, var(--line));
    }
    .ez-auth-err[hidden] {
      display: none !important;
    }
    #ez-auth-submit {
      width: 100%;
      padding: 11px 16px;
      min-height: 44px;
      border-radius: 10px;
      font-size: 14.5px;
      font-weight: 600;
      letter-spacing: -0.005em;
    }
    .ez-auth-or {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 18px 0;
      color: var(--muted);
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .ez-auth-or::before,
    .ez-auth-or::after {
      content: '';
      flex: 1;
      height: 1px;
      background: var(--line);
    }
    #ez-auth-google {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 10px 16px;
      min-height: 44px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--bg) 70%, var(--card));
      color: var(--text);
      border: 1px solid var(--line);
      font-size: 14px;
      font-weight: 600;
      box-shadow: none !important;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    #ez-auth-google:hover:not(:disabled) {
      border-color: color-mix(in srgb, var(--text) 28%, var(--line));
      background: color-mix(in srgb, var(--text) 6%, var(--card));
      filter: none;
    }
    .ez-auth-foot {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      color: var(--muted);
    }
    .ez-auth-link {
      background: none !important;
      border: 0 !important;
      box-shadow: none !important;
      padding: 2px 6px !important;
      min-height: 0 !important;
      color: var(--primary);
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .ez-auth-link:hover {
      text-decoration: underline;
      filter: none !important;
    }
    .ez-auth-link-muted {
      color: var(--muted);
      font-weight: 500;
    }
    .ez-verify-panel[hidden],
    .ez-main-panel[hidden] {
      display: none !important;
    }
    .ez-verify-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--primary) 13%, var(--bg));
      border: 1px solid color-mix(in srgb, var(--primary) 30%, var(--line));
      color: var(--primary);
      margin-bottom: 16px;
    }
    .ez-verify-badge svg {
      width: 22px;
      height: 22px;
    }
    .ez-verify-msg {
      margin: 8px 0 22px;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
    #ez-verify-login {
      width: 100%;
      padding: 11px 16px;
      min-height: 44px;
      border-radius: 10px;
      font-size: 14.5px;
      font-weight: 600;
    }
    .ez-nav-logout-sep {
      height: 1px;
      background: var(--line);
      margin: 8px 8px 6px;
    }
    #ez-logout,
    #ez-signin-nav {
      color: var(--muted);
    }
    #ez-logout:hover {
      color: var(--loss);
      background: color-mix(in srgb, var(--loss) 9%, transparent);
    }
    #ez-signin-nav:hover {
      color: var(--primary);
      background: color-mix(in srgb, var(--primary) 10%, transparent);
    }
    body.nc #ez-logout,
    body.nc #ez-signin-nav {
      font-size: 0;
      gap: 0;
      justify-content: center;
      padding: 8px 0;
    }
    body.nc #ez-logout > span:not(.ic),
    body.nc #ez-signin-nav > span:not(.ic) {
      display: none;
    }
    @media (max-width: 480px) {
      .ez-auth-card {
        padding: 22px 20px;
      }
    }
  `;
  document.head.appendChild(style);
}

function buildAuthModal(): HTMLElement {
  const existing = document.getElementById('ez-auth');
  if (existing) return existing;

  ensureAuthStyles();

  const overlay = document.createElement('div');
  overlay.id = 'ez-auth';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'ez-auth-title');

  const wrap = document.createElement('div');
  wrap.className = 'ez-auth-wrap';

  const brand = document.createElement('div');
  brand.className = 'ez-auth-brand';
  const logo = document.createElement('span');
  logo.className = 'logo';
  logo.setAttribute('aria-hidden', 'true');
  const brandText = document.createElement('span');
  brandText.textContent = 'EzTrader';
  brand.append(logo, brandText);

  const card = document.createElement('div');
  card.className = 'ez-auth-card';

  const mainPanel = document.createElement('div');
  mainPanel.id = 'ez-auth-main-panel';
  mainPanel.className = 'ez-main-panel';

  const tabs = document.createElement('div');
  tabs.className = 'ez-auth-tabs';
  tabs.setAttribute('role', 'tablist');

  const tabSignIn = document.createElement('button');
  tabSignIn.type = 'button';
  tabSignIn.id = 'ez-tab-signin';
  tabSignIn.setAttribute('role', 'tab');
  tabSignIn.textContent = 'Sign in';

  const tabSignUp = document.createElement('button');
  tabSignUp.type = 'button';
  tabSignUp.id = 'ez-tab-signup';
  tabSignUp.setAttribute('role', 'tab');
  tabSignUp.textContent = 'Sign up';

  tabs.append(tabSignIn, tabSignUp);

  const title = document.createElement('h2');
  title.id = 'ez-auth-title';

  const subtitle = document.createElement('p');
  subtitle.className = 'ez-auth-sub';
  subtitle.id = 'ez-auth-sub';

  const form = document.createElement('form');
  form.id = 'ez-auth-form';
  form.noValidate = true;

  const emailField = document.createElement('div');
  emailField.className = 'ez-auth-field';
  const emailLabel = document.createElement('label');
  emailLabel.htmlFor = 'ez-auth-email';
  emailLabel.textContent = 'Email';
  const emailInput = document.createElement('input');
  emailInput.id = 'ez-auth-email';
  emailInput.type = 'email';
  emailInput.autocomplete = 'email';
  emailInput.placeholder = 'you@example.com';
  emailInput.required = true;
  emailField.append(emailLabel, emailInput);

  const passField = document.createElement('div');
  passField.className = 'ez-auth-field';
  const passLabel = document.createElement('label');
  passLabel.htmlFor = 'ez-auth-pass';
  passLabel.textContent = 'Password';
  const passInput = document.createElement('input');
  passInput.id = 'ez-auth-pass';
  passInput.type = 'password';
  passInput.autocomplete = 'current-password';
  passInput.placeholder = 'Password';
  passInput.required = true;
  passField.append(passLabel, passInput);

  const errBox = document.createElement('div');
  errBox.id = 'ez-auth-err';
  errBox.className = 'ez-auth-err';
  errBox.setAttribute('role', 'alert');
  errBox.hidden = true;

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.id = 'ez-auth-submit';

  form.append(emailField, passField, errBox, submitBtn);

  const orDivider = document.createElement('div');
  orDivider.className = 'ez-auth-or';
  orDivider.textContent = 'or';

  const googleBtn = document.createElement('button');
  googleBtn.type = 'button';
  googleBtn.id = 'ez-auth-google';
  const googleIconWrap = document.createElement('span');
  googleIconWrap.style.display = 'inline-flex';
  googleIconWrap.innerHTML = GOOGLE_ICON;
  const googleLabel = document.createElement('span');
  googleLabel.id = 'ez-auth-google-label';
  googleLabel.textContent = 'Continue with Google';
  googleBtn.append(googleIconWrap, googleLabel);

  const foot = document.createElement('div');
  foot.className = 'ez-auth-foot';

  const switchRow = document.createElement('div');
  const switchPrompt = document.createElement('span');
  switchPrompt.id = 'ez-auth-switch-text';
  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.id = 'ez-auth-switch-btn';
  switchBtn.className = 'ez-auth-link';
  switchRow.append(switchPrompt, switchBtn);

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.id = 'ez-auth-back';
  backBtn.className = 'ez-auth-link ez-auth-link-muted';
  backBtn.textContent = '← Back to welcome';

  foot.append(switchRow, backBtn);
  mainPanel.append(tabs, title, subtitle, form, orDivider, googleBtn, foot);

  const verifyPanel = document.createElement('div');
  verifyPanel.id = 'ez-auth-verify-panel';
  verifyPanel.className = 'ez-verify-panel';
  verifyPanel.hidden = true;

  const verifyBadge = document.createElement('div');
  verifyBadge.className = 'ez-verify-badge';
  verifyBadge.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 7l9 6 9-6"/></svg>';

  const verifyTitle = document.createElement('h2');
  verifyTitle.id = 'ez-verify-title';
  verifyTitle.textContent = 'Verify your email';

  const verifyMsg = document.createElement('p');
  verifyMsg.id = 'ez-verify-msg';
  verifyMsg.className = 'ez-verify-msg';

  const verifyLoginBtn = document.createElement('button');
  verifyLoginBtn.type = 'button';
  verifyLoginBtn.id = 'ez-verify-login';
  verifyLoginBtn.textContent = 'Login';

  const verifyFoot = document.createElement('div');
  verifyFoot.className = 'ez-auth-foot';
  const verifyBackBtn = document.createElement('button');
  verifyBackBtn.type = 'button';
  verifyBackBtn.id = 'ez-verify-back';
  verifyBackBtn.className = 'ez-auth-link ez-auth-link-muted';
  verifyBackBtn.textContent = '← Back to welcome';
  verifyFoot.appendChild(verifyBackBtn);

  verifyPanel.append(verifyBadge, verifyTitle, verifyMsg, verifyLoginBtn, verifyFoot);

  card.append(mainPanel, verifyPanel);
  wrap.append(brand, card);
  overlay.appendChild(wrap);
  document.body.appendChild(overlay);

  tabSignIn.addEventListener('click', () => setMode('signin'));
  tabSignUp.addEventListener('click', () => setMode('signup'));
  switchBtn.addEventListener('click', () =>
    setMode(currentMode === 'signin' ? 'signup' : 'signin')
  );
  backBtn.addEventListener('click', () => {
    closeAuth();
    window.showLanding?.();
  });

  verifyLoginBtn.addEventListener('click', () => {
    openAuth('signin');
    if (pendingVerificationEmail) {
      emailInput.value = pendingVerificationEmail;
      setTimeout(() => {
        passInput.focus();
      }, 20);
    }
  });

  verifyBackBtn.addEventListener('click', () => {
    closeAuth();
    window.showLanding?.();
  });

  emailInput.addEventListener('input', () => clearError());
  passInput.addEventListener('input', () => clearError());

  googleBtn.addEventListener('click', async () => {
    if (isSubmitting) return;

    setSubmitting(true, 'google');
    isAuthFlowRunning = true;
    clearError();

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const signedInUser = auth.currentUser || cred.user;

      if (!signedInUser.emailVerified) {
        const userEmail = signedInUser.email || '';
        await signOut(auth).catch(() => undefined);
        currentUser = null;
        window.__ezAuthUser = null;
        syncLogoutButton();
        isAuthFlowRunning = false;
        showVerificationScreen(userEmail);
        return;
      }

      currentUser = signedInUser;
      window.__ezAuthUser = signedInUser;
      passInput.value = '';
      isAuthFlowRunning = false;
      onAuthSuccess();
    } catch (error) {
      isAuthFlowRunning = false;
      const code = (error as AuthError)?.code || '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        clearError();
      } else if (code === 'auth/popup-blocked') {
        showError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else if (code === 'auth/account-exists-with-different-credential') {
        showError('An account already exists with this email using a different sign-in method.');
      } else if (code === 'auth/operation-not-allowed') {
        showError('Google sign-in is not enabled in Firebase Authentication.');
      } else if (code === 'auth/unauthorized-domain') {
        showError('This domain is not authorized in Firebase Authentication.');
      } else if (code === 'auth/network-request-failed') {
        showError('Network error. Please check your connection.');
      } else {
        showError('Could not sign in with Google. Please try again.');
      }
    } finally {
      isAuthFlowRunning = false;
      setSubmitting(false);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const email = emailInput.value.trim();
    const password = passInput.value;

    if (!email || !password) {
      showError(
        currentMode === 'signin'
          ? 'Email or password is incorrect'
          : 'Please enter an email and password.'
      );
      return;
    }

    setSubmitting(true);
    isAuthFlowRunning = true;
    clearError();

    try {
      if (currentMode === 'signin') {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        await cred.user.reload().catch(() => undefined);
        const signedInUser = auth.currentUser || cred.user;

        if (!signedInUser.emailVerified) {
          const userEmail = signedInUser.email || email;
          passInput.value = '';
          await signOut(auth).catch(() => undefined);
          currentUser = null;
          window.__ezAuthUser = null;
          syncLogoutButton();
          isAuthFlowRunning = false;
          showVerificationScreen(userEmail);
          return;
        }

        currentUser = signedInUser;
        window.__ezAuthUser = signedInUser;
        passInput.value = '';
        isAuthFlowRunning = false;
        onAuthSuccess();
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        const userEmail = cred.user.email || email;

        try {
          await sendEmailVerification(cred.user);
        } finally {
          await signOut(auth).catch(() => undefined);
          currentUser = null;
          window.__ezAuthUser = null;
          syncLogoutButton();
        }

        passInput.value = '';
        isAuthFlowRunning = false;
        showVerificationScreen(userEmail);
      }
    } catch (error) {
      isAuthFlowRunning = false;
      const code = (error as AuthError)?.code || '';
      if (currentMode === 'signin') {
        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found' ||
          code === 'auth/invalid-email'
        ) {
          showError('Email or password is incorrect');
        } else if (code === 'auth/too-many-requests') {
          showError('Too many failed attempts. Please try again later.');
        } else if (code === 'auth/network-request-failed') {
          showError('Network error. Please check your connection.');
        } else {
          showError('Email or password is incorrect');
        }
      } else {
        if (code === 'auth/email-already-in-use') {
          showError('User already exists. Please sign in');
        } else if (code === 'auth/invalid-email') {
          showError('Please enter a valid email address.');
        } else if (code === 'auth/weak-password') {
          showError('Password must be at least 6 characters.');
        } else if (code === 'auth/too-many-requests') {
          showError('Too many attempts. Please try again later.');
        } else if (code === 'auth/network-request-failed') {
          showError('Network error. Please check your connection.');
        } else {
          showError('Could not create account. Please try again.');
        }
      }
    } finally {
      isAuthFlowRunning = false;
      setSubmitting(false);
    }
  });

  syncModeUI();
  return overlay;
}

function setSubmitting(loading: boolean, source: 'email' | 'google' = 'email'): void {
  isSubmitting = loading;
  const btn = document.getElementById('ez-auth-submit') as HTMLButtonElement | null;
  const googleBtn = document.getElementById('ez-auth-google') as HTMLButtonElement | null;
  const googleLabel = document.getElementById('ez-auth-google-label');

  if (btn) {
    btn.disabled = loading;
    if (loading && source === 'email') {
      btn.textContent = currentMode === 'signin' ? 'Signing in…' : 'Creating account…';
    } else {
      btn.textContent = currentMode === 'signin' ? 'Sign in' : 'Create account';
    }
  }

  if (googleBtn) {
    googleBtn.disabled = loading;
  }
  if (googleLabel) {
    googleLabel.textContent =
      loading && source === 'google' ? 'Continuing with Google…' : 'Continue with Google';
  }
}

function clearError(): void {
  const errBox = document.getElementById('ez-auth-err');
  if (!errBox) return;
  errBox.textContent = '';
  errBox.hidden = true;
}

function showError(message: string): void {
  const errBox = document.getElementById('ez-auth-err');
  if (!errBox) return;
  errBox.textContent = message;
  errBox.hidden = false;
}

function syncModeUI(): void {
  const tabSignIn = document.getElementById('ez-tab-signin');
  const tabSignUp = document.getElementById('ez-tab-signup');
  const title = document.getElementById('ez-auth-title');
  const subtitle = document.getElementById('ez-auth-sub');
  const passInput = document.getElementById('ez-auth-pass') as HTMLInputElement | null;
  const submitBtn = document.getElementById('ez-auth-submit') as HTMLButtonElement | null;
  const switchText = document.getElementById('ez-auth-switch-text');
  const switchBtn = document.getElementById('ez-auth-switch-btn');

  const isSignIn = currentMode === 'signin';

  tabSignIn?.classList.toggle('on', isSignIn);
  tabSignIn?.setAttribute('aria-selected', String(isSignIn));
  tabSignUp?.classList.toggle('on', !isSignIn);
  tabSignUp?.setAttribute('aria-selected', String(!isSignIn));

  if (title) {
    title.textContent = isSignIn ? 'Sign in to EzTrader' : 'Create your account';
  }
  if (subtitle) {
    subtitle.textContent = isSignIn
      ? 'Sign in with your email and password to open your dashboard.'
      : 'Sign up with your email and password to get started.';
  }
  if (passInput) {
    passInput.autocomplete = isSignIn ? 'current-password' : 'new-password';
  }
  if (submitBtn && !isSubmitting) {
    submitBtn.textContent = isSignIn ? 'Sign in' : 'Create account';
  }
  if (switchText) {
    switchText.textContent = isSignIn
      ? "Don't have an account?"
      : 'Already have an account?';
  }
  if (switchBtn) {
    switchBtn.textContent = isSignIn ? 'Sign up' : 'Sign in';
  }
}

function setMode(mode: AuthMode): void {
  currentMode = mode;
  clearError();
  syncModeUI();
}

function lockBackgroundForAuth(locked: boolean): void {
  const appEl = document.getElementById('app');
  const lpEl = document.getElementById('lp');
  if (locked) {
    appEl?.setAttribute('inert', '');
    lpEl?.setAttribute('inert', '');
    document.body.classList.add('auth-open');
  } else {
    document.body.classList.remove('auth-open');
    if (!lpEl || lpEl.hidden) {
      appEl?.removeAttribute('inert');
    }
    lpEl?.removeAttribute('inert');
  }
}

function openAuth(mode: AuthMode = 'signin'): void {
  const modal = buildAuthModal();
  const mainPanel = document.getElementById('ez-auth-main-panel');
  const verifyPanel = document.getElementById('ez-auth-verify-panel');
  if (mainPanel) mainPanel.hidden = false;
  if (verifyPanel) verifyPanel.hidden = true;
  modal.setAttribute('aria-labelledby', 'ez-auth-title');
  setMode(mode);
  modal.hidden = false;
  lockBackgroundForAuth(true);
  const emailInput = document.getElementById('ez-auth-email') as HTMLInputElement | null;
  const passInput = document.getElementById('ez-auth-pass') as HTMLInputElement | null;
  if (passInput) passInput.value = '';
  setTimeout(() => {
    emailInput?.focus();
  }, 20);
}

function showVerificationScreen(email: string): void {
  const modal = buildAuthModal();
  pendingVerificationEmail = email;
  const mainPanel = document.getElementById('ez-auth-main-panel');
  const verifyPanel = document.getElementById('ez-auth-verify-panel');
  const verifyMsg = document.getElementById('ez-verify-msg');
  const verifyLoginBtn = document.getElementById('ez-verify-login');

  clearError();
  if (mainPanel) mainPanel.hidden = true;
  if (verifyPanel) verifyPanel.hidden = false;
  if (verifyMsg) {
    verifyMsg.textContent = `We have sent you a verification email to ${email}. Please verify it and log in.`;
  }

  modal.setAttribute('aria-labelledby', 'ez-verify-title');
  modal.hidden = false;
  lockBackgroundForAuth(true);
  setTimeout(() => {
    verifyLoginBtn?.focus();
  }, 20);
}

function closeAuth(): void {
  const modal = document.getElementById('ez-auth');
  if (modal) {
    modal.hidden = true;
  }
  clearError();
  lockBackgroundForAuth(false);
}

function exitDemoIfActive(): void {
  try {
    window.ezExitDemo?.();
  } catch {
    // ignore demo cleanup errors
  }
}

function onAuthSuccess(): void {
  closeAuth();
  window.ezLanding?.close();
  exitDemoIfActive();
  window.go?.('dash');
  syncLogoutButton();
}

let isSyncingNav = false;

function syncLogoutButton(): void {
  const nav = document.getElementById('nav');
  if (!nav || isSyncingNav) return;

  const activeUser = currentUser || auth.currentUser;
  const existingSep = nav.querySelector('.ez-nav-logout-sep');
  const existingLogout = document.getElementById('ez-logout');
  const existingSignin = document.getElementById('ez-signin-nav');

  if (!activeUser) {
    if (existingSignin && nav.lastElementChild === existingSignin && existingSep) {
      return;
    }
    isSyncingNav = true;
    try {
      existingSep?.remove();
      existingLogout?.remove();
      existingSignin?.remove();

      const sep = document.createElement('div');
      sep.className = 'ez-nav-logout-sep';

      const signinLink = document.createElement('a');
      signinLink.id = 'ez-signin-nav';
      signinLink.setAttribute('role', 'button');
      signinLink.setAttribute('tabindex', '0');
      signinLink.setAttribute('aria-label', 'Sign in');
      signinLink.title = 'Sign in';

      const ic = document.createElement('span');
      ic.className = 'ic';
      ic.innerHTML = LOGOUT_ICON;

      const label = document.createElement('span');
      label.textContent = 'Sign in';

      signinLink.append(ic, label);
      signinLink.addEventListener('click', () => {
        window.toggleNav?.(false);
        openAuth('signin');
      });

      nav.append(sep, signinLink);
    } finally {
      isSyncingNav = false;
    }
    return;
  }

  if (existingLogout && nav.lastElementChild === existingLogout && existingSep) {
    return;
  }

  isSyncingNav = true;
  try {
    existingSep?.remove();
    existingSignin?.remove();
    existingLogout?.remove();

    const sep = document.createElement('div');
    sep.className = 'ez-nav-logout-sep';

    const logoutLink = document.createElement('a');
    logoutLink.id = 'ez-logout';
    logoutLink.setAttribute('role', 'button');
    logoutLink.setAttribute('tabindex', '0');
    logoutLink.setAttribute('aria-label', 'Log out');
    logoutLink.title = 'Log out';

    const ic = document.createElement('span');
    ic.className = 'ic';
    ic.innerHTML = LOGOUT_ICON;

    const label = document.createElement('span');
    label.textContent = 'Log out';

    logoutLink.append(ic, label);
    logoutLink.addEventListener('click', () => {
      void logout();
    });

    nav.append(sep, logoutLink);
  } finally {
    isSyncingNav = false;
  }
}

async function logout(): Promise<void> {
  window.toggleNav?.(false);
  document.getElementById('qs')?.remove();
  document.getElementById('ck')?.remove();
  await signOut(auth);
  currentUser = null;
  window.__ezAuthUser = null;
  closeAuth();
  syncLogoutButton();
  if (window.ezLanding?.open) {
    window.ezLanding.open();
  } else if (window.showLanding) {
    window.showLanding();
  } else {
    openAuth('signin');
  }
}

function installRenderHook(): void {
  const prevRender = window.render;
  if (typeof prevRender === 'function') {
    window.render = function () {
      prevRender();
      syncLogoutButton();
    };
  }
  const nav = document.getElementById('nav');
  if (nav) {
    new MutationObserver(() => {
      syncLogoutButton();
    }).observe(nav, { childList: true });
  }
  syncLogoutButton();
}

export function initFirebaseAuth(): void {
  buildAuthModal();
  installRenderHook();

  window.addEventListener(
    'keydown',
    (e) => {
      if (!document.body.classList.contains('auth-open')) return;
      const target = e.target as HTMLElement | null;
      const inAuth = target?.closest('#ez-auth');
      if (!inAuth) {
        e.stopImmediatePropagation();
        return;
      }
      if (!/INPUT|TEXTAREA|SELECT/.test(target?.tagName || '')) {
        if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
          e.stopImmediatePropagation();
        }
      }
    },
    true
  );

  window.ezAuth = {
    openAuth,
    closeAuth,
    logout,
    isSignedIn: () => currentUser !== null,
  };

  let firstCheck = true;

  onAuthStateChanged(auth, (user) => {
    if (isAuthFlowRunning) {
      return;
    }

    if (user && !user.emailVerified) {
      const userEmail = user.email || '';
      currentUser = null;
      window.__ezAuthUser = null;
      window.__ezAuthReady = true;
      window.__ezAuthResolve?.(null);
      syncLogoutButton();
      void signOut(auth).catch(() => undefined);
      showVerificationScreen(userEmail);
      firstCheck = false;
      return;
    }

    currentUser = user;
    window.__ezAuthUser = user;
    window.__ezAuthReady = true;
    window.__ezAuthResolve?.(user);

    syncLogoutButton();

    if (user) {
      const authOpen = document.body.classList.contains('auth-open');
      if (authOpen || !firstCheck) {
        closeAuth();
        window.ezLanding?.close();
        exitDemoIfActive();
        window.go?.('dash');
      }
    }

    firstCheck = false;
  });
}
