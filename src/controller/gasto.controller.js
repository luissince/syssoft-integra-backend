const { makeController, asyncHandler } = require('../common/handlers/async.handler');
const gasto = require('../services/gasto.service');
const { sendFile, sendSave } = require('../tools/Message');

module.exports = {
    list: makeController(gasto.list, (req) => req),
    create: asyncHandler(async (req, res) => {
        const data = await gasto.create(req);
        return sendSave(res, data);
    }),
    detail: makeController(gasto.detail, (req) => req),
    cancel: makeController(gasto.cancel, (req) => req),
    pdf: asyncHandler(async (req, res) => {
        const data = await gasto.documentsPdfInvoices(req);
        return sendFile(res, data);
    }),
    list: asyncHandler(async (req, res) => {
        const data = await gasto.documentsPdfReports(req);
        return sendFile(res, data);
    }),
    excel: asyncHandler(async (req, res) => {
        const data = await gasto.documentsPdfExcel(req);
        return sendFile(res, data);
    }),
};