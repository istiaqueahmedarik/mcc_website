/** Exercise the real verification routes on a disposable loopback database. */
import assert from "node:assert/strict";
import { Hono } from "hono";

const dbUrl = new URL(process.env.DATABASE_URL || "postgres://invalid/invalid");
if (!["127.0.0.1", "localhost"].includes(dbUrl.hostname) || dbUrl.pathname !== "/verification_test") {
  throw new Error("Use a disposable local verification_test database");
}

process.env.SECRET = "mcc-verification-fixture-only";
process.env.APP_BASE_URL = "http://127.0.0.1:55449";
delete process.env.EMAIL_USER;
delete process.env.EMAIL_PASS;

const { default: sql } = await import("../src/db");
const { default: authRoute } = await import("../src/routes/authRoute");
const { default: globalFormRoute } = await import("../src/routes/globalFormRoute");
const { default: userRoute } = await import("../src/routes/userRoute");
const { sendQueuedVerificationEmails } = await import("../src/services/verificationEmail");
const { sign } = await import("hono/jwt");

const app = new Hono();
app.route("/auth", authRoute);
app.route("/global-forms", globalFormRoute);
app.route("/user", userRoute);

const settingsPath = "/auth/user/verification-email";
const pendingPath = "/auth/user/pendings";
const password = "verification-qa-password";

async function prepareDatabase() {
  const [existing] = await sql`select to_regclass('public.users') as users`;
  if (existing.users) throw new Error("Create a fresh verification_test database before running the fixture");
  const connection = await sql.reserve();
  try {
    for (const path of [
      "../tests/fixtures/global-forms-baseline.sql",
      "../../docs/sql/global-admin-forms-20261115.sql",
      "../../docs/sql/global-form-response-deletion-20261121.sql",
    ]) {
      const data = await Bun.file(new URL(path, import.meta.url)).text();
      await connection.unsafe(data).simple();
    }
  } finally {
    connection.release();
  }
}

function schemaCommand(mode: "--check" | "--apply") {
  const script = new URL("./admin-verification-db.ts", import.meta.url).pathname;
  return Bun.spawnSync([process.execPath, "run", script, mode]);
}

function applyVerificationMigration() {
  const result = schemaCommand("--apply");
  assert.equal(result.exitCode, 0, result.stderr.toString());
  assert.match(result.stdout.toString(), /schema is ready/);
}

async function existingData() {
  const [snapshot] = await sql`
    select
      (select jsonb_agg(to_jsonb(u) order by u.id) from users u) as accounts,
      (select jsonb_agg(to_jsonb(r) order by r.id) from global_form_responses r) as form_responses,
      (select jsonb_agg(to_jsonb(p) order by p.id) from global_form_profile_reviews p) as profile_reviews,
      (select jsonb_agg(to_jsonb(s) order by s.id) from classroom_students s) as enrollments
  `;
  return snapshot;
}

async function account(name: string, email: string, flags = {}) {
  const hash = await Bun.password.hash(password);
  const [user] = await sql<{ id: string; email: string }[]>`
    insert into users ${sql({ full_name: name, email, password: hash, ...flags })}
    returning id, email
  `;
  return { ...user, token: await sign({ id: user.id, email: user.email }, process.env.SECRET!) };
}

function application(email: string, cfId = "Signup_CF", vjudgeId = "Signup_VJ") {
  return {
    full_name: "Synthetic Applicant", email, password, mist_id: "202614001", batch_name: "CSE 24",
    phone: "00000000000", profile_pic: "/mcc.png", mist_id_card: "/mcc.png",
    cf_id: cfId, vjudge_id: vjudgeId,
  };
}

async function request(path: string, token?: string, body?: unknown) {
  const response = await app.request(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json().catch(() => null) as any };
}

function approveBody(row: any) {
  return {
    userId: row.id,
    reviewType: row.review_type,
    signupReview: {
      cf_id: row.signup_cf_id, vjudge_id: row.signup_vjudge_id,
      full_name: row.full_name, mist_id: row.mist_id, mist_id_card: row.mist_id_card,
    },
  };
}

async function runBeforeMigrationChecks() {
  const check = schemaCommand("--check");
  assert.equal(check.exitCode, 1);
  assert.match(check.stderr.toString(), /admin verification migration is required/);

  const admin = await account("Setup Admin", "setup-admin@verification.invalid", { admin: true });
  const member = await account("Existing Member", "setup-member@verification.invalid");
  await sql`insert into classroom_students (student_id, enrollment_status) values (${member.id}, 'active')`;
  const earlier = await account("Earlier Signup", "before-migration@verification.invalid", { granted: false });
  const pending = await request(pendingPath, admin.token);
  assert.equal(pending.status, 200);
  assert.equal(pending.data.setup_required, true);
  assert.equal(pending.data.result[0].id, earlier.id);
  assert.equal(pending.data.result[0].signup_cf_id, null);
  assert.equal((await request("/auth/user/accept", admin.token, { userId: earlier.id })).status, 200);

  for (const [provider, field, handle] of [["cf", "cf_id", "Before_CF"], ["vjudge", "vjudge_id", "Before_VJ"]]) {
    assert.equal((await request(`/user/${provider}/set`, member.token, { [field]: handle })).status, 200);
    const queue = await request(`/user/${provider}/pending`, admin.token);
    assert.equal(queue.status, 200);
    assert.equal(queue.data.result[0][field], handle);
    const accepted = await request(`/user/${provider}/verify`, admin.token, { user_id: member.id, handle, verified: true });
    assert.equal(accepted.status, 200);
  }

  assert.equal((await request(settingsPath, member.token)).status, 403);
  for (const body of [undefined, { notification_email: "before@verification.invalid" }]) {
    const settings = await request(settingsPath, admin.token, body);
    assert.equal(settings.status, 503);
    assert.equal(settings.data.code, "VERIFICATION_SETUP_REQUIRED");
  }
  const applicant = application("blocked@verification.invalid");
  const blocked = await request("/auth/signup", undefined, applicant);
  assert.equal(blocked.status, 503);
  assert.match(blocked.data.error, /temporarily unavailable/);
  assert.equal((await sql`select id from users where email = ${applicant.email}`).length, 0);
  await sendQueuedVerificationEmails(async () => assert.fail("An unconfigured worker must have no mail to send"));

  const formStudent = await account("", "setup-form@verification.invalid", {
    mist_id: 202614004, cf_id: "SetupForm_CF", vjudge_id: "SetupForm_VJ", cf_verified: true, vjudge_verified: true,
  });
  await sql`
    insert into global_form_campaigns (title, slug, kind, fields, agreement_text, status, started_at)
    select 'Pre-migration form', 'pre-migration-form', kind, fields, agreement_text, 'open', now()
    from global_form_templates where kind = 'tfc' and built_in
  `;
  const formPath = "/global-forms/public/pre-migration-form";
  const preview = await request(`${formPath}/preview`, formStudent.token);
  const submission = await request(`${formPath}/submit`, formStudent.token, {
    agreement: true, profile_version: preview.data.profile_version, answers: {}, profile_values: { full_name: "Setup Form Student" },
  });
  assert.equal(submission.status, 201);
  assert.equal((await request("/auth/user/accept", admin.token, { userId: formStudent.id, reviewType: "profile_change" })).status, 200);
  console.log("Legacy account, provider, and global form checks passed before the verification migration.");
}

async function runChecks() {
  const admin = await account("Synthetic Admin", "admin@verification.invalid", { admin: true });
  const member = await account("Synthetic Member", "member@verification.invalid", {
    cf_id: "Linked_CF", cf_verified: true, vjudge_id: "Linked_VJ", vjudge_verified: true,
  });
  const earlier = await account("Earlier Signup", "earlier@verification.invalid", { granted: false });
  const placeholder = await account("Roster Placeholder", "placeholder@verification.invalid", { granted: false, is_pre_enrolled: true });
  assert.equal(schemaCommand("--check").exitCode, 0);
  assert.equal((await request(pendingPath, admin.token)).data.setup_required, false);

  const acl = await sql`
    select relrowsecurity, has_table_privilege('anon', oid, 'SELECT') as anon_read,
      has_table_privilege('authenticated', oid, 'UPDATE') as authenticated_write
    from pg_class where oid in (
      'signup_handle_reviews'::regclass, 'verification_email_settings'::regclass, 'verification_email_outbox'::regclass,
      'judge_handle_change_requests'::regclass
    )
  `;
  assert.equal(acl.length, 4);
  assert.ok(acl.every((row) => row.relrowsecurity && !row.anon_read && !row.authenticated_write));
  assert.equal((await request(settingsPath)).status, 401);
  assert.equal((await request(settingsPath, member.token)).status, 403);
  assert.equal((await request(settingsPath, member.token, { notification_email: "member@verification.invalid" })).status, 403);
  assert.equal((await request(settingsPath, admin.token)).data.notification_email, null);
  assert.equal((await request(settingsPath, admin.token, { notification_email: "one@qa.invalid, two@qa.invalid" })).status, 400);
  const saved = await request(settingsPath, admin.token, { notification_email: " inbox@verification.invalid " });
  assert.equal(saved.data.notification_email, "inbox@verification.invalid");
  assert.equal((await request(settingsPath, admin.token)).data.notification_email, "inbox@verification.invalid");
  const cookieResponse = await app.request(settingsPath, { headers: { Cookie: `token=${admin.token}` } });
  assert.equal(cookieResponse.status, 200);
  assert.deepEqual((await sql`select kinds from verification_email_outbox`).map((message) => message.kinds), [["signup"]]);
  await sendQueuedVerificationEmails(async (to) => to === "inbox@verification.invalid");

  const email = "applicant@verification.invalid";
  await sql`
    insert into classroom_students (student_id, enrollment_status, pre_enrollment_email)
    values (${placeholder.id}, 'pre_enrolled', ${email})
  `;
  const input = application(email, " Signup_CF ", " Signup_VJ ");
  const invalid = [
    [{ ...input, cf_id: undefined }, "cf_id", 400],
    [{ ...input, vjudge_id: "  " }, "vjudge_id", 400],
    [{ ...input, cf_id: "https://codeforces.com/profile/qa" }, "cf_id", 400],
    [{ ...input, vjudge_id: "a".repeat(65) }, "vjudge_id", 400],
    [{ ...input, cf_id: "linked_cf" }, "cf_id", 409],
    [{ ...input, vjudge_id: "linked_vj" }, "vjudge_id", 409],
  ] as const;
  for (const [body, field, status] of invalid) {
    const result = await request("/auth/signup", undefined, body);
    assert.equal(result.status, status, JSON.stringify(result.data));
    assert.equal(result.data.field, field);
  }

  const created = await request("/auth/signup", undefined, { ...input, granted: true, cf_verified: true });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const userId = created.data.result[0].id;
  const retry = await request("/auth/signup", undefined, input);
  assert.equal(retry.status, 400);
  const [pendingUser] = await sql`select granted, cf_id, vjudge_id from users where id = ${userId}`;
  assert.deepEqual(pendingUser, { granted: false, cf_id: null, vjudge_id: null });
  const [claim] = await sql`select claimed_user_id, enrollment_status from classroom_students where student_id = ${placeholder.id}`;
  assert.deepEqual(claim, { claimed_user_id: userId, enrollment_status: "link_pending" });
  const reject = () => request("/auth/user/reject", admin.token, { userId, reviewType: "signup" });
  assert.equal((await reject()).data.code, "CLASSROOM_ENROLLMENT");
  assert.deepEqual((await sql`select claimed_user_id, enrollment_status from classroom_students where student_id = ${placeholder.id}`)[0], claim);
  await sql`update classroom_students set student_id = ${userId}, claimed_user_id = null, enrollment_status = 'active' where student_id = ${placeholder.id}`;
  assert.equal((await reject()).data.code, "CLASSROOM_ENROLLMENT");
  assert.equal((await sql`select enrollment_status from classroom_students where student_id = ${userId}`)[0].enrollment_status, "active");
  assert.deepEqual((await sql`select kinds from verification_email_outbox`).map((message) => message.kinds), [["signup"]]);
  const applicant = await request("/auth/login", undefined, { email, password });
  assert.equal((await request("/user/cf/set", applicant.data.token, { cf_id: "Different_CF" })).status, 403);
  assert.equal((await request("/user/vjudge/set", applicant.data.token, { vjudge_id: "Different_VJ" })).status, 403);

  const notifications: { to: string; subject: string; text: string }[] = [];
  for (let attempt = 1; attempt <= 6; attempt++) {
    await sendQueuedVerificationEmails(async () => false);
    assert.equal((await sql`select attempts from verification_email_outbox`)[0].attempts, attempt);
    await sql`update verification_email_outbox set next_attempt_at = now()`;
  }
  const deliver = async (to: string, subject: string, text: string) => {
    notifications.push({ to, subject, text });
    return true;
  };
  await Promise.all([sendQueuedVerificationEmails(deliver), sendQueuedVerificationEmails(deliver)]);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].to, "inbox@verification.invalid");
  assert.match(notifications[0].text, /admin\/dashboard\?tab=users/);
  assert.doesNotMatch(notifications[0].text, /applicant@|Signup_CF|mcc\.png/);
  assert.equal((await sql`select id from verification_email_outbox`).length, 0);

  const rows = (await request(pendingPath, admin.token)).data.result;
  const review = rows.find((row: any) => row.id === userId);
  assert.equal(review.signup_cf_id, "Signup_CF");
  assert.equal(review.signup_vjudge_id, "Signup_VJ");
  assert.ok(rows.every((row: any) => !Object.hasOwn(row, "password") && row.id !== placeholder.id));
  assert.equal((await request("/user/cf/pending", admin.token)).data.result.length, 0);
  assert.equal((await request("/user/vjudge/pending", admin.token)).data.result.length, 0);
  assert.equal((await request("/auth/user/accept", member.token, approveBody(review))).status, 403);
  assert.equal((await request("/auth/user/accept", admin.token, { userId })).data.code, "REVIEW_STALE");
  const before = approveBody(review);
  await sql`update users set mist_id_card = '/mccLogo.png' where id = ${userId}`;
  assert.equal((await request("/auth/user/accept", admin.token, before)).data.code, "REVIEW_STALE");
  const current = (await request(pendingPath, admin.token)).data.result.find((row: any) => row.id === userId);
  const outcomes = await Promise.all([
    request("/auth/user/accept", admin.token, approveBody(current)),
    request("/auth/user/accept", admin.token, approveBody(current)),
  ]);
  assert.deepEqual(outcomes.map(({ status }) => status).sort(), [200, 409]);
  const [approved] = await sql`select granted, cf_id, vjudge_id, cf_verified, vjudge_verified from users where id = ${userId}`;
  assert.deepEqual(approved, { granted: true, cf_id: "Signup_CF", vjudge_id: "Signup_VJ", cf_verified: true, vjudge_verified: true });
  assert.equal((await sql`select user_id from signup_handle_reviews where user_id = ${userId}`).length, 0);
  assert.equal((await request("/auth/user/reject", admin.token, { userId: earlier.id })).data.code, "EARLIER_REVIEW");
  assert.equal((await sql`select granted from users where id = ${earlier.id}`)[0].granted, false);
  assert.equal((await request("/auth/user/accept", admin.token, { userId: earlier.id })).status, 200);
  assert.equal((await request("/auth/user/reject", admin.token, { userId: placeholder.id })).status, 409);

  const legacyHandle = { user_id: member.id, verified: true, handle: "Legacy_CF" };
  const providerPath = "/user/cf/verify";
  const replacement = await request("/user/cf/set", member.token, { cf_id: " Legacy_CF " });
  assert.equal(replacement.status, 200);
  assert.equal(replacement.data.result.cf_id, "Linked_CF");
  assert.equal(replacement.data.pending_handle, "Legacy_CF");
  assert.equal((await request("/user/cf/set", member.token, { cf_id: "legacy_cf" })).status, 200);
  assert.equal((await request("/user/cf/pending", admin.token)).data.result[0].cf_id, "Legacy_CF");
  assert.deepEqual((await request("/user/judge-handle-changes", member.token)).data.result, { cf: "Legacy_CF" });
  assert.deepEqual((await request("/user/judge-handle-changes", admin.token)).data.result, {});
  assert.equal((await request("/auth/signup", undefined, application("reserved@verification.invalid", "linked_cf", "Unique_VJ"))).status, 409);
  assert.deepEqual((await sql`select kinds from verification_email_outbox`).map((message) => message.kinds), [["cf"]]);
  assert.equal((await request(providerPath, admin.token, { ...legacyHandle, handle: "Linked_CF" })).data.code, "REVIEW_STALE");
  assert.equal((await request(providerPath, member.token, legacyHandle)).status, 403);
  assert.equal((await request(providerPath, admin.token, legacyHandle)).data.result.cf_verified, true);
  assert.equal((await request("/user/vjudge/set", member.token, { vjudge_id: "Legacy_VJ" })).status, 200);
  const rejectedVJ = await request("/user/vjudge/verify", admin.token, { user_id: member.id, verified: false, handle: "Legacy_VJ" });
  assert.equal(rejectedVJ.data.result.vjudge_id, "Linked_VJ");
  assert.equal(rejectedVJ.data.result.vjudge_verified, true);
  assert.deepEqual((await request("/user/judge-handle-changes", member.token)).data.result, {});

  const collisions = await Promise.all([
    request("/auth/signup", undefined, application("one@verification.invalid", "Contested_CF", "First_VJ")),
    request("/auth/signup", undefined, application("two@verification.invalid", "contested_cf", "Second_VJ")),
  ]);
  assert.ok(collisions.every(({ status }) => status === 200));
  const ids = collisions.map(({ data }) => data.result[0].id);
  const candidates = (await request(pendingPath, admin.token)).data.result.filter((row: any) => ids.includes(row.id));
  const decisions = await Promise.all(candidates.map((row: any) => request("/auth/user/accept", admin.token, approveBody(row))));
  assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(decisions.find(({ status }) => status === 409)?.data.code, "HANDLE_TAKEN");
  const rejected = candidates[decisions.findIndex(({ status }) => status === 409)];
  assert.equal((await request("/auth/user/reject", admin.token, { userId: rejected.id, reviewType: "signup" })).status, 200);
  assert.equal((await sql`select user_id from signup_handle_reviews where user_id = ${rejected.id}`).length, 0);

  const formStudent = await account("", "form@verification.invalid", { mist_id: 202614005 });
  await sql`
    insert into global_form_campaigns (title, slug, kind, fields, agreement_text, status, started_at)
    select 'Synthetic verification form', 'verification-form', kind, fields, agreement_text, 'open', now()
    from global_form_templates where kind = 'tfc' and built_in
  `;
  const formPath = "/global-forms/public/verification-form";
  const preview = await request(`${formPath}/preview`, formStudent.token);
  const submission = {
    agreement: true, profile_version: preview.data.profile_version, answers: {},
    profile_values: { full_name: "Reviewed Name", cf_id: "Form_CF", vjudge_id: "Form_VJ" },
  };
  assert.equal((await request(`${formPath}/submit`, formStudent.token, submission)).status, 201);
  assert.equal((await request(`${formPath}/submit`, formStudent.token, submission)).status, 200);
  const formMail = await sql`select kinds from verification_email_outbox where 'profile_change' = any(kinds)`;
  assert.deepEqual(formMail.map((message) => message.kinds), [["profile_change", "cf", "vjudge"]]);
  assert.equal((await request("/auth/user/reject", admin.token, { userId: formStudent.id, reviewType: "profile_change" })).status, 200);
  const [retained] = await sql`select granted, cf_id, vjudge_id from users where id = ${formStudent.id}`;
  assert.deepEqual(retained, { granted: true, cf_id: "Form_CF", vjudge_id: "Form_VJ" });

  const nameEdit = await request("/user/basic/set", member.token, { full_name: "Proposed Name", phone: "1234" });
  assert.equal(nameEdit.status, 200);
  assert.equal((await request("/user/basic/set", member.token, { full_name: "Latest Proposed Name" })).status, 200);
  const [profileReview] = await sql`
    select response_id, prior_values, proposed_values from global_form_profile_reviews where user_id = ${member.id} and status = 'pending'
  `;
  assert.equal(profileReview.response_id, null);
  assert.equal(profileReview.prior_values.full_name, "Synthetic Member");
  assert.equal(profileReview.proposed_values.full_name, "Latest Proposed Name");
  assert.equal((await sql`select id from verification_email_outbox where kinds = array['profile_change']::text[]`).length, 1);
  assert.equal((await request("/auth/user/reject", admin.token, { userId: member.id, reviewType: "profile_change", reviewedName: "Latest Proposed Name" })).status, 200);
  const [restoredMember] = await sql`select full_name, phone, granted, cf_verified, vjudge_verified from users where id = ${member.id}`;
  assert.deepEqual(restoredMember, { full_name: "Synthetic Member", phone: "1234", granted: true, cf_verified: true, vjudge_verified: true });

  const outstanding = (await sql`select id from verification_email_outbox`).length;
  const disabled = await request(settingsPath, admin.token, { notification_email: null });
  assert.equal(disabled.data.notification_email, null);
  assert.equal((await request("/user/cf/set", member.token, { cf_id: "Quiet_CF" })).status, 200);
  await sendQueuedVerificationEmails(async () => assert.fail("Delivery must pause with an empty recipient"));
  assert.equal((await sql`select id from verification_email_outbox`).length, outstanding + 1);
  assert.equal((await request(settingsPath, admin.token, { notification_email: "resume@verification.invalid" })).status, 200);
  for (let batch = 0; batch < Math.ceil((outstanding + 1) / 5); batch++) await sendQueuedVerificationEmails(deliver);
  assert.equal((await sql`select id from verification_email_outbox`).length, 0);
  assert.ok(notifications.slice(1).every(({ to }) => to === "resume@verification.invalid"));
  for (const label of ["Account registration", "Profile update", "Codeforces verification", "VJudge verification"]) {
    assert.ok(notifications.slice(1).some(({ subject }) => subject.includes(label)));
  }
  console.log("Verification API checks passed: private signup, classroom claims, stale and concurrent reviews, legacy queues, profile reviews, and notification delivery and retries.");
}

async function serveFixtures(beforeMigration: boolean) {
  await account("Synthetic Admin", "admin@verification.invalid", { admin: true });
  await account("Synthetic CF Member", "cf@verification.invalid", { cf_id: "Legacy_CF", cf_verified: false });
  await account("Synthetic CF Sibling", "second-cf@verification.invalid", { cf_id: "Sibling_CF", cf_verified: false });
  await account("Synthetic VJudge Member", "vj@verification.invalid", { vjudge_id: "Legacy_VJ", vjudge_verified: false });
  await account("Synthetic Dashboard Member", "dashboard@verification.invalid");

  const photos = new Map<string, { data: ArrayBuffer; type: string }>();
  const inbox: { to: string; subject: string; text: string }[] = [];
  app.post("/storage/v1/object/:bucket/*", async (c) => {
    const key = new URL(c.req.url).pathname.replace(/^\/storage\/v1\/object\//, "");
    // Bun omits the unnamed file part sent by Supabase's multipart upload.
    const data = Buffer.from(await c.req.arrayBuffer());
    const unnamedPart = Buffer.from('name=""; filename=');
    const offset = data.indexOf(unnamedPart);
    const body = offset < 0 ? data : Buffer.concat([
      data.subarray(0, offset), Buffer.from('name="file"; filename='), data.subarray(offset + unnamedPart.length),
    ]);
    const form = await new Response(new Uint8Array(body), {
      headers: { "Content-Type": c.req.header("Content-Type") || "" },
    }).formData();
    const image = [...form.values()].find((value): value is File => typeof value !== "string");
    if (!image?.size) return c.json({ message: "Synthetic image required" }, 400);
    photos.set(key, { data: await image.arrayBuffer(), type: image.type });
    return c.json({ Id: crypto.randomUUID(), Key: key });
  });
  app.get("/storage/v1/object/public/:bucket/*", (c) => {
    const key = new URL(c.req.url).pathname.replace(/^\/storage\/v1\/object\/public\//, "");
    const image = photos.get(key);
    return image ? new Response(image.data, { headers: { "Content-Type": image.type } }) : c.notFound();
  });
  app.get("/qa/inbox", async (c) => {
    await sendQueuedVerificationEmails(async (to, subject, text) => {
      inbox.push({ to, subject, text });
      return true;
    });
    return c.json(inbox);
  });

  if (beforeMigration) {
    await account("Earlier Synthetic Applicant", "earlier@verification.invalid", { granted: false });
  } else {
    const registration = await request("/auth/signup", undefined, application("applicant@verification.invalid"));
    assert.equal(registration.status, 200);
  }

  const server = Bun.serve({ hostname: "127.0.0.1", port: 55450, fetch: app.fetch });
  console.log(`Synthetic verification API and storage listening at ${server.url}`);
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      server.stop(true);
      await sql.end();
      process.exit(0);
    });
  }
}

try {
  await prepareDatabase();
  if (process.argv.includes("--serve")) {
    const beforeMigration = process.argv.includes("--before-migration");
    if (!beforeMigration) applyVerificationMigration();
    await serveFixtures(beforeMigration);
  } else {
    await runBeforeMigrationChecks();
    const before = await existingData();
    applyVerificationMigration();
    assert.deepEqual(await existingData(), before, "Verification migrations preserve existing records");
    await runChecks();
    await sql.end();
  }
} catch (error) {
  await sql.end();
  throw error;
}
