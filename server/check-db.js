const mongoose = require('mongoose');
mongoose
  .connect('mongodb://localhost:27017/tandem_test', { serverSelectionTimeoutMS: 3000 })
  .then(() => { console.log('connected OK'); return mongoose.disconnect(); })
  .catch((e) => { console.error('FAILED:', e.message); process.exit(1); });