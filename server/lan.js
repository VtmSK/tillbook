const os = require('os');

function lanAddresses(port) {
  const interfaces = os.networkInterfaces();
  const urls = [];
  Object.values(interfaces).forEach((list) => {
    (list || []).forEach((entry) => {
      if (entry.family === 'IPv4' && !entry.internal) {
        urls.push(`http://${entry.address}:${port}`);
      }
    });
  });
  return urls;
}

module.exports = { lanAddresses };
