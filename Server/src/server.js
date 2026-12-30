const { loadConfig } = require('./config/env');
const { connectDatabase } = require('./config/database');

async function main() {
  loadConfig();
  const app = require('./app');
  const { getTransporter } = require('./config/email');
  const { whenIdle } = require('./services/emailService');
  require('./models/Assignment');

  await connectDatabase(process.env.MONGODB_URI).catch((err) => {
    throw new Error(`MongoDB connection failed (${err.name})`);
  });
  await getTransporter().verify()
    .then(() => console.log('SMTP connection OK'))
    .catch((err) => console.warn(`SMTP not ready (${err.code || err.name}); games cannot start until it is`));

  const port = Number(process.env.PORT) || 5000;
  const server = app.listen(port, () => console.log(`Secret Santa API listening on port ${port}`));

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(async () => {
        await whenIdle();
        process.exit(0);
      });
    });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
