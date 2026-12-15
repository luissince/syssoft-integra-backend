const express = require('express');
const router = express.Router();
const gasto = require('../controller/gasto.controller');

router.get("/list",  gasto.list);

router.post("/create",  gasto.create);

router.get("/detail",  gasto.detail);

router.delete("/cancel",  gasto.cancel);

router.get("/pdf/:idGasto/:size", gasto.pdf);

router.get("/pdf/list",  gasto.list);

router.get("/documents/excel",  gasto.excel);

module.exports = router;