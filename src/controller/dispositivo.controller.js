const { makeController } = require('../common/handlers/async.handler');
const dispositivo = require('../services/dispositivo.service');

module.exports = {
    id: makeController(dispositivo.id, (req) => req),
    // add: makeController(dispositivo.add, (req) => req),
    // update: makeController(dispositivo.update, (req) => req),
    getByType: makeController(dispositivo.getByType, (req) => req),
    save: makeController(dispositivo.save, (req) => req),
};