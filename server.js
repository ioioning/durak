const http = require('node:http');
const { handleRequest } = require('./server/routes');
const ws = require('./server/ws');

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

ws.attach(server);

server.listen(PORT, () => {
  console.log(`Durak Online server running on http://localhost:${PORT}`);
});
