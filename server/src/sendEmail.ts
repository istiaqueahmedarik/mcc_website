import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 30_000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

export function isEmailConfigured() {
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

export async function sendEmail(to: string, subject: string, text: string, html?: string) {
  if (!isEmailConfigured()) return false;
  try {
    const { accepted } = await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject,
      text,
      html
    });

    return accepted.length > 0;
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error('Email delivery failed', code || 'SMTP_ERROR');
    return false;
  }
}

