import { sign as JwtSign } from "hono/jwt";
import { deleteCookie } from "hono/cookie";
import sql from "../db";
import { sendEmail } from "../sendEmail";
import { isVerifiedHandleTaken, judgeHandleError, lockJudgeHandle, normalizeJudgeHandle } from "../services/judgeHandleReview";
import { enqueueVerificationEmail } from "../services/verificationEmail";
import { readVerificationSchema, verificationSetupRequired } from "../services/verificationSchema";
import { markPreEnrollmentClaimsForUser } from "../utils/classroomPreEnrollment";
import { normalizeMistIdUpdate } from "../utils/basicProfile";
import { isAdminUser } from "../utils/isAdminUser";

function payloadId(c: any) {
  return c.get("jwtPayload")?.id || null;
}

export const signup = async (c: any) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ error: "Invalid registration" }, 400);
  const {
    full_name,
    profile_pic,
    mist_id,
    batch_name,
    mist_id_card,
    email,
    phone,
    password,
    cf_id,
    vjudge_id,
  } = body;
  try {
    if (typeof password !== "string" || password.length < 8) {
      return c.json(
        { error: "Password must be at least 8 characters long" },
        400,
      );
    }

    const normalizedMistId = normalizeMistIdUpdate(mist_id);
    const normalizedBatchName = String(batch_name || "").trim();
    if (!normalizedMistId) {
      return c.json({ error: "MIST Student ID must be exactly nine digits" }, 400);
    }
    if (!normalizedBatchName) {
      return c.json({ error: "Batch details are required" }, 400);
    }
    if (normalizedBatchName.length > 120) {
      return c.json({ error: "Batch details must be 120 characters or fewer" }, 400);
    }
    if (!profile_pic || !mist_id_card) {
      return c.json(
        { error: "Profile picture and MIST ID card are required" },
        400,
      );
    }

    const cfHandle = normalizeJudgeHandle(cf_id);
    const vjudgeHandle = normalizeJudgeHandle(vjudge_id);
    const cfError = judgeHandleError("cf", cfHandle);
    const vjudgeError = judgeHandleError("vjudge", vjudgeHandle);
    if (cfError) return c.json({ error: cfError, field: "cf_id" }, 400);
    if (vjudgeError) return c.json({ error: vjudgeError, field: "vjudge_id" }, 400);

    const schema = await readVerificationSchema(sql);
    if (!schema.signup_ready) {
      return c.json({ error: "Signup is temporarily unavailable while account verification is being set up. Please try again later." }, 503);
    }

    const exists = await sql`select 1 from users where email = ${email}`;
    if (exists.length > 0) {
      return c.json({ error: "This email already exists" }, 400);
    }
    if (await isVerifiedHandleTaken(sql, "cf", cfHandle)) {
      return c.json({ error: "This Codeforces handle is already linked to an MCC account", field: "cf_id" }, 409);
    }
    if (await isVerifiedHandleTaken(sql, "vjudge", vjudgeHandle)) {
      return c.json({ error: "This VJudge username is already linked to an MCC account", field: "vjudge_id" }, 409);
    }
    const hash = await Bun.password.hash(password);
    const result = await sql.begin(async (tx) => {
      const inserted = await tx`INSERT INTO users (full_name, profile_pic, mist_id, mist_id_card, email, phone, password, batch_name, granted)
        VALUES (${full_name}, ${profile_pic}, ${Number(normalizedMistId)}, ${mist_id_card}, ${email}, ${phone}, ${hash}, ${normalizedBatchName}, false)
        RETURNING id`;
      const userId = inserted[0].id;
      await tx`
        insert into public.signup_handle_reviews (user_id, cf_id, vjudge_id)
        values (${userId}, ${cfHandle}, ${vjudgeHandle})
      `;
      await markPreEnrollmentClaimsForUser(userId, tx);
      await enqueueVerificationEmail(tx, ["signup"], schema.email_ready);
      return inserted;
    });
    return c.json({ result });
  } catch (error: any) {
    console.error("Database error in signup:", error.message);

    // Handle specific database errors
    if (
      error.code === "CONNECTION_CLOSED" ||
      error.code === "CONNECTION_ENDED"
    ) {
      return c.json(
        { error: "Database connection issue. Please try again." },
        503,
      );
    }
    if (error.code === "26000") {
      // Prepared statement error
      console.error(
        "Prepared statement error - this should not happen with transaction mode",
      );
      return c.json(
        { error: "Database configuration issue. Please contact support." },
        500,
      );
    }
    if (error.code === "23505") {
      // Unique constraint violation
      return c.json({ error: "Email already exists" }, 400);
    }

    return c.json({ error: "Registration failed. Please try again." }, 500);
  }
};

export const login = async (c: any) => {
  const { email, password } = await c.req.json();
  try {
    const result = await sql`select * from users where email = ${email}`;
    if (result.length === 0) {
      return c.json({ error: "Invalid email or password" }, 400);
    }
    if (result[0].is_pre_enrolled) {
      return c.json({ error: "Invalid email or password" }, 400);
    }
    const isMatch = await Bun.password.verify(password, result[0].password);
    if (!isMatch) {
      return c.json({ error: "Invalid email or password" }, 400);
    }
    const secret = process.env.SECRET;
    if (!secret) {
      console.log("JWT secret is not defined");
      return c.json({ error: "Internal server error" }, 500);
    }
    const token = await JwtSign({ email, id: result[0].id }, secret);
    return c.json({ result, token, admin: result[0].admin });
  } catch (error: any) {
    console.error("Database error in login:", error.message);

    // Handle specific database errors
    if (
      error.code === "CONNECTION_CLOSED" ||
      error.code === "CONNECTION_ENDED"
    ) {
      return c.json(
        { error: "Database connection issue. Please try again." },
        503,
      );
    }
    if (error.code === "26000") {
      // Prepared statement error
      console.error(
        "Prepared statement error - this should not happen with transaction mode",
      );
      return c.json(
        { error: "Database configuration issue. Please contact support." },
        500,
      );
    }

    return c.json({ error: "Login failed. Please try again." }, 500);
  }
};

export const logout = async (c: any) => {
  const cookieOptions = { path: "/" };
  const secureCookieOptions = { ...cookieOptions, secure: true };

  deleteCookie(c, "token", cookieOptions);
  deleteCookie(c, "token", secureCookieOptions);
  deleteCookie(c, "admin", cookieOptions);
  deleteCookie(c, "admin", secureCookieOptions);

  return c.json({ success: true });
};

export const getProfile = async (c: any) => {
  const { id, email } = c.get("jwtPayload");
  try {
    const result =
      await sql`select * from users where id = ${id} and email = ${email}`;
    return c.json({ result });
  } catch (error) {
    console.log(error);
    return c.json({ error: "User not found" }, 400);
  }
};

export const getProfilePost = async (c: any) => {
  const { email } = await c.req.json();
  console.log(email);
  try {
    const result =
      await sql`select full_name, profile_pic, mist_id, phone from users where email = ${email}`;
    return c.json({ result });
  } catch (error) {
    console.log(error);
    return c.json({ error: "User not found" }, 400);
  }
};

// Public profile by VJudge ID (no auth)
export const getPublicProfileByVjudge = async (c: any) => {
  const vjudge = c.req.param("vjudge");
  if (!vjudge) return c.json({ error: "Missing vjudge id" }, 400);
  try {
    const rows = await sql`
  select
      u.id,
      u.full_name,
      u.profile_pic,
      u.email,
      u.phone,
      u.created_at,
      u.vjudge_id,
      u.vjudge_verified,
      u.cf_id,
      u.cf_verified,
      u.codechef_id,
      u.atcoder_id,
      u.tshirt_size,
      u.mist_id_card,
      u.mist_id,
      u.batch_name
      from users u
      where lower(u.vjudge_id) = lower(${vjudge})
      limit 1
    `;
    if (rows.length === 0) return c.json({ error: "Not found" }, 404);
    // Do not expose sensitive fields like password
    const u = rows[0];
    return c.json({
      result: {
        id: u.id,
        full_name: u.full_name,
        profile_pic: u.profile_pic,
        email: u.email,
        phone: u.phone,
        created_at: u.created_at,
        vjudge_id: u.vjudge_id,
        vjudge_verified: u.vjudge_verified,
        cf_id: u.cf_id,
        cf_verified: u.cf_verified,
        codechef_id: u.codechef_id,
        atcoder_id: u.atcoder_id,
        tshirt_size: u.tshirt_size,
        mist_id_card: u.mist_id_card,
        mist_id: u.mist_id,
        batch_name: u.batch_name || null,
      },
    });
  } catch (e: any) {
    console.error("Database error in getPublicProfileByVjudge:", e.message);

    // Handle specific database errors
    if (e.code === "CONNECTION_CLOSED" || e.code === "CONNECTION_ENDED") {
      return c.json(
        { error: "Database connection issue. Please try again." },
        503,
      );
    }
    if (e.code === "26000") {
      // Prepared statement error
      console.error(
        "Prepared statement error - this should not happen with transaction mode",
      );
      return c.json(
        { error: "Database configuration issue. Please contact support." },
        500,
      );
    }

    return c.json({ error: "Something went wrong" }, 500);
  }
};

// Public list of existing VJudge IDs (no auth)
export const listPublicVjudgeIds = async (c: any) => {
  try {
    const rows =
      await sql`select vjudge_id from users where vjudge_id is not null and vjudge_id <> ''`;
    const ids = rows.map((r: any) => r.vjudge_id);
    return c.json({ result: ids });
  } catch (e) {
    console.error(e);
    return c.json({ error: "Failed" }, 500);
  }
};

export const pendingUser = async (c: any) => {
  try {
    if (!(await isAdminUser(c))) {
      return c.json({ error: "Admin access required" }, 403);
    }
    c.header("Cache-Control", "no-store");

    const schema = await readVerificationSchema(sql);
    const signupHandles = schema.signup_ready
      ? sql`signup.cf_id as signup_cf_id, signup.vjudge_id as signup_vjudge_id`
      : sql`null::text as signup_cf_id, null::text as signup_vjudge_id`;
    const signupJoin = schema.signup_ready
      ? sql`left join public.signup_handle_reviews signup on signup.user_id = u.id`
      : sql``;
    const result = await sql`
      select u.id, u.full_name, u.email, u.mist_id::text, u.batch_name, u.mist_id_card,
        ${signupHandles},
        case when u.account_review_origin = 'profile_change' then 'profile_change' else 'signup' end as review_type,
        review.prior_values ->> 'full_name' as prior_full_name
      from users u
      ${signupJoin}
      left join lateral (
        select prior_values from global_form_profile_reviews
        where user_id = u.id and status = 'pending' order by created_at desc limit 1
      ) review on true
      where u.granted = false and u.is_pre_enrolled is not true
      order by u.created_at desc, u.id
    `;
    return c.json({ result, setup_required: !schema.signup_ready || !schema.email_ready || !schema.handle_changes_ready });
  } catch (error) {
    console.error("Failed to load account reviews", (error as { code?: string })?.code || "UNKNOWN");
    return c.json({ error: "Unable to load account reviews" }, 500);
  }
};

export const rejectUser = async (c: any) => {
  try {
    if (!(await isAdminUser(c))) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const { userId, reviewType, reviewedName } = await c.req.json();
    if (!userId) return c.json({ error: "Missing user ID" }, 400);

    const result = await sql.begin(async (tx) => {
      const users = await tx`
        select id, email, full_name, granted, account_review_origin from users
        where id = ${userId} and is_pre_enrolled is not true for update
      `;
      const user = users[0];
      if (!user || user.granted !== false || (reviewType && user.account_review_origin !== reviewType) ||
          (reviewedName !== undefined && reviewedName !== user.full_name)) return null;
      if (user.account_review_origin === "signup") {
        const { signup_ready } = await readVerificationSchema(tx);
        const applications = signup_ready
          ? await tx`select user_id from public.signup_handle_reviews where user_id = ${userId}`
          : [];
        if (!applications.length) return { error: "This earlier request may belong to an existing account. The account was kept.", code: "EARLIER_REVIEW" };
        const [enrollment] = await tx`
          select 1 from classroom_students where student_id = ${userId} or claimed_user_id = ${userId} limit 1
        `;
        if (enrollment) return { error: "This applicant has a classroom enrollment or a pending link. The application was kept.", code: "CLASSROOM_ENROLLMENT" };
        await tx`delete from users where id = ${userId}`;
        return { id: user.id, email: user.email, full_name: user.full_name, review_type: "signup" };
      }
      const reviews = await tx`
        select * from global_form_profile_reviews
        where user_id = ${userId} and status = 'pending' order by created_at desc limit 1 for update
      `;
      const review = reviews[0];
      if (!review) return null;
      const proposedName = review.proposed_values?.full_name;
      if (user.full_name !== proposedName) return null;
      const hasPriorName = Object.prototype.hasOwnProperty.call(review.prior_values || {}, "full_name");
      const storedPriorName = hasPriorName ? review.prior_values.full_name : undefined;
      const priorName = storedPriorName === null || typeof storedPriorName === "string" ? storedPriorName : user.full_name;
      await tx`
        update users set full_name = ${priorName}, granted = true, account_review_origin = 'signup'
        where id = ${userId}
      `;
      await tx`
        update global_form_profile_reviews set status = 'rejected', reviewed_by = ${payloadId(c)}, reviewed_at = now()
        where id = ${review.id}
      `;
      return { id: user.id, email: user.email, full_name: priorName, review_type: "profile_change" };
    });
    if (!result) return c.json({ error: "Review state changed. Open the latest request before reviewing again.", code: "REVIEW_STALE" }, 409);
    if ("error" in result) return c.json(result, 409);
    if (result.review_type === "profile_change") return c.json({ result: [{ id: result.id, review_type: result.review_type }] });
    void sendEmail(
      result.email,
      "MIST Computer Club - Account Registration Status",
      `Dear ${result.full_name},

Thank you for your interest in joining the MIST Computer Club community.

After careful review of your application, we regret to inform you that we are unable to approve your account registration at this time. This decision may be due to incomplete information or verification requirements not being met.

Next Steps:
• Contact your senior if you believe this is an error or need assistance with the application process
• Reapply if you are eligible and can provide complete and accurate information

Thank you for your understanding.

Best regards,
MIST Computer Club
Military Institute of Science and Technology`,
      `
        <div style="font-family: 'Poppins', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 12px; background-color: #f9f9f9;">
          <div style="background-color: white; padding: 24px; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,0.05);">
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="color: #1e40af; margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.5px;">MIST Computer Club</h1>
              <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
            </div>
            
            <h2 style="color: #1f2937; margin-bottom: 16px; font-size: 18px; font-weight: 600;">Account Registration Status</h2>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 12px; font-weight: 400;">Dear <strong>${result.full_name}</strong>,</p>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 16px; font-weight: 400;">
              Thank you for your interest in joining the MIST Computer Club community.
            </p>
            
            <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 16px; margin: 16px 0; border-radius: 4px;">
              <p style="color: #dc2626; margin: 0; font-weight: 500; line-height: 1.5;">
                After careful review of your application, we regret to inform you that we are unable to approve your account registration at this time.
              </p>
            </div>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 12px; font-weight: 400;">
              This decision may be due to incomplete information or verification requirements not being met.
            </p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 6px; margin: 16px 0;">
              <h3 style="color: #1e40af; margin: 0 0 8px 0; font-size: 15px; font-weight: 600;">Next Steps:</h3>
              <ul style="color: #374151; line-height: 1.5; margin: 0; padding-left: 16px; font-weight: 400;">
                <li style="margin-bottom: 6px;"><strong>Contact your senior</strong> if you believe this is an error or need assistance with the application process</li>
                <li style="margin-bottom: 6px;"><strong>Reapply</strong> if you are eligible and can provide complete and accurate information</li>
              </ul>
            </div>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 6px; font-weight: 400;">Thank you for your understanding.</p>
            
            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <div>
                  <p style="color: #374151; margin: 0; font-weight: 500;">Best regards,</p>
                  <p style="color: #1e40af; margin: 4px 0 2px 0; font-weight: 600; font-size: 15px;">MIST Computer Club</p>
                  <p style="color: #64748b; margin: 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
                </div>
                <div style="flex-shrink: 0;">
                  <img src="https://computerclub.mist.ac.bd/mccLogoBlack.png" alt="MIST Computer Club Logo" style="width: 50px; height: 50px; object-fit: contain;">
                </div>
              </div>
              
              <div style="text-align: center; margin-top: 16px; padding-top: 12px; border-top: 1px solid #f3f4f6;">
                <a href="https://computerclub.mist.ac.bd" style="color: #1e40af; text-decoration: none; font-weight: 500; font-size: 13px;">
                  🌐 Visit our website: computerclub.mist.ac.bd
                </a>
                <p style="color: #9ca3af; margin: 6px 0 0 0; font-size: 11px;">
                  This email was sent from MIST Computer Club. Please do not reply to this email.
                </p>
              </div>
            </div>
          </div>
        </div>
      `,
    );
    return c.json({ result: [{ id: result.id, review_type: result.review_type }] });
  } catch (error) {
    console.log(error);
    return c.json({ error: "error" }, 400);
  }
};

export const acceptUser = async (c: any) => {
  try {
    if (!(await isAdminUser(c))) {
      return c.json({ error: "Admin access required" }, 403);
    }

    const { userId, reviewType, reviewedName, signupReview } = await c.req.json();
    if (!userId) return c.json({ error: "Missing user ID" }, 400);

    const result = await sql.begin(async (tx) => {
      const [user] = await tx`
        select id, email, full_name, mist_id::text, mist_id_card, granted, account_review_origin
        from users where id = ${userId} and is_pre_enrolled is not true for update
      `;
      const stale = { error: "Review state changed. Open the latest request before reviewing again.", code: "REVIEW_STALE" };
      if (!user || user.granted !== false || (reviewType && user.account_review_origin !== reviewType) ||
          (reviewedName !== undefined && reviewedName !== user.full_name)) return stale;

      const { signup_ready } = await readVerificationSchema(tx);
      if (!signup_ready && signupReview) return verificationSetupRequired;
      const [handles] = signup_ready
        ? await tx`select cf_id, vjudge_id from public.signup_handle_reviews where user_id = ${userId}`
        : [];
      if (user.account_review_origin === "profile_change") {
        if (handles) return stale;
        const reviews = await tx`
          select id, proposed_values from global_form_profile_reviews
          where user_id = ${userId} and status = 'pending' order by created_at desc limit 1 for update
        `;
        if (!reviews[0] || user.full_name !== reviews[0].proposed_values?.full_name) {
          return stale;
        }
        await tx`
          update global_form_profile_reviews set status = 'approved', reviewed_by = ${payloadId(c)}, reviewed_at = now()
          where id = ${reviews[0].id}
        `;
      }

      if (handles) {
        if (signupReview?.cf_id !== handles.cf_id || signupReview?.vjudge_id !== handles.vjudge_id ||
            signupReview?.full_name !== user.full_name || signupReview?.mist_id !== user.mist_id ||
            signupReview?.mist_id_card !== user.mist_id_card) return stale;

        await lockJudgeHandle(tx, "cf", handles.cf_id);
        await lockJudgeHandle(tx, "vjudge", handles.vjudge_id);
        if (await isVerifiedHandleTaken(tx, "cf", handles.cf_id, userId)) {
          return { error: "This Codeforces handle is already verified on another account.", code: "HANDLE_TAKEN" };
        }
        if (await isVerifiedHandleTaken(tx, "vjudge", handles.vjudge_id, userId)) {
          return { error: "This VJudge username is already verified on another account.", code: "HANDLE_TAKEN" };
        }
        await tx`
          update users set granted = true, account_review_origin = 'signup',
            cf_id = ${handles.cf_id}, cf_verified = true, vjudge_id = ${handles.vjudge_id}, vjudge_verified = true
          where id = ${userId}
        `;
        await tx`delete from public.signup_handle_reviews where user_id = ${userId}`;
      } else {
        await tx`update users set granted = true, account_review_origin = 'signup' where id = ${userId}`;
      }
      return { id: user.id, email: user.email, full_name: user.full_name, review_type: user.account_review_origin };
    });
    if ("error" in result) return c.json(result, result.code === verificationSetupRequired.code ? 503 : 409);
    const response = { result: [{ id: result.id, review_type: result.review_type }] };
    if (result.review_type === "profile_change") return c.json(response);
    void sendEmail(
      result.email,
      "MIST Computer Club - Welcome! Account Approved",
      `Dear ${result.full_name},

Congratulations and welcome to the MIST Computer Club!

We are pleased to inform you that your account registration has been successfully approved. You are now an official member of our programming community.

Important Next Step: Please complete your profile information to get started.

We look forward to your active participation and contribution to our vibrant programming community.

Welcome aboard!

Best regards,
MIST Computer Club
Military Institute of Science and Technology`,
      `
        <div style="font-family: 'Poppins', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 12px; background-color: #f9f9f9;">
          <div style="background-color: white; padding: 24px; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,0.05);">
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="color: #1e40af; margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.5px;">MIST Computer Club</h1>
              <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
            </div>
            
            <h2 style="color: #059669; margin-bottom: 16px; font-size: 20px; font-weight: 600;">🎉 Welcome! Account Approved</h2>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 12px; font-weight: 400;">Dear <strong>${result.full_name}</strong>,</p>
            
            <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 16px; margin: 16px 0; border-radius: 4px;">
              <p style="color: #047857; margin: 0; font-weight: 500; line-height: 1.5;">
                Congratulations! Your account registration has been successfully approved. Welcome to the MIST Computer Club!
              </p>
            </div>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 16px; font-weight: 400;">
              You are now an official member of our programming community and can access all club features and activities.
            </p>
            
            <div style="background-color: #dbeafe; border: 1px solid #3b82f6; padding: 16px; border-radius: 6px; margin: 16px 0; text-align: center;">
              <h3 style="color: #1e40af; margin: 0 0 8px 0; font-size: 16px; font-weight: 600;">Important Next Step</h3>
              <p style="color: #1e40af; margin: 0; font-weight: 500; font-size: 14px;">
                Please complete your profile information to get started
              </p>
            </div>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 16px; font-weight: 400;">
              We look forward to your active participation and contribution to our vibrant programming community.
            </p>
            
            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <div>
                  <p style="color: #374151; margin: 0; font-weight: 500;">Welcome aboard!</p>
                  <p style="color: #374151; margin: 6px 0 4px 0; font-weight: 500;">Best regards,</p>
                  <p style="color: #1e40af; margin: 4px 0 2px 0; font-weight: 600; font-size: 15px;">MIST Computer Club</p>
                  <p style="color: #64748b; margin: 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
                </div>
                <div style="flex-shrink: 0;">
                  <img src="https://computerclub.mist.ac.bd/mccLogoBlack.png" alt="MIST Computer Club Logo" style="width: 50px; height: 50px; object-fit: contain;">
                </div>
              </div>
              
              <div style="text-align: center; margin-top: 16px; padding-top: 12px; border-top: 1px solid #f3f4f6;">
                <a href="https://computerclub.mist.ac.bd" style="color: #1e40af; text-decoration: none; font-weight: 500; font-size: 13px;">
                  🌐 Visit our website: computerclub.mist.ac.bd
                </a>
                <p style="color: #9ca3af; margin: 6px 0 0 0; font-size: 11px;">
                  This email was sent from MIST Computer Club. Please do not reply to this email.
                </p>
              </div>
            </div>
          </div>
        </div>
      `,
    );
    return c.json(response);
  } catch (error) {
    console.log(error);
    return c.json({ error: "error" }, 400);
  }
};

// Password Reset Functions
const otpStore = new Map(); // In-memory storage for OTPs (for production, use Redis or database)

export const sendResetOTP = async (c: any) => {
  const { email } = await c.req.json();

  if (!email) {
    return c.json({ error: "Email is required" }, 400);
  }

  try {
    // Check if user exists
    const user = await sql`select * from users where email = ${email}`;
    if (user.length === 0) {
      return c.json({ error: "No account found with this email address" }, 400);
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store OTP with expiration (5 minutes)
    const otpData = {
      otp: otp,
      email: email,
      expires: Date.now() + 5 * 60 * 1000, // 5 minutes
      verified: false,
    };
    otpStore.set(email, otpData);

    // Send email
    await sendEmail(
      email,
      "MIST Computer Club - Password Reset Verification Code",
      `Dear User,

You have requested to reset your password for your MIST Computer Club account. 

Your verification code is: ${otp}

This code will expire in 5 minutes for security reasons. Please use it immediately to reset your password.

If you did not request this password reset, please ignore this email and your account will remain secure.

For any assistance, please contact the MIST Computer Club support team.

Best regards,
MIST Computer Club
Military Institute of Science and Technology`,
      `
        <div style="font-family: 'Poppins', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 12px; background-color: #f9f9f9;">
          <div style="background-color: white; padding: 24px; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,0.05);">
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="color: #1e40af; margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.5px;">MIST Computer Club</h1>
              <p style="color: #64748b; margin: 4px 0 0 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
            </div>
            
            <h2 style="color: #1f2937; margin-bottom: 16px; font-size: 18px; font-weight: 600;">🔒 Password Reset Request</h2>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 12px; font-weight: 400;">Dear User,</p>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 16px; font-weight: 400;">
              You have requested to reset your password for your MIST Computer Club account.
            </p>
            
            <div style="background-color: #dbeafe; border: 2px solid #3b82f6; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
              <h3 style="margin: 0 0 8px 0; font-size: 15px; color: #1e40af; font-weight: 600;">Your Verification Code</h3>
              <div style="font-size: 30px; font-weight: 700; color: #1e40af; letter-spacing: 4px; font-family: 'Poppins', 'Courier New', monospace;">${otp}</div>
            </div>
            
            <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 16px; margin: 16px 0; border-radius: 4px;">
              <p style="color: #d97706; margin: 0; font-weight: 500; line-height: 1.5;">
                ⏰ This code will expire in 5 minutes for security reasons. Please use it immediately to reset your password.
              </p>
            </div>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 12px; font-weight: 400;">
              If you did not request this password reset, please ignore this email and your account will remain secure.
            </p>
            
            <p style="color: #374151; line-height: 1.6; margin-bottom: 16px; font-weight: 400;">
              For any assistance, please contact the MIST Computer Club support team.
            </p>
            
            <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <div>
                  <p style="color: #374151; margin: 0; font-weight: 500;">Best regards,</p>
                  <p style="color: #1e40af; margin: 4px 0 2px 0; font-weight: 600; font-size: 15px;">MIST Computer Club</p>
                  <p style="color: #64748b; margin: 0; font-size: 13px; font-weight: 400;">Military Institute of Science and Technology</p>
                </div>
                <div style="flex-shrink: 0;">
                  <img src="https://computerclub.mist.ac.bd/mccLogoBlack.png" alt="MIST Computer Club Logo" style="width: 50px; height: 50px; object-fit: contain;">
                </div>
              </div>
              
              <div style="text-align: center; margin-top: 16px; padding-top: 12px; border-top: 1px solid #f3f4f6;">
                <a href="https://computerclub.mist.ac.bd" style="color: #1e40af; text-decoration: none; font-weight: 500; font-size: 13px;">
                  🌐 Visit our website: computerclub.mist.ac.bd
                </a>
                <p style="color: #9ca3af; margin: 6px 0 0 0; font-size: 11px;">
                  This email was sent from MIST Computer Club. Please do not reply to this email.
                </p>
              </div>
            </div>
          </div>
        </div>
      `,
    );

    return c.json({ message: "OTP sent to your email successfully" });
  } catch (error) {
    console.log(error);
    return c.json({ error: "Failed to send OTP" }, 500);
  }
};

export const verifyOTP = async (c: any) => {
  const { email, otp } = await c.req.json();

  if (!email || !otp) {
    return c.json({ error: "Email and OTP are required" }, 400);
  }

  try {
    const otpData = otpStore.get(email);

    if (!otpData) {
      return c.json(
        { error: "No OTP found for this email. Please request a new OTP." },
        400,
      );
    }

    if (Date.now() > otpData.expires) {
      otpStore.delete(email);
      return c.json(
        { error: "OTP has expired. Please request a new OTP." },
        400,
      );
    }

    if (otpData.otp !== otp) {
      return c.json({ error: "Invalid OTP" }, 400);
    }

    // Mark OTP as verified
    otpData.verified = true;
    otpStore.set(email, otpData);

    return c.json({ message: "OTP verified successfully" });
  } catch (error) {
    console.log(error);
    return c.json({ error: "Failed to verify OTP" }, 500);
  }
};

export const resetPassword = async (c: any) => {
  const { email, otp, password } = await c.req.json();

  if (!email || !otp || !password) {
    return c.json({ error: "Email, OTP, and password are required" }, 400);
  }

  if (password.length < 8) {
    return c.json(
      { error: "Password must be at least 8 characters long" },
      400,
    );
  }

  try {
    const otpData = otpStore.get(email);

    if (!otpData) {
      return c.json(
        { error: "No OTP found for this email. Please request a new OTP." },
        400,
      );
    }

    if (Date.now() > otpData.expires) {
      otpStore.delete(email);
      return c.json(
        { error: "OTP has expired. Please request a new OTP." },
        400,
      );
    }

    if (otpData.otp !== otp || !otpData.verified) {
      return c.json(
        { error: "OTP not verified. Please verify your OTP first." },
        400,
      );
    }

    // Hash new password
    const hash = await Bun.password.hash(password);

    // Update password in database
    await sql`UPDATE users SET password = ${hash} WHERE email = ${email}`;

    // Clean up OTP
    otpStore.delete(email);

    return c.json({ message: "Password reset successfully" });
  } catch (error) {
    console.log(error);
    return c.json({ error: "Failed to reset password" }, 500);
  }
};

export const changeOwnPassword = async (c: any) => {
  const { id } = c.get("jwtPayload") || {};
  if (!id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const { currentPassword, newPassword } = await c.req.json();
    if (!currentPassword || !newPassword) {
      return c.json({ error: "Current password and new password are required" }, 400);
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return c.json({ error: "New password must be at least 8 characters long" }, 400);
    }

    const userRows = await sql`SELECT id, password FROM users WHERE id = ${id}`;
    if (userRows.length === 0) {
      return c.json({ error: "User not found" }, 404);
    }

    const user = userRows[0];
    if (user.password) {
      const isMatch = await Bun.password.verify(currentPassword, user.password);
      if (!isMatch) {
        return c.json({ error: "Incorrect current password" }, 400);
      }
    }

    const hash = await Bun.password.hash(newPassword);
    await sql`UPDATE users SET password = ${hash} WHERE id = ${id}`;

    return c.json({ success: true, message: "Password updated successfully" });
  } catch (error: any) {
    console.error("Error in changeOwnPassword:", error.message);
    return c.json({ error: "Failed to change password. Please try again." }, 500);
  }
};
