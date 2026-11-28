import { createServer } from 'http';
import { handleRestApi } from './restRouter';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;

const server = createServer(async (req, res) => {
  const handled = await handleRestApi(req, res);
  if (!handled) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Endpoint not found' }));
  }
});

server.listen(PORT, () => {
  console.log(`[MinuteCraft REST API Server] Listening on http://localhost:${PORT}`);
  console.log(`[Status] GEMINI_API_KEY is ${process.env.GEMINI_API_KEY ? 'Configured' : 'NOT set'}`);
  console.log(`[Status] API_SECRET_KEY is ${process.env.API_SECRET_KEY ? 'Enabled' : 'Public Mode (No auth required)'}`);
});
