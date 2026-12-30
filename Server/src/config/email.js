const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
  if (!transporter) {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
    const port = Number(SMTP_PORT);
    const local = ['localhost', '127.0.0.1'].includes(SMTP_HOST);
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465 && !local, // never send assignments in clear text
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      connectionTimeout: 10000,
      socketTimeout: 20000,
      // logger/debug would write message bodies to the console.
      logger: false,
      debug: false,
    });
  }
  return transporter;
}

module.exports = { getTransporter };
