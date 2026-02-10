const express = require('express');
const router = express.Router();
const { getholding, placeOrder, OAuth, mtfPosition, getOrders,sellOrders } = require('../controller/index');
const {authenticate} = require('../middleware/index');

// routes
router.get('/api/upstox/auth/callback', OAuth);
router.get('/api/upstox/holdings',authenticate, getholding);
router.post('/api/upstox/order',authenticate, placeOrder);
router.get('/api/get/mtfposition',authenticate, mtfPosition);
router.get("/api/get/orders",authenticate,getOrders);
router.post("/api/upstox/sell",authenticate,sellOrders)

module.exports = router;