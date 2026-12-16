const { makeController, asyncHandler } = require('../common/handlers/async.handler');
const catalogo = require('../services/catalogo.service');
const { sendSave, sendFile } = require('../tools/Message');

module.exports = {
    list: makeController(catalogo.list, (req) => req),
    create: asyncHandler(async (req, res) => {
        const data = await catalogo.create(req);
        return sendSave(res, data);
    }),
    id: makeController(catalogo.id, (req) => req),
    detail: makeController(catalogo.detail, (req) => req),
    update: asyncHandler(async (req, res) => {
        const data = await catalogo.update(req);
        return sendSave(res, data);
    }),
    pdf: makeController(catalogo.pdf, req => req),
    pdfWebhook: makeController(catalogo.pdfWebhook, (req) => req),
};