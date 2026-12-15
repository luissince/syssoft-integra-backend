const express = require('express');
const router = express.Router();
const cobro = require('../controller/cobro.controller');

router.get("/list", cobro.list);

router.post("/create", cobro.create);

router.get("/detail", cobro.detail);

router.delete("/cancel", cobro.cancel);

router.get("/pdf/:idCobro/:size", cobro.pdf);

router.get("/pdf/reports", cobro.list);

router.get("/documents/excel", cobro.excel);

module.exports = router;