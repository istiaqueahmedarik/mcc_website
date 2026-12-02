/** Browser regression checks against the synthetic verification fixture and Next BFF. */
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const site = "http://127.0.0.1:55449";
const api = "http://127.0.0.1:55450";
const syntheticPassword = "verification-qa-password";
const login = await fetch(`${api}/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "admin@verification.invalid", password: syntheticPassword }),
});
assert.equal(login.status, 200);
const { token, admin: adminRole } = await login.json();
assert.ok(adminRole && token);

const browser = await chromium.launch();
const errors = [];
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await desktop.addCookies([{ name: "token", value: token, url: site, httpOnly: true, sameSite: "Lax" }]);
  const admin = await desktop.newPage();
  admin.on("pageerror", (error) => errors.push(error.message));
  await admin.goto(`${site}/admin/cf-verification`);
  await admin.waitForURL("**/admin/dashboard?tab=codeforces");
  const cfButton = admin.getByRole("button", { name: "Verify Codeforces for Synthetic CF Member" });
  const sibling = admin.getByRole("button", { name: "Verify Codeforces for Synthetic CF Sibling" });
  await cfButton.waitFor();
  await sibling.waitFor();

  const requests = [];
  admin.on("request", (request) => {
    if (request.isNavigationRequest() || /\/(pendings|pending)$/.test(new URL(request.url()).pathname)) {
      requests.push(request.url());
    }
  });
  await admin.route("**/api/user/cf/verify", (route) => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: "Synthetic transient error" }),
  }));
  await cfButton.focus();
  await cfButton.press("Enter");
  await admin.getByText("The verification service is unavailable. Try again.").waitFor();
  assert.ok(await cfButton.isEnabled());
  assert.ok(await sibling.isVisible());
  await admin.unroute("**/api/user/cf/verify");

  await cfButton.press("Enter");
  await cfButton.waitFor({ state: "detached" });
  assert.ok(await sibling.isVisible());
  assert.deepEqual(requests, [], "approve updates one row without navigating or refetching any queue");
  assert.equal(await admin.evaluate(() => document.activeElement?.textContent), "Codeforces verification");

  await admin.getByRole("tab", { name: /^VJudge/ }).click();
  await admin.waitForURL("**?tab=vjudge");
  const vjudgeButton = admin.getByRole("button", { name: "Reject VJudge for Synthetic VJudge Member" });
  await vjudgeButton.click();
  let dialog = admin.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await vjudgeButton.evaluate((node) => node === document.activeElement), true);
  await vjudgeButton.click();
  await dialog.getByRole("button", { name: "Confirm rejection" }).click();
  await admin.getByText("No VJudge usernames are pending.").waitFor();

  await admin.getByRole("tab", { name: /^Account review/ }).click();
  await admin.getByRole("button", { name: "Review Synthetic Applicant" }).click();
  dialog = admin.getByRole("dialog");
  assert.equal(await dialog.getByRole("link", { name: /Codeforces profile/ }).getAttribute("href"), "https://codeforces.com/profile/Signup_CF");
  assert.equal(await dialog.getByRole("link", { name: /VJudge profile/ }).getAttribute("href"), "https://vjudge.net/user/Signup_VJ");
  await dialog.getByRole("img", { name: "Submitted MIST student ID card" }).waitFor();
  await dialog.getByRole("button", { name: "Approve account and handles" }).click();
  await admin.getByText("No account reviews are pending.").waitFor();

  const emailSettings = admin.getByRole("button", { name: "Email settings" });
  await emailSettings.click();
  dialog = admin.getByRole("dialog");
  const recipient = dialog.getByLabel("Recipient email");
  await recipient.fill("qa-inbox@verification.invalid");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await dialog.getByText("Recipient saved.").waitFor();
  await admin.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await emailSettings.evaluate((node) => node === document.activeElement));
  await emailSettings.click();
  assert.equal(await recipient.inputValue(), "qa-inbox@verification.invalid");

  const mobile = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: "dark", reducedMotion: "reduce" });
  await mobile.addCookies([{ name: "token", value: token, url: site, httpOnly: true, sameSite: "Lax" }]);
  const mobileAdmin = await mobile.newPage();
  mobileAdmin.on("pageerror", (error) => errors.push(error.message));
  await mobileAdmin.goto(`${site}/admin/dashboard?tab=codeforces`);
  await mobileAdmin.getByRole("button", { name: "Verify Codeforces for Synthetic CF Sibling" }).waitFor();
  assert.equal(await mobileAdmin.evaluate(() => document.documentElement.scrollWidth), 375);
  await mobileAdmin.getByRole("button", { name: "Email settings" }).click();
  const mobileDialog = mobileAdmin.getByRole("dialog");
  assert.equal(await mobileDialog.getByLabel("Recipient email").inputValue(), "qa-inbox@verification.invalid");
  const bounds = await mobileDialog.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 375);

  const applicant = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
  const signup = await applicant.newPage();
  signup.on("pageerror", (error) => errors.push(error.message));
  await signup.goto(`${site}/signup`);
  const details = {
    full_name: "Browser Applicant", email: "browser@verification.invalid", phone: "00000000000",
    mist_id: "202614003", batch_name: "CSE 24",
    cf_id: "https://codeforces.com/profile/Example", vjudge_id: "Browser_VJ",
    password: syntheticPassword, confirm_password: syntheticPassword,
  };
  for (const [field, value] of Object.entries(details)) await signup.locator(`[name="${field}"]`).fill(value);
  const picture = new URL("../public/mcc.png", import.meta.url).pathname;
  await signup.locator('[name="profile_pic"]').setInputFiles(picture);
  await signup.locator('[name="mist_id_card"]').setInputFiles(picture);
  await signup.getByLabel("I agree to the Terms of Service and Privacy Policy").check();
  const create = signup.getByRole("button", { name: "Create Account", exact: true });
  await create.click();
  const cfField = signup.getByLabel("Codeforces handle", { exact: true });
  await signup.locator("#cf_id-error").waitFor();
  assert.ok(await cfField.evaluate((node) => node === document.activeElement));

  await cfField.fill("legacy_cf");
  await create.click();
  await signup.getByText("This Codeforces handle is already linked to an MCC account").waitFor();
  assert.equal(await signup.locator('[name="vjudge_id"]').inputValue(), "Browser_VJ");
  assert.equal(await signup.locator('[name="mist_id_card"]').evaluate((input) => input.files.length), 1);

  await cfField.fill("Browser_CF");
  await create.click();
  await signup.waitForURL("**/signup/pending");
  const inbox = await (await fetch(`${api}/qa/inbox`)).json();
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].to, "qa-inbox@verification.invalid");
  assert.match(inbox[0].text, /admin\/dashboard\?tab=users/);

  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await admin.getByRole("button", { name: "Refresh", exact: true }).click();
  await admin.getByRole("button", { name: "Review Browser Applicant" }).waitFor();
  assert.ok(await admin.getByRole("link", { name: /Codeforces profile for Browser_CF/ }).isVisible());
  assert.ok(await admin.getByRole("link", { name: /VJudge profile for Browser_VJ/ }).isVisible());
  await admin.getByRole("button", { name: "Review Browser Applicant" }).click();
  await admin.waitForFunction(() => document.querySelector('img[alt="Submitted MIST student ID card"]')?.naturalWidth > 0);
  await dialog.getByRole("button", { name: "Approve account and handles" }).click();
  await admin.getByText("No account reviews are pending.").waitFor();

  await emailSettings.click();
  await recipient.fill("");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await dialog.getByText("Email notifications turned off.").waitFor();
  assert.deepEqual(errors, []);
  console.log("Chromium checks passed: in-place decisions, error recovery, focus return, saved inbox, mobile layout, real signup, and captured email.");
} finally {
  await browser.close();
}
