import "server-only";
import nodemailer from "nodemailer";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import type { AuthEmail } from "./config";
import { gmailSmtpConfiguration } from "./email-config";
import { authLocale } from "./policy";

export function assertAuthEmailConfigured() {
  gmailSmtpConfiguration(process.env);
}

/** Validate before signup; defer provider I/O until after the auth response. */
export async function scheduleAuthEmail(message: AuthEmail) {
  const credentials = gmailSmtpConfiguration(process.env);
  const expected = process.env.BETTER_AUTH_URL;
  if (!expected || new URL(message.url).origin !== new URL(expected).origin) {
    throw new Error("Authentication email link origin is invalid.");
  }
  const translate = await getTranslations({ locale: authLocale(message.locale), namespace: "authEmail" });
  const subject = translate(message.kind === "verification" ? "verificationSubject" : "resetSubject");
  const text = translate(message.kind === "verification" ? "verificationBody" : "resetBody", { url: message.url });
  after(async () => {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com", port: 465, secure: true,
      auth: credentials,
      tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    });
    try {
      await transport.sendMail({
        from: { name: "Fruitelligence", address: credentials.user },
        to: message.to, subject, text,
      });
    } catch {
      // SMTP failures may include addresses, credentials, or reset tokens.
      console.error("Authentication email delivery failed.");
    } finally {
      transport.close();
    }
  });
}
