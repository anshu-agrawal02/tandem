const mongoose = require('mongoose');
const env = require('./config/env');
const app = require('./app');

async function main() {
  await mongoose.connect(env.MONGO_URI);
  app.listen(env.PORT, () => console.log(`API on http://localhost:${env.PORT}`));
}
main().catch((e) => { console.error(e); process.exit(1); });