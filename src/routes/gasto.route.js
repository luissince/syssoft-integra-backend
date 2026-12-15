const express = require('express');
const router = express.Router();

const gasto = require('../controller/gasto.controller');

router.get("/list",  gasto.list);

router.post("/create",  gasto.create);

router.get("/detail",  gasto.detail);

router.delete("/cancel",  gasto.cancel);

router.get("/pdf/:idGasto/:size", gasto.pdfDocument);

router.get("/pdf/list",  gasto.pdfList);

router.get("/documents/excel",  gasto.excel);

module.exports = router;