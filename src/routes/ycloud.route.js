const express = require('express');
const router = express.Router();

const ycloud = require('../controller/ycloud.controller');

router.post('/sessions', ycloud.sessions);

router.delete('/sessions', ycloud.sessionsDelete);

router.get('/qr', ycloud.qr);

router.get('/status', ycloud.status);

router.post('/restart', ycloud.restart);

router.post('/logout', ycloud.logout);


router.post('/text', ycloud.text);

router.post('/document', ycloud.document);

router.post("/webhook", ycloud.webhook);

module.exports = router;