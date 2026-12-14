const express = require('express');
const router = express.Router();
const { GasGiantGenerator } = require('../gasGiants/GasGiantGenerator');
const toJSON = require('../utils/toJSON');

const SIZES = Object.keys(GasGiantGenerator.SIZE_TABLE);

router.get('/', (req, res) => {
  const size = req.query.size ? req.query.size.toUpperCase() : 'GM';
  const tenant = req.tenantId;

  if (!SIZES.includes(size)) {
    req.logger.error(`Invalid size requested: ${size}`, { tenant });
    return res.status(400).json({ error: `Invalid size. Use ${SIZES.join(', ')}.` });
  }

  const gg = new GasGiantGenerator().generate({ size });

  req.logger.info(`Generated GasGiant ${size}`, { tenant });
  res.json(toJSON(gg));
});

module.exports = router;
