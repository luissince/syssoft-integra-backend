const { makeController } = require('../common/handlers/async.handler');
const ycloud = require('../services/ycloud.service');

module.exports = {
    sessions: makeController(ycloud.sessions, (req) => req),
    sessionsDelete: makeController(ycloud.sessionsDelete, (req) => req),
    qr: makeController(ycloud.qr, (req) => req),
    status: makeController(ycloud.status, (req) => req),
    restart: makeController(ycloud.restart, (req) => req),
    logout: makeController(ycloud.logout, (req) => req),
    text: makeController(ycloud.sendText, (req) => req),
    document: makeController(ycloud.sendDocument, (req) => req),
    webhook: makeController(ycloud.webhook, (req) => req),
};