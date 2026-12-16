
const { makeController } = require('../common/handlers/async.handler');
const dashboard = require("../services/dashboard.service");

module.exports = {
    init: makeController(dashboard.init, (req) => req),
};