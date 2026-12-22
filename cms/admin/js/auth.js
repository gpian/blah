// Signs in against Cognito's public API directly. Tokens stay in sessionStorage: gone when the tab closes.
import { h, field, run } from "./ui.js";

let config;
let session = JSON.parse(sessionStorage.getItem("cms-session") ?? "null");
let refreshing;

export async function loadConfig() {
  config = await (await fetch("config.json", { cache: "no-store" })).json();
}

async function cognito(operation, body) {
  const res = await fetch(`https://cognito-idp.${config.region}.amazonaws.com/`, {
    method: "POST",
    headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${operation}` },
    body: JSON.stringify({ ClientId: config.clientId, ...body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.message ?? "Sign-in failed"), { type: json.__type });
  return json;
}

function store(result) {
  session = {
    idToken: result.IdToken,
    // A refresh does not return a new refresh token.
    refreshToken: result.RefreshToken ?? session?.refreshToken,
    expires: Date.now() + result.ExpiresIn * 1000,
  };
  sessionStorage.setItem("cms-session", JSON.stringify(session));
}

export const signedIn = () => config.dev || session !== null;

export function forget() {
  session = null;
  sessionStorage.removeItem("cms-session");
}

export async function signOut() {
  const token = session?.refreshToken;
  forget();
  if (token) await cognito("RevokeToken", { Token: token }).catch(() => {});
}

/** A valid ID token, refreshed when it is about to expire; undefined when the session is over. */
export async function idToken() {
  if (config.dev) return "dev";
  if (!session) return undefined;
  if (session.expires - Date.now() < 60_000) {
    refreshing ??= cognito("InitiateAuth", { AuthFlow: "REFRESH_TOKEN_AUTH", AuthParameters: { REFRESH_TOKEN: session.refreshToken } })
      .then((r) => store(r.AuthenticationResult), (e) => {
        if (e.type !== "NotAuthorizedException") throw e; // offline is not signed out
        forget();
      })
      .finally(() => { refreshing = undefined; });
    await refreshing;
  }
  return session?.idToken;
}

/** The sign-in screen, including first-time password choice and password reset. */
export function signInView(done, notice) {
  const box = h("div", { class: "signin" });
  const show = (title, fields, verb, submit, ...extra) => {
    const error = h("p", { class: "error", role: "alert" });
    const button = h("button", { class: "primary" }, verb);
    box.replaceChildren(
      h("h1", {}, title),
      h("form", {
        onsubmit: (e) => {
          e.preventDefault();
          error.textContent = "";
          run(button, () => submit().catch((err) => { error.textContent = err.message; }));
        },
      }, fields, error, button),
      ...extra,
    );
    box.querySelector("input")?.focus();
  };
  const finish = (r, email) => {
    if (r.AuthenticationResult) {
      store(r.AuthenticationResult);
      return done();
    }
    if (r.ChallengeName === "NEW_PASSWORD_REQUIRED") return choosePassword(r, email);
    throw new Error(`This account needs a sign-in step that is not supported here (${r.ChallengeName}).`);
  };
  const passwordInput = (props) => h("input", { type: "password", required: true, ...props });
  const newPassword = () => passwordInput({ autocomplete: "new-password", minlength: 12 });

  function start(message = notice) {
    const email = h("input", { type: "email", required: true, autocomplete: "username" });
    const password = passwordInput({ autocomplete: "current-password" });
    show("Sign in", [message && h("p", { class: "hint" }, message), field("Email", email), field("Password", password)], "Sign in",
      async () => finish(await cognito("InitiateAuth", {
        AuthFlow: "USER_PASSWORD_AUTH", AuthParameters: { USERNAME: email.value.trim(), PASSWORD: password.value },
      }), email.value.trim()),
      h("button", { type: "button", class: "link", onclick: () => forgot(email.value) }, "Forgot your password?"));
  }
  function choosePassword(challenge, email) {
    const password = newPassword();
    show("Choose a password", field("New password", password, "At least 12 characters."), "Continue", async () =>
      finish(await cognito("RespondToAuthChallenge", {
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        Session: challenge.Session,
        ChallengeResponses: { USERNAME: challenge.ChallengeParameters?.USER_ID_FOR_SRP ?? email, NEW_PASSWORD: password.value },
      }), email));
  }
  function forgot(known) {
    const email = h("input", { type: "email", required: true, value: known, autocomplete: "username" });
    show("Reset your password", field("Email", email), "Send code", async () => {
      await cognito("ForgotPassword", { Username: email.value.trim() });
      const code = h("input", { required: true, inputmode: "numeric", autocomplete: "one-time-code" });
      const password = newPassword();
      show("Reset your password",
        [h("p", { class: "hint" }, "If the address has an account, a code is on its way."), field("Code", code), field("New password", password, "At least 12 characters.")],
        "Set password",
        async () => {
          await cognito("ConfirmForgotPassword", { Username: email.value.trim(), ConfirmationCode: code.value.trim(), Password: password.value });
          start("Password changed. Sign in with the new one.");
        });
    }, h("button", { type: "button", class: "link", onclick: () => start() }, "Back to sign in"));
  }
  start();
  return box;
}
