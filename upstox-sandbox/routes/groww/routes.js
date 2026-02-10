const express = require("express");
const router = express.Router();
const {authenticate} = require('../../middleware/index');
const {
  getGrowwHoldings,
  getGrowwAccessToken,
  buyStockGroww,
  sellStockGroww,
} = require("../../controller/groww/index");

router.post("/api/groww/auth/token", getGrowwAccessToken);
router.get("/api/groww/holdings", getGrowwHoldings);

router.post("/api/groww/buy",authenticate, buyStockGroww);

router.post("/api/groww/sell",authenticate, sellStockGroww);

module.exports = router;
