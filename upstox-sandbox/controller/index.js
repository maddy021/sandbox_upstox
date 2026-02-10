const axios = require("axios");
const qs = require("qs");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const client = new MongoClient(process.env.MONGO_URI);

const findInstrument = async (collection, stockName, segment) => {
  // 1. exact trading symbol
  let matches = await collection.find({
    trading_symbol: { $regex: new RegExp(`^${stockName}$`, "i") },
    segment,
  }).toArray();

  if (matches.length === 1) return matches[0];

  // 2. short_name
  matches = await collection.find({
    short_name: { $regex: new RegExp(stockName, "i") },
    segment,
  }).toArray();

  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return { multiple: matches };

  // 3. name fallback
  matches = await collection.find({
    name: { $regex: new RegExp(stockName, "i") },
    segment,
  }).toArray();

  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return { multiple: matches };

  return null;
};

// Handle OAuth callback
const OAuth = async (req, res) => {
  const { code } = req.query;
  if (!code)
    return res.status(400).json({ error: "Authorization code missing" });

  try {
    const data = qs.stringify({
      code,
      client_id: process.env.UPSTOX_CLIENT_ID,
      client_secret: process.env.UPSTOX_CLIENT_SECRET,
      redirect_uri: process.env.UPSTOX_REDIRECT_URI,
      grant_type: "authorization_code",
    });

    console.log("auth code",code);

    const response = await axios.post(
      "https://api.upstox.com/v2/login/authorization/token",
      data,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    const accessToken = response.data.access_token;
    console.log(accessToken);
    res.json({ message: "OAuth successful", accessToken });
  } catch (error) {
    console.error("OAuth Error:", error.response?.data || error.message);
    res.status(500).json({ error: "Failed to get access token" });
  }
};

// get-holding
const getholding = async (req, res) => {
  try {
    const userToken = req.headers.authorization;

    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;

    const response = await axios.get(
      "https://api.upstox.com/v2/portfolio/long-term-holdings",
      {
        headers: { Authorization: authHeader },
      }
    );
    return res.json(response.data);
  } catch (error) {
    console.error(
      "Error fetching holdings:",
      error?.response?.data || error?.message
    );
    res
      .status(500)
      .json({
        error:
          error?.response?.data ||
          error?.message ||
          "An unknown error occurred",
      });
  }
};

const placeOrder = async (req, res) => {
  const { stockName, quantity, amount } = req.body;
  const userToken = req.headers.authorization;

  console.log("usertoken", userToken);

  if (!userToken) {
    return res.status(401).json({ error: "Access token is missing" });
  }

  if (!stockName) {
    return res.status(400).json({ error: "Stock name is required" });
  }

  if ((!quantity && !amount) || (quantity && amount)) {
    return res
      .status(400)
      .json({ error: "Provide either quantity or amount, not both" });
  }

  const authHeader = userToken.startsWith("Bearer ")
    ? userToken
    : `Bearer ${userToken}`;
  console.log("authHeader", authHeader);

  try {
    console.log(
      `Searching for instrument token for "${stockName}" (partial & case-insensitive match)...`
    );

    // Connect to DB
    await client.connect();
    const db = client.db("json_file1");  //json_file
    const collection = db.collection("upstoxFiles");//upstoxFile

    let matchedInstrument = await findInstrument(collection, stockName, "NSE_EQ");
    let exchange = "NSE";

    if (!matchedInstrument) {
      matchedInstrument = await findInstrument(collection, stockName, "BSE_EQ");
      exchange = "BSE";
    }

    if (matchedInstrument?.multiple) {
      return res.status(400).json({
        error: `Multiple instruments found for "${stockName}"`,
        matches: matchedInstrument.multiple.map(m => m.trading_symbol),
      });
    }

    if (!matchedInstrument) {
      return res.status(404).json({
        error: `Instrument not found in NSE or BSE for "${stockName}"`,
      });
    }
    const instrumentToken = matchedInstrument.instrument_key;
    console.log(`Instrument found in ${exchange}. Token: ${instrumentToken}`);

    const holdingResponse = await axios.get(
      "https://api.upstox.com/v2/portfolio/long-term-holdings",
      {
        headers: { Authorization: authHeader },
      }
    );

    const orderResponse=await axios.get("https://api.upstox.com/v2/order/retrieve-all",{
       headers:{
         Authorization:authHeader,
         "Content-Type":"application/json",
       }
    })

    const holding = holdingResponse.data.data.find(
      h => h.instrument_token === instrumentToken
    );
    const order = orderResponse.data.data.find(
      o => (o.instrument_token === instrumentToken && o.transaction_type === "BUY")
    );
    if(holding || order){
      return res.status(200).json({message:"Already held this stock"});
    }

    let finalQuantity = quantity;

    if (!quantity && amount) {
      console.log(`Fetching market price for ${stockName}...`);

      console.log("instrument toke", instrumentToken);

      const quoteResponse = await axios.get(
        `https://api.upstox.com/v2/market-quote/ltp?instrument_key=${instrumentToken}`,
        { headers: { Authorization: authHeader } }
      );

      console.log("quoteResponse", quoteResponse.data);

      // const ltp = quoteResponse.data?.data?.[instrumentToken]?.ltp;
      console.log("stock details",`${exchange}_EQ:${matchedInstrument.trading_symbol}`);
      const ltp=quoteResponse.data.data[`${exchange}_EQ:${matchedInstrument.trading_symbol}`].last_price;

      console.log("ltp", ltp);

      if (!ltp || isNaN(ltp) || ltp <= 0) {
        return res
          .status(500)
          .json({ error: "Failed to fetch market price for the stock" });
      }

      finalQuantity = Math.floor(amount / ltp);

      console.log("finalQuantity", finalQuantity);

      if (finalQuantity <= 0) {
        return res
          .status(400)
          .json({
            error: `Amount ₹${amount} is too low to buy any shares at price ₹${ltp}`,
          });
      }

      console.log(`Using LTP ₹${ltp} to calculate quantity: ${finalQuantity}`);
    }

    const orderData = {
      quantity: finalQuantity,
      product: "D",
      validity: "DAY",
      price: 0,
      tag: "amount_or_quantity_order",
      instrument_token: instrumentToken,
      order_type: "MARKET",
      transaction_type: "BUY",
      disclosed_quantity: 0,
      trigger_price: 0,
      is_amo: false,
    };

    console.log("Placing order:", orderData);

    const {sandbox_token}=req.body
    if(!sandbox_token){
      sandbox_token=process.env.sandbox_token
    }

    const response = await axios.post(
      "https://api-sandbox.upstox.com/v2/order/place",
      orderData,
      {
        headers: {
          Authorization: sandbox_token,
          "Content-Type": "application/json",
        },
      }
    );

    console.log(
      `Order placed for ${stockName} (${finalQuantity} shares) on ${exchange}`
    );

    res.json({
      success: true,
      exchange,
      quantity: finalQuantity,
      order_id: response.data?.data?.order_id,
      status: response.data?.data?.status,
      message: `Order placed successfully for ${stockName} (${finalQuantity} shares) on ${exchange}`,
    });
  } catch (error) {
    console.error(
      "Error placing order:",
      error?.response?.data || error?.message
    );
    res.status(500).json({
      error:
        error?.response?.data || error?.message || "An unknown error occurred",
    });
  }
};

const mtfPosition = async(req, res) => {
    try{
        const userToken = req.headers.authorization;

    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;
    console.log("response for authheader", authHeader)
    const response = await axios.get("https://api.upstox.com/v3/portfolio/mtf-positions",
        {   
            headers:{
                Authorization: authHeader,
            }, 
        }
    );
    res.status(200).json(response.data);
    }catch(error){
        res.status(500).json({
            messgae:"Internal server error",
            error : error.message
        })
    }
}

const getOrders=async(req,res)=>{
  try {
    const userToken=req.headers.authorization;
    if (!userToken) {
      return res.status(401).json({ error: "Access token is missing" });
    }

    const authHeader = userToken.startsWith("Bearer ")
      ? userToken
      : `Bearer ${userToken}`;
    console.log("response for authheader", authHeader)
    const response=await axios.get("https://api.upstox.com/v2/order/retrieve-all",{
       headers:{
         Authorization:authHeader,
         "Content-Type":"application/json",
       }
    })
    console.log("response",response);
    return res.status(200).json(response.data);
  } catch (error) {
    res.status(500).json({
            messgae:"Internal server error",
            error : error.message
    })
  }
}

const sellOrders=async(req,res)=>{
  try {
    const {stockName}=req.body;
    const authHeader=req.headers.authorization;
    console.log("authHeader",authHeader);
  if (!stockName) {
    return res.status(400).json({ error: "Stock name is required" });
  }
  await client.connect();
  const db=client.db("json_file1");
   const collection = db.collection("upstoxFiles");

    let matchedInstrument = await findInstrument(collection, stockName, "NSE_EQ");
    let exchange = "NSE";

    if (!matchedInstrument) {
      matchedInstrument = await findInstrument(collection, stockName, "BSE_EQ");
      exchange = "BSE";
    }

    if (matchedInstrument?.multiple) {
      return res.status(400).json({
        error: `Multiple instruments found for "${stockName}"`,
        matches: matchedInstrument.multiple.map(m => m.trading_symbol),
      });
    }

    if (!matchedInstrument) {
      return res.status(404).json({
        error: `Instrument not found in NSE or BSE for "${stockName}"`,
      });
    }

    const instrumentToken = matchedInstrument.instrument_key;


    // first check in holdings

    const holdingResponse = await axios.get(
      "https://api.upstox.com/v2/portfolio/long-term-holdings",
      {
        headers: { Authorization: authHeader },
      }
    );
    const orderResponse=await axios.get("https://api.upstox.com/v2/order/retrieve-all",{
       headers:{
         Authorization:authHeader,
         "Content-Type":"application/json",
       }
    })

    const holding = holdingResponse.data.data.find(
      h => h.instrument_token === instrumentToken
    );

    const order = orderResponse.data.data.find(
      o => (o.instrument_token === instrumentToken && o.transaction_type === "SELL")
    );
    if(order){
      return res.status(400).json({message:"Already Sold"});
    }
    if(!holding){
      return res.status(400).json({message:"No holding found"});
    }
    const quantity=holding.quantity;
    const orderData = {
      quantity,
      product: "D",
      validity: "DAY",
      price: 0,
      tag: "sell_order",
      instrument_token: instrumentToken,
      order_type: "MARKET",
      transaction_type: "SELL",
      disclosed_quantity: 0,
      trigger_price: 0,
      is_amo: false,
      slice:true
    };

    console.log("orders data",orderData);

    const {sandbox_token}=req.body
    if(!sandbox_token){
      sandbox_token=process.env.sandbox_token
    }

    const response = await axios.post(
      "https://api-sandbox.upstox.com/v2/order/place",
      orderData,
      {
        headers: {
          Authorization: sandbox_token,
          "Content-Type": "application/json",
        },
      }
    );
    console.log("response for selling api",response);

    return res.json({
      success: true,
      exchange,
      quantity,
      order_id: response.data?.data?.order_id,
      status: response.data?.data?.status,
      message: `Sell order placed for ${stockName} (${quantity} shares) on ${exchange}`,
    });
  } catch (error) {
    console.log("error",error);
    return res.status(500).json({
      message:"Internal Server Error",
      error:error.message
    })
  }
}
module.exports = { getholding, placeOrder, OAuth, mtfPosition ,getOrders,sellOrders};