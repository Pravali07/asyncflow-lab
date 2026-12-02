import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: "127.0.0.1",
  port: 1026,
  secure: false, // true for 465, false for other ports
});

export async function sendEmail(to: string, subject: string, text: string) {
  await transporter.sendMail({
    from: "Async flow <noreply@asyncflow.dev>",
    to,
    subject,
    text,
  });
}
