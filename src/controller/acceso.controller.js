const { makeController, asyncHandler } = require('../common/handlers/async.handler');
const acceso = require('../services/acceso.service');
const { sendSave } = require('../tools/Message');

module.exports = {
    accesos: makeController(acceso.accesos, (req) => req),
    save: asyncHandler(async (req, res) => {
        const data = await acceso.save(req);
        return sendSave(res, data);
    }),
    update: asyncHandler(async (req, res) => {
        const data = await acceso.update(req);
        return sendSave(res, data);
    }),
};