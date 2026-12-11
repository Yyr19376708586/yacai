'use strict';

/**
 * 后台路由汇总
 */
const express = require('express');
const router = express.Router();

router.use(require('./auth'));
router.use(require('./content'));
router.use(require('./ops'));
router.use('/templates', require('./templates'));
router.use('/stats', require('./stats'));
router.use('/logs', require('./logs'));
router.use('/db', require('./db'));
router.use(require('./upload'));
router.use('/tiktok', require('./tiktok'));

module.exports = router;
