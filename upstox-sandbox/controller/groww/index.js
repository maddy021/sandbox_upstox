const axios = require("axios");
const crypto = require("crypto");
require("dotenv").config();

const getGrowwHoldings = async (req, res) => {
  try {
    const userToken = req.headers.authorization;

    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    
    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;

    const response = await axios.get(
      "https://api.groww.in/v1/holdings/user",
      {
        headers: {
          "Accept": "application/json",
          Authorization: authHeader,
          "X-API-VERSION": "1.0",
        },
      }
    );

    console.log("Groww Holdings:", response.data);
    res.json(response.data);

  } catch (error) {
    console.error(
      "Error fetching Groww holdings:",
      error?.response?.data || error?.message
    );

    res.status(500).json({
      error:
        error?.response?.data ||
        error?.message ||
        "An unknown error occurred",
    });
  }
};


// fetch Groww API access token using API key/secret
const getGrowwAccessToken = async (req, res) => {
  try {
    const apiKey = req.body?.apiKey || req.headers["x-groww-api-key"];
    const apiSecret =
      req.body?.apiSecret || req.headers["x-groww-api-secret"];

    if (!apiKey || !apiSecret) {
      return res
        .status(400)
        .json({ error: "Provide apiKey and apiSecret for Groww" });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const keyType = req.body?.key_type || "approval";

    // checksum per Groww docs
    const checksum = crypto
      .createHash("sha256")
      .update(`${apiSecret}${timestamp}`)
      .digest("hex");

    const response = await axios.post(
      "https://api.groww.in/v1/token/api/access",
      {
        key_type: keyType,
        checksum,
        timestamp,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-API-VERSION": "1.0",
        },
      }
    );

    res.json(response.data);
  } catch (error) {
    console.error(
      "Error fetching Groww access token:",
      error?.response?.data || error?.message
    );
    res.status(500).json({
      error:
        error?.response?.data ||
        error?.message ||
        "An unknown error occurred while getting Groww token",
    });
  }
};

//buy
const buyStockGroww = async (req, res) => {
  try {
    const userToken = req.headers.authorization;

    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;

    const { symbol, quantity, exchange, orderType, price, productType } =
      req.body;
    const finalExchange = exchange || "NSE";

    if (!symbol || !quantity || !orderType) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const payload = {
      exchange: finalExchange,
      trading_symbol: symbol,
      quantity,
      order_type : orderType || "SL",         // MARKET, LIMIT
      transaction_type: "BUY",
      product: productType || "CNC", // CNC / MIS
      price: price || 0,
      validity: "DAY",
      segment: "CASH",
    };

    const response = await axios.post(
      "https://api.groww.in/v1/order/create",
      payload,
      {
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json"
        },
      }
    );

    console.log("Groww BUY ORDER:", response.data);
    res.json(response.data);
  } catch (error) {
    console.error(
      "Groww BUY ERROR:",
      error?.response?.data || error?.message
    );
    res.status(500).json({
      error:
        error?.response?.data ||
        error?.message ||
        "An unknown error occurred",
    });
  }
};

//sell
const sellStockGroww = async (req, res) => {
  try {
    const userToken = req.headers.authorization;

    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;

    const { symbol, quantity, exchange, orderType, price, productType } =
      req.body;
    const finalExchange = exchange || "NSE";

    if (!symbol || !quantity || !orderType) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const payload = {
      exchange: finalExchange,
      trading_symbol: symbol,
      quantity,
      order_type : orderType || "SL",         // MARKET, LIMIT
      transaction_type: "SELL",
      product: productType || "CNC", // CNC / MIS
      price: price || 0,
      validity: "DAY",
      segment: "CASH",
    };

    const response = await axios.post(
      "https://api.groww.in/v1/order/create",
      payload,
      {
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json"
        },
      }
    );

    console.log("Groww SELL ORDER:", response.data);
    res.json(response.data);
  } catch (error) {
    console.error(
      "Groww SELL ERROR:",
      error?.response?.data || error?.message
    );
    res.status(500).json({
      error:
        error?.response?.data ||
        error?.message ||
        "An unknown error occurred",
    });
  }
};

module.exports = {
  getGrowwHoldings,
  getGrowwAccessToken,
  buyStockGroww,
  sellStockGroww,
};