// Entry point for serverless hosting (Vercel): every /api request runs the Express app.
const db = require('../server/db');
const { app } = require('../server/server');

module.exports = async (req, res) => {
  await db.init();
  return app(req, res);
};
