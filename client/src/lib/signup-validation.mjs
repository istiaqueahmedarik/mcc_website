const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png"];

export const signupJudgeFields = {
  cf_id: "Codeforces handle",
  vjudge_id: "VJudge username",
};

export function validateSignupHandles(values) {
  const handles = {};
  const errors = {};
  for (const [field, label] of Object.entries(signupJudgeFields)) {
    const handle = typeof values[field] === "string" ? values[field].trim() : "";
    handles[field] = handle;
    if (!handle) errors[field] = `${label} is required`;
    else if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(handle) || !/[a-zA-Z0-9_]/.test(handle)) {
      errors[field] = `${label} must be a username with up to 64 letters, numbers, dots, underscores or hyphens`;
    }
  }
  return { handles, errors };
}

export function validateSignupImage(file, label) {
  if (!file || typeof file === "string" || file.size === 0) {
    return `${label} is required`;
  }
  if (!IMAGE_TYPES.includes(file.type)) {
    return `${label} must be a JPG or PNG image`;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return `${label} must be 5MB or smaller`;
  }
  return "";
}

export function validateSignupImages({ profile_pic, mist_id_card }) {
  return (
    validateSignupImage(profile_pic, "Profile picture") ||
    validateSignupImage(mist_id_card, "MIST ID card")
  );
}
