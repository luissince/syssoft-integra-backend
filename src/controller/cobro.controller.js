const { makeController, asyncHandler } = require('../common/handlers/async.handler');
const cobro = require('../services/cobro.service');
const { sendFile, sendSave } = require('../tools/Message');

module.exports = {
    list: makeController(cobro.list, (req) => req),
    create: asyncHandler(async (req, res) => {
        const data = await cobro.create(req);
        return sendSave(res, data);
    }),
    detail: makeController(cobro.detail, (req) => req),
    cancel: makeController(cobro.cancel, (req) => req),
    pdf: asyncHandler(async (req, res) => {
        const data = await cobro.documentsPdfInvoices(req);
        return sendFile(res, data);
    }),
    list: asyncHandler(async (req, res) => {
        const data = await cobro.documentsPdfReports(req);
        return sendFile(res, data);
    }),
    excel: asyncHandler(async (req, res) => {
        const data = await cobro.documentsPdfExcel(req);
        return sendFile(res, data);
    }),
};