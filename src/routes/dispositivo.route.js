const express = require('express');
const router = express.Router();

const dispositivo = require('../controller/dispositivo.controller');

router.get('/id', dispositivo.id);

router.get('/:idTipoDispositivo', dispositivo.getByType);

router.post('/', dispositivo.save);

// router.post('/', dispositivo.add);

// router.put('/', dispositivo.update);

module.exports = router;