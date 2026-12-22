export async function sendMail(
  to: { email: string; name?: string },
  subject: string,
  html: string,
) {
  if (to.email.endsWith("@loadtest.dev")) {
    console.log(`[mailer] skipped load-test address ${to.email}`);
    return;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY!,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: {
        email: process.env.MAIL_FROM_EMAIL,
        name: process.env.MAIL_FROM_NAME,
      },
      to: [{ email: to.email, name: to.name }],
      subject,
      htmlContent: html,
    }),
  });

  if (!res.ok) throw new Error(`Brevo API ${res.status}: ${await res.text()}`);
}
